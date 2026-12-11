use std::sync::Arc;

use axum::http::{HeaderValue, Method};
use axum::{routing::get, Router};
use tower_http::compression::CompressionLayer;
use tower_http::cors::{AllowOrigin, Any, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

use crate::routes;
use crate::state::AppState;

/// Assemble the HTTP surface. All analytics live under `/api/v1`.
pub fn build_router(state: Arc<AppState>) -> Router {
    let origins: Vec<HeaderValue> = state
        .cfg
        .allowed_origins
        .iter()
        .filter_map(|origin| HeaderValue::from_str(origin).ok())
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([Method::GET])
        .allow_headers(Any);

    // Single-origin deployment: the built SPA is served at `/`, with an
    // index.html fallback for client-side routes. API routes still win.
    let dist = state.cfg.web_dist.clone();
    let spa = ServeDir::new(&dist)
        .append_index_html_on_directories(true)
        .fallback(ServeFile::new(dist.join("index.html")));

    Router::new()
        .route("/health", get(routes::meta::health))
        .route("/api/v1/meta", get(routes::meta::meta))
        .route("/api/v1/years", get(routes::meta::years))
        .route("/api/v1/meetings", get(routes::sessions::get_meetings))
        .route(
            "/api/v1/meetings/:meeting_key/sessions",
            get(routes::sessions::get_sessions),
        )
        .route(
            "/api/v1/sessions/:session_key/drivers",
            get(routes::sessions::get_drivers),
        )
        .route(
            "/api/v1/sessions/:session_key/overview",
            get(routes::sessions::get_overview),
        )
        .route(
            "/api/v1/sessions/:session_key/laps",
            get(routes::analysis::get_laps),
        )
        .route(
            "/api/v1/sessions/:session_key/telemetry",
            get(routes::analysis::get_telemetry),
        )
        .route(
            "/api/v1/sessions/:session_key/positions",
            get(routes::analysis::get_positions),
        )
        .route(
            "/api/v1/sessions/:session_key/strategy",
            get(routes::analysis::get_strategy),
        )
        .route(
            "/api/v1/sessions/:session_key/strategy/optimal",
            get(routes::strategy_opt::get_optimal),
        )
        .route(
            "/api/v1/sessions/:session_key/replay",
            get(routes::analysis::get_replay),
        )
        .route(
            "/api/v1/sessions/:session_key/track",
            get(routes::analysis::get_track),
        )
        .route(
            "/api/v1/sessions/:session_key/race-control",
            get(routes::analysis::get_race_control),
        )
        .route(
            "/api/v1/season/:year/summary",
            get(routes::sessions::get_season_summary),
        )
        .layer(TraceLayer::new_for_http())
        .layer(CompressionLayer::new())
        .layer(cors)
        .fallback_service(spa)
        .with_state(state)
}
