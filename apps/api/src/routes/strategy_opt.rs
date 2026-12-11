use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    Json,
};
use serde::Deserialize;

use crate::domain::race_strategy::{build_optimal, OptimizerParams};
use crate::dto::StrategyOptimization;
use crate::error::AppError;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct OptimalQuery {
    pub driver_number: Option<i64>,
    pub include_sc_windows: Option<bool>,
    pub pit_loss_override_s: Option<f64>,
    pub fuel_effect_s: Option<f64>,
}

pub async fn get_optimal(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
    Query(query): Query<OptimalQuery>,
) -> Result<Json<StrategyOptimization>, AppError> {
    let params = OptimizerParams {
        driver_number: query.driver_number,
        include_sc_windows: query.include_sc_windows.unwrap_or(false),
        pit_loss_override_s: query.pit_loss_override_s,
        fuel_effect_s: query.fuel_effect_s,
    };

    let key = cache_key(session_key, &params);
    if let Some(hit) = state.strategy_cache.get(&key) {
        return Ok(Json((*hit).clone()));
    }

    let data = build_optimal(&state.client, session_key, params).await?;
    let arc = Arc::new(data);
    state.strategy_cache.insert(key, Arc::clone(&arc));
    Ok(Json((*arc).clone()))
}

fn cache_key(session_key: i64, params: &OptimizerParams) -> String {
    format!(
        "{}|{}|{}|{}|{}",
        session_key,
        params.driver_number.unwrap_or(-1),
        params.include_sc_windows,
        params
            .pit_loss_override_s
            .map(|value| (value * 1000.0).round() as i64)
            .unwrap_or(-1),
        params
            .fuel_effect_s
            .map(|value| (value * 10_000.0).round() as i64)
            .unwrap_or(-1),
    )
}
