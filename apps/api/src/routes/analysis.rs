use std::collections::HashSet;
use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    Json,
};
use serde::Deserialize;

use crate::domain;
use crate::dto::{
    LapsResponse, PositionResponse, RaceControlEvent, ReplayResponse, StrategyResponse,
    TelemetryResponse, TrackResponse,
};
use crate::error::AppError;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct LapsQuery {
    /// Comma-separated driver numbers. Omit/all for every driver.
    pub drivers: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TelemetryQuery {
    pub driver1: i64,
    pub driver2: i64,
    pub lap1: Option<i32>,
    pub lap2: Option<i32>,
}

#[derive(Debug, Deserialize)]
pub struct TrackQuery {
    pub lap: Option<i32>,
    pub driver: Option<i64>,
}

pub async fn get_laps(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
    Query(query): Query<LapsQuery>,
) -> Result<Json<LapsResponse>, AppError> {
    let drivers = state.client.drivers(session_key).await?;
    let laps = state.client.laps(session_key, None).await?;
    let stints = state.client.stints(session_key).await?;
    let pits = state.client.pit(session_key).await?;

    let mut response = domain::laps::build_laps(&drivers, &laps, &stints, &pits);

    if let Some(filter) = parse_drivers(query.drivers.as_deref()) {
        response
            .laps
            .retain(|lap| filter.contains(&lap.driver_number));
        response
            .fastest_laps
            .retain(|lap| filter.contains(&lap.driver_number));
    }

    Ok(Json(response))
}

pub async fn get_telemetry(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
    Query(query): Query<TelemetryQuery>,
) -> Result<Json<TelemetryResponse>, AppError> {
    let drivers = state.client.drivers(session_key).await?;
    let laps = state.client.laps(session_key, None).await?;

    let lap1 = domain::telemetry::select_lap(&laps, query.driver1, query.lap1)
        .cloned()
        .ok_or_else(|| AppError::NotFound(format!("no lap for driver {}", query.driver1)))?;
    let lap2 = domain::telemetry::select_lap(&laps, query.driver2, query.lap2)
        .cloned()
        .ok_or_else(|| AppError::NotFound(format!("no lap for driver {}", query.driver2)))?;

    let (from1, to1) = domain::telemetry::lap_window(&lap1)?;
    let (from2, to2) = domain::telemetry::lap_window(&lap2)?;

    let (car1, car2) = tokio::try_join!(
        state
            .client
            .car_data(session_key, query.driver1, &from1, &to1),
        state
            .client
            .car_data(session_key, query.driver2, &from2, &to2),
    )?;

    let response = domain::telemetry::assemble(&drivers, &lap1, &lap2, &car1, &car2)?;
    Ok(Json(response))
}

pub async fn get_positions(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
) -> Result<Json<PositionResponse>, AppError> {
    let (drivers, laps, positions, pits) = tokio::try_join!(
        state.client.drivers(session_key),
        state.client.laps(session_key, None),
        state.client.positions(session_key),
        state.client.pit(session_key),
    )?;

    let response = domain::position::build_positions(&drivers, &laps, &positions, &pits);
    Ok(Json(response))
}

pub async fn get_strategy(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
) -> Result<Json<StrategyResponse>, AppError> {
    let (drivers, laps, stints) = tokio::try_join!(
        state.client.drivers(session_key),
        state.client.laps(session_key, None),
        state.client.stints(session_key),
    )?;

    let response = domain::strategy::build_strategy(&drivers, &laps, &stints);
    Ok(Json(response))
}

pub async fn get_replay(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
) -> Result<Json<ReplayResponse>, AppError> {
    let response = domain::replay::build_replay(&state.client, session_key).await?;
    Ok(Json(response))
}

pub async fn get_track(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
    Query(query): Query<TrackQuery>,
) -> Result<Json<TrackResponse>, AppError> {
    let response =
        domain::track::build_track(&state.client, session_key, query.lap, query.driver).await?;
    Ok(Json(response))
}

pub async fn get_race_control(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
) -> Result<Json<Vec<RaceControlEvent>>, AppError> {
    let mut controls = state.client.race_control(session_key).await?;
    controls.sort_by(|a, b| a.date.cmp(&b.date));
    Ok(Json(
        controls
            .iter()
            .map(domain::replay::map_race_control)
            .collect(),
    ))
}

fn parse_drivers(value: Option<&str>) -> Option<HashSet<i32>> {
    let value = value?;
    let set: HashSet<i32> = value
        .split(',')
        .filter_map(|part| part.trim().parse::<i32>().ok())
        .collect();
    if set.is_empty() {
        None
    } else {
        Some(set)
    }
}
