use std::num::NonZeroU32;
use std::sync::Arc;
use std::time::Duration;

use dashmap::DashMap;
use governor::{DefaultDirectRateLimiter, Quota, RateLimiter};
use serde::de::DeserializeOwned;
use tokio::sync::OnceCell;

use super::models::{
    CarData, Driver, Interval, Lap, Location, Meeting, Pit, Position, RaceControl, Session,
    SessionResult, Stint,
};
use crate::cache::Cache;
use crate::config::AppConfig;
use crate::error::AppError;

/// Canonical, order-independent cache key. Exposed for tests.
pub fn canonical_cache_key(endpoint: &str, query: &[(String, String)]) -> String {
    let mut pairs = query.to_vec();
    pairs.sort();
    let mut key = String::from(endpoint);
    for (name, value) in pairs {
        key.push('|');
        key.push_str(&name);
        key.push('=');
        key.push_str(&value);
    }
    key
}

/// Rate-limited, cached, single-flight OpenF1 client.
pub struct OpenF1Client {
    http: reqwest::Client,
    base_url: String,
    per_second: DefaultDirectRateLimiter,
    per_minute: DefaultDirectRateLimiter,
    cache: Arc<Cache>,
    inflight: DashMap<String, Arc<OnceCell<Arc<Vec<u8>>>>>,
    max_retries: u32,
}

