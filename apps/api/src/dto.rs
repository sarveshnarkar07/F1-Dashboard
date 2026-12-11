//! Transport contracts. These are the only types crossing the wire to the
//! frontend, and they are mirrored to TypeScript by `ts-rs` at
//! `packages/bindings/` when the test suite runs.
//!
//! Integer keys are `i32` (session/meeting/driver numbers all fit trivially)
//! so `ts-rs` emits `number` rather than `bigint` — JSON has no bigint.

use serde::Serialize;
use ts_rs::TS;

use crate::openf1::models::{Driver, Meeting, Session};
use crate::util::{acronym_of, normalize_colour};

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct MeetingDto {
    pub meeting_key: i32,
    pub name: String,
    pub official_name: String,
    pub location: String,
    pub country_name: String,
    pub circuit_short_name: String,
    pub date_start: String,
    pub year: i32,
}

impl From<Meeting> for MeetingDto {
    fn from(value: Meeting) -> Self {
        Self {
            meeting_key: value.meeting_key as i32,
            name: value.meeting_name,
            official_name: value.meeting_official_name,
            location: value.location,
            country_name: value.country_name,
            circuit_short_name: value.circuit_short_name,
            date_start: value.date_start,
            year: value.year,
        }
    }
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct SessionDto {
    pub session_key: i32,
    pub meeting_key: i32,
    pub name: String,
    pub session_type: String,
    pub date_start: String,
    pub date_end: Option<String>,
    pub circuit_short_name: Option<String>,
    pub country_name: Option<String>,
    pub year: i32,
}

impl From<Session> for SessionDto {
    fn from(value: Session) -> Self {
        Self {
            session_key: value.session_key as i32,
            meeting_key: value.meeting_key as i32,
            name: value.session_name,
            session_type: value.session_type,
            date_start: value.date_start,
            date_end: value.date_end,
            circuit_short_name: value.circuit_short_name,
            country_name: value.country_name,
            year: value.year,
        }
    }
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct DriverDto {
    pub driver_number: i32,
    pub acronym: String,
    pub full_name: String,
    pub team_name: String,
    pub team_colour: String,
    pub headshot_url: Option<String>,
}

impl From<&Driver> for DriverDto {
    fn from(value: &Driver) -> Self {
        Self {
            driver_number: value.driver_number as i32,
            acronym: acronym_of(value.driver_number, value.name_acronym.as_deref()),
            full_name: value.full_name.clone().unwrap_or_default(),
            team_name: value.team_name.clone().unwrap_or_default(),
            team_colour: normalize_colour(value.team_colour.as_deref()),
            headshot_url: value.headshot_url.clone(),
        }
    }
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct ResultRow {
    pub position: i32,
    pub driver_number: i32,
    pub acronym: String,
    pub team_name: String,
    pub team_colour: String,
    pub points: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct SessionOverview {
    pub session_key: i32,
    pub session_name: String,
    pub session_type: String,
    pub year: i32,
    pub circuit_short_name: String,
    pub total_laps: i32,
    pub drivers: Vec<DriverDto>,
    pub results: Vec<ResultRow>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct LapDto {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub lap_number: i32,
    pub lap_time: Option<f64>,
    pub sector1: Option<f64>,
    pub sector2: Option<f64>,
    pub sector3: Option<f64>,
    pub compound: Option<String>,
    pub tyre_age: Option<i32>,
    pub is_pit_out: bool,
    pub is_pit_in: bool,
    pub is_outlier: bool,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct FastestLapDto {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub lap_number: i32,
    pub lap_time: f64,
    pub compound: Option<String>,
    pub gap_to_leader: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct LapsResponse {
    pub laps: Vec<LapDto>,
    pub fastest_laps: Vec<FastestLapDto>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TelemetryChannel {
    pub speed: Vec<f64>,
    pub throttle: Vec<f64>,
    pub brake: Vec<f64>,
    pub gear: Vec<f64>,
    pub rpm: Vec<f64>,
    pub time: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TelemetryDriver {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub lap_number: i32,
    pub lap_duration: f64,
    pub channel: TelemetryChannel,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TelemetryResponse {
    pub grid_step: f64,
    pub distance: Vec<f64>,
    pub driver1: TelemetryDriver,
    pub driver2: TelemetryDriver,
    pub delta: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct PositionPoint {
    pub lap: i32,
    pub position: i32,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct DriverTrack {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub color: String,
    pub points: Vec<PositionPoint>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct PitMarker {
    pub driver_number: i32,
    pub acronym: String,
    pub lap_number: i32,
    pub pit_duration: Option<f64>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct PositionResponse {
    pub drivers: Vec<DriverTrack>,
    pub pit_stops: Vec<PitMarker>,
    pub total_laps: i32,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StintRow {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub stint: i32,
    pub lap_start: i32,
    pub lap_end: i32,
    pub lap_count: i32,
    pub compound: String,
    pub tyre_age_at_start: i32,
    pub avg_lap_time: Option<f64>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyResponse {
    pub stints: Vec<StintRow>,
    pub total_laps: i32,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct GapPoint {
    pub lap: i32,
    pub gap: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct GapSeries {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub points: Vec<GapPoint>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct ReplayResponse {
    pub total_laps: i32,
    pub positions: Vec<DriverTrack>,
    pub gaps: Vec<GapSeries>,
    pub stints: Vec<StintRow>,
    pub pit_stops: Vec<PitMarker>,
    pub race_control: Vec<RaceControlEvent>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TrackPoint {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TrackCar {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub x: f64,
    pub y: f64,
    pub position: Option<i32>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TrackResponse {
    pub lap: i32,
    pub total_laps: i32,
    pub path: Vec<TrackPoint>,
    pub sectors: Vec<Vec<TrackPoint>>,
    pub drs_segments: Vec<Vec<usize>>,
    pub cars: Vec<TrackCar>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct RaceControlEvent {
    pub date: String,
    pub lap_number: Option<i32>,
    pub category: String,
    pub flag: Option<String>,
    pub scope: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct SeasonStanding {
    pub position: i32,
    pub driver_number: i32,
    pub acronym: String,
    pub team_name: String,
    pub team_colour: String,
    pub points: f64,
    pub wins: i32,
    pub podiums: i32,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct SeasonProjectionPoint {
    pub round: i32,
    pub meeting: String,
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub cumulative_points: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct TeammateH2H {
    pub team_name: String,
    pub driver_a: String,
    pub driver_b: String,
    pub race_wins_a: i32,
    pub race_wins_b: i32,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct PacePoint {
    pub round: i32,
    pub meeting: String,
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub avg_lap: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct SeasonSummary {
    pub year: i32,
    pub standings: Vec<SeasonStanding>,
    pub projections: Vec<SeasonProjectionPoint>,
    pub teammates: Vec<TeammateH2H>,
    pub pace: Vec<PacePoint>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct MetaResponse {
    pub name: String,
    pub version: String,
    pub openf1_base_url: String,
    pub rate_per_second: u32,
    pub rate_per_minute: u32,
    pub years: Vec<i32>,
}

/* ---- Strategy optimizer ---- */

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyScatterPoint {
    pub tyre_age: i32,
    pub lap_time: f64,
    pub corrected_time: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyCompoundModel {
    pub compound: String,
    pub base_offset_s: f64,
    pub linear_deg_s_per_lap: f64,
    pub quadratic_term: Option<f64>,
    pub sample_count: i32,
    pub r2: f64,
    pub confidence: String,
    pub scatter: Vec<StrategyScatterPoint>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyOptimal {
    pub rank: i32,
    pub stops: i32,
    pub compounds: Vec<String>,
    pub pit_laps: Vec<i32>,
    pub stint_lengths: Vec<i32>,
    pub projected_time_s: f64,
    pub delta_to_best_s: f64,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyActualStint {
    pub compound: String,
    pub lap_start: i32,
    pub lap_end: i32,
    pub tyre_age_at_start: i32,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyActual {
    pub driver_number: i32,
    pub acronym: String,
    pub team_colour: String,
    pub stints: Vec<StrategyActualStint>,
    pub pit_laps: Vec<i32>,
    pub modeled_time_s: f64,
    pub delta_to_optimal_s: f64,
    pub compound_delta_s: Option<f64>,
    pub pit_timing_delta_s: Option<f64>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyNeutralWindow {
    pub lap_start: i32,
    pub lap_end: i32,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyDataQuality {
    pub clean_laps: i32,
    pub neutral_laps: i32,
    pub compounds_used: Vec<String>,
}

#[derive(Debug, Clone, Serialize, TS)]
#[ts(export)]
pub struct StrategyOptimization {
    pub session_key: i32,
    pub total_laps: i32,
    pub dry_race: bool,
    pub pit_loss_s: f64,
    pub fuel_effect_s: f64,
    pub retrieved_at: String,
    pub source: String,
    pub degradation_models: Vec<StrategyCompoundModel>,
    pub optimal_strategies: Vec<StrategyOptimal>,
    pub winner_actual: StrategyActual,
    pub driver_comparison: Option<StrategyActual>,
    pub sc_vsc_windows: Vec<StrategyNeutralWindow>,
    pub data_quality: StrategyDataQuality,
}
