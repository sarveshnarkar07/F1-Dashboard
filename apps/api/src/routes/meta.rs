use std::sync::Arc;

use axum::{extract::State, Json};
use chrono::Datelike;

use crate::dto::MetaResponse;
use crate::state::AppState;

pub async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok", "service": "f1-api" }))
}

pub async fn years() -> Json<Vec<i32>> {
    let current = chrono::Utc::now().year();
    Json((2023..=current).rev().collect())
}

pub async fn meta(State(state): State<Arc<AppState>>) -> Json<MetaResponse> {
    let current = chrono::Utc::now().year();
    Json(MetaResponse {
        name: "F1-Dashboard v3 API".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        openf1_base_url: state.cfg.openf1_base_url.clone(),
        rate_per_second: state.cfg.rate_per_second,
        rate_per_minute: state.cfg.rate_per_minute,
        years: (2023..=current).rev().collect(),
    })
}