impl OpenF1Client {
    pub fn new(cfg: Arc<AppConfig>, cache: Arc<Cache>) -> Result<Self, AppError> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(cfg.http_timeout_secs))
            .user_agent("f1-dashboard-v3/0.1")
            .build()
            .map_err(|err| AppError::Internal(format!("http client: {err}")))?;

        let per_second = RateLimiter::direct(
            Quota::per_second(nz(cfg.rate_per_second)).allow_burst(nz(cfg.rate_burst)),
        );
        let per_minute = RateLimiter::direct(
            Quota::per_minute(nz(cfg.rate_per_minute)).allow_burst(nz(cfg.rate_per_minute)),
        );

        Ok(Self {
            http,
            base_url: cfg.openf1_base_url.clone(),
            per_second,
            per_minute,
            cache,
            inflight: DashMap::new(),
            max_retries: cfg.max_retries,
        })
    }

    // ---- OpenF1 endpoint helpers -------------------------------------------

    pub async fn meetings(&self, year: i32) -> Result<Vec<Meeting>, AppError> {
        self.get_typed("meetings", vec![("year".into(), year.to_string())])
            .await
    }

    pub async fn sessions(&self, meeting_key: i64) -> Result<Vec<Session>, AppError> {
        self.get_typed(
            "sessions",
            vec![("meeting_key".into(), meeting_key.to_string())],
        )
        .await
    }

    pub async fn session_by_key(&self, session_key: i64) -> Result<Vec<Session>, AppError> {
        self.get_typed(
            "sessions",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    pub async fn sessions_by_year(&self, year: i32) -> Result<Vec<Session>, AppError> {
        self.get_typed("sessions", vec![("year".into(), year.to_string())])
            .await
    }

    pub async fn session_results(&self, session_key: i64) -> Result<Vec<SessionResult>, AppError> {
        self.get_typed(
            "session_result",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    pub async fn race_control(&self, session_key: i64) -> Result<Vec<RaceControl>, AppError> {
        self.get_typed(
            "race_control",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    /// ~4 MB for a full race; fetched once per session and served from cache.
    pub async fn intervals(&self, session_key: i64) -> Result<Vec<Interval>, AppError> {
        self.get_typed(
            "intervals",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    /// GPS window. Omitting `driver` returns every car on track, which is used
    /// for the track-map field rather than per-driver traces.
    pub async fn location_window(
        &self,
        session_key: i64,
        driver: Option<i64>,
        from: &str,
        to: &str,
    ) -> Result<Vec<Location>, AppError> {
        let mut query = vec![
            ("session_key".into(), session_key.to_string()),
            ("date>".into(), from.to_string()),
            ("date<".into(), to.to_string()),
        ];
        if let Some(driver_number) = driver {
            query.push(("driver_number".into(), driver_number.to_string()));
        }
        self.get_typed("location", query).await
    }

    pub async fn drivers(&self, session_key: i64) -> Result<Vec<Driver>, AppError> {
        self.get_typed(
            "drivers",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    pub async fn laps(
        &self,
        session_key: i64,
        driver_number: Option<i64>,
    ) -> Result<Vec<Lap>, AppError> {
        let mut query = vec![("session_key".into(), session_key.to_string())];
        if let Some(driver) = driver_number {
            query.push(("driver_number".into(), driver.to_string()));
        }
        self.get_typed("laps", query).await
    }

    pub async fn positions(&self, session_key: i64) -> Result<Vec<Position>, AppError> {
        self.get_typed(
            "position",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    pub async fn stints(&self, session_key: i64) -> Result<Vec<Stint>, AppError> {
        self.get_typed(
            "stints",
            vec![("session_key".into(), session_key.to_string())],
        )
        .await
    }

    pub async fn pit(&self, session_key: i64) -> Result<Vec<Pit>, AppError> {
        self.get_typed("pit", vec![("session_key".into(), session_key.to_string())])
            .await
    }

    /// Telemetry must always be scoped to a single driver and an exact lap
    /// window — never unfiltered.
    pub async fn car_data(
        &self,
        session_key: i64,
        driver_number: i64,
        from: &str,
        to: &str,
    ) -> Result<Vec<CarData>, AppError> {
        self.get_typed(
            "car_data",
            vec![
                ("session_key".into(), session_key.to_string()),
                ("driver_number".into(), driver_number.to_string()),
                ("date>".into(), from.to_string()),
                ("date<".into(), to.to_string()),
            ],
        )
        .await
    }

    // ---- Transport ---------------------------------------------------------

    async fn get_typed<T: DeserializeOwned>(
        &self,
        endpoint: &str,
        query: Vec<(String, String)>,
    ) -> Result<Vec<T>, AppError> {
        let bytes = self.get_raw(endpoint, &query).await?;
        serde_json::from_slice(&bytes)
            .map_err(|err| AppError::Upstream(format!("decode {endpoint}: {err}")))
    }

    async fn get_raw(
        &self,
        endpoint: &str,
        query: &[(String, String)],
    ) -> Result<Arc<Vec<u8>>, AppError> {
        let key = canonical_cache_key(endpoint, query);
        if let Some(hit) = self.cache.get(&key) {
            return Ok(hit);
        }

        // Single-flight: concurrent misses for the same key share one fetch.
        let cell = self
            .inflight
            .entry(key.clone())
            .or_insert_with(|| Arc::new(OnceCell::new()))
            .clone();

        let result = cell
            .get_or_try_init(|| async {
                if let Some(hit) = self.cache.get(&key) {
                    return Ok::<Arc<Vec<u8>>, AppError>(hit);
                }
                let bytes = self.fetch_with_backoff(endpoint, query).await?;
                let arc = Arc::new(bytes);
                self.cache.put(&key, arc.clone());
                Ok(arc)
            })
            .await
            .cloned();

        self.inflight.remove(&key);
        result
    }

    async fn fetch_with_backoff(
        &self,
        endpoint: &str,
        query: &[(String, String)],
    ) -> Result<Vec<u8>, AppError> {
        let url = format!("{}/{}", self.base_url, endpoint.trim_start_matches('/'));
        let mut last_error = String::from("unknown error");

        for attempt in 0..=self.max_retries {
            self.per_second.until_ready().await;
            self.per_minute.until_ready().await;

            let mut request = self.http.get(&url);
            if !query.is_empty() {
                request = request.query(query);
            }

            match request.send().await {
                Ok(response) => {
                    let status = response.status();
                    if status.is_success() {
                        let body = response.bytes().await.map_err(|err| {
                            AppError::Upstream(format!("read body from {endpoint}: {err}"))
                        })?;
                        return Ok(body.to_vec());
                    }

                    if status.as_u16() == 429 || status.is_server_error() {
                        last_error = format!("upstream status {status}");
                        tracing::warn!(%status, attempt, endpoint, "retrying OpenF1 request");
                    } else {
                        return Err(AppError::Upstream(format!("{status} from {endpoint}")));
                    }
                }
                Err(err) => {
                    last_error = format!("request failed: {err}");
                    tracing::warn!(attempt, endpoint, error = %err, "OpenF1 request failed");
                }
            }

            if attempt < self.max_retries {
                tokio::time::sleep(backoff_delay(attempt)).await;
            }
        }

        Err(AppError::Upstream(format!(
            "exhausted retries for {endpoint}: {last_error}"
        )))
    }
}

fn nz(value: u32) -> NonZeroU32 {
    NonZeroU32::new(value).unwrap_or(NonZeroU32::MIN)
}

fn backoff_delay(attempt: u32) -> Duration {
    let base = 300u64.saturating_mul(1u64 << attempt.min(5)).min(5_000);
    let jitter = (u64::from(attempt) * 37) % 150;
    Duration::from_millis(base + jitter)
}
