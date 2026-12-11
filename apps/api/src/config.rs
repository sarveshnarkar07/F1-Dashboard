use std::env;
use std::path::PathBuf;

/// Runtime configuration, resolved from environment variables with
/// production-safe defaults. OpenF1's free tier is throttled conservatively.
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub host: String,
    pub port: u16,
    pub openf1_base_url: String,
    pub http_timeout_secs: u64,
    /// Sustained requests per second against OpenF1.
    pub rate_per_second: u32,
    /// Token-bucket burst allowance for the per-second limiter.
    pub rate_burst: u32,
    /// Independent per-minute ceiling (30 req/min on the free tier).
    pub rate_per_minute: u32,
    pub max_retries: u32,
    pub cache_enabled: bool,
    pub cache_dir: PathBuf,
    /// Directory containing the built SPA (served by the API at the root).
    pub web_dist: PathBuf,
    pub allowed_origins: Vec<String>,
}

impl AppConfig {
    pub fn from_env() -> Self {
        Self {
            host: env_or("F1_HOST", "127.0.0.1"),
            port: env_parse("F1_PORT", env_parse("PORT", 8787)),
            openf1_base_url: env_or("OPENF1_BASE_URL", "https://api.openf1.org/v1")
                .trim_end_matches('/')
                .to_string(),
            http_timeout_secs: env_parse("F1_HTTP_TIMEOUT_SECS", 20),
            rate_per_second: env_parse("F1_RATE_PER_SECOND", 2),
            rate_burst: env_parse("F1_RATE_BURST", 3),
            rate_per_minute: env_parse("F1_RATE_PER_MINUTE", 30),
            max_retries: env_parse("F1_MAX_RETRIES", 4),
            cache_enabled: env_parse("F1_CACHE_ENABLED", true),
            cache_dir: PathBuf::from(env_or("F1_CACHE_DIR", "./cache")),
            web_dist: PathBuf::from(env_or("F1_WEB_DIST", "apps/web/dist")),
            allowed_origins: env_or(
                "F1_ALLOWED_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            )
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
        }
    }
}

fn env_or(key: &str, default: &str) -> String {
    env::var(key).unwrap_or_else(|_| default.to_string())
}

fn env_parse<T: std::str::FromStr>(key: &str, default: T) -> T {
    env::var(key)
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(default)
}
