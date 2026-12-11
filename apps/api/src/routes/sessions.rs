use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    Json,
};
use serde::Deserialize;

use crate::domain;
use crate::dto::{DriverDto, MeetingDto, SeasonSummary, SessionDto, SessionOverview};
use crate::error::AppError;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct YearQuery {
    pub year: i32,
}

pub async fn get_meetings(
    State(state): State<Arc<AppState>>,
    Query(query): Query<YearQuery>,
) -> Result<Json<Vec<MeetingDto>>, AppError> {
    let meetings = state.client.meetings(query.year).await?;
    Ok(Json(meetings.into_iter().map(MeetingDto::from).collect()))
}

pub async fn get_sessions(
    State(state): State<Arc<AppState>>,
    Path(meeting_key): Path<i64>,
) -> Result<Json<Vec<SessionDto>>, AppError> {
    let sessions = state.client.sessions(meeting_key).await?;
    Ok(Json(sessions.into_iter().map(SessionDto::from).collect()))
}

pub async fn get_drivers(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
) -> Result<Json<Vec<DriverDto>>, AppError> {
    let drivers = state.client.drivers(session_key).await?;
    Ok(Json(drivers.iter().map(DriverDto::from).collect()))
}

pub async fn get_overview(
    State(state): State<Arc<AppState>>,
    Path(session_key): Path<i64>,
) -> Result<Json<SessionOverview>, AppError> {
    let overview = domain::session::build_overview(&state.client, session_key).await?;
    Ok(Json(overview))
}

pub async fn get_season_summary(
    State(state): State<Arc<AppState>>,
    Path(year): Path<i32>,
) -> Result<Json<SeasonSummary>, AppError> {
    let summary = domain::season::build_season(&state.client, year).await?;
    Ok(Json(summary))
}
