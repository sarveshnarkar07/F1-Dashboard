/**
 * Hand-authored contracts for the v3+ feature work (replay, track map, season,
 * watchlist). These mirror the Rust DTOs 1:1 (snake_case) so components can be
 * built in parallel without waiting on generated bindings.
 */

export interface GapPoint {
  lap: number;
  gap: number;
}

export interface GapSeries {
  driver_number: number;
  acronym: string;
  team_colour: string;
  points: GapPoint[];
}

export interface DriverTrackPoint {
  lap: number;
  position: number;
}

export interface DriverTrack {
  driver_number: number;
  acronym: string;
  team_colour: string;
  color: string;
  points: DriverTrackPoint[];
}

export interface PitMarker {
  driver_number: number;
  acronym: string;
  lap_number: number;
  pit_duration: number | null;
}

export interface StintRow {
  driver_number: number;
  acronym: string;
  team_colour: string;
  stint: number;
  lap_start: number;
  lap_end: number;
  lap_count: number;
  compound: string;
  tyre_age_at_start: number;
  avg_lap_time: number | null;
}

export interface RaceControlEvent {
  date: string;
  lap_number: number | null;
  category: string;
  flag: string | null;
  scope: string | null;
  message: string;
}

export interface ReplayData {
  total_laps: number;
  positions: DriverTrack[];
  gaps: GapSeries[];
  stints: StintRow[];
  pit_stops: PitMarker[];
  race_control: RaceControlEvent[];
}

export interface TrackPoint {
  x: number;
  y: number;
}

export interface TrackCar {
  driver_number: number;
  acronym: string;
  team_colour: string;
  x: number;
  y: number;
  position: number | null;
}

export interface TrackData {
  lap: number;
  total_laps: number;
  path: TrackPoint[];
  sectors: TrackPoint[][];
  /** Index ranges into `path`: [start, end). */
  drs_segments: number[][];
  cars: TrackCar[];
}

export interface SeasonStanding {
  position: number;
  driver_number: number;
  acronym: string;
  team_name: string;
  team_colour: string;
  points: number;
  wins: number;
  podiums: number;
}

export interface SeasonProjectionPoint {
  round: number;
  meeting: string;
  driver_number: number;
  acronym: string;
  team_colour: string;
  cumulative_points: number;
}

export interface TeammateH2H {
  team_name: string;
  driver_a: string;
  driver_b: string;
  race_wins_a: number;
  race_wins_b: number;
}

export interface PacePoint {
  round: number;
  meeting: string;
  driver_number: number;
  acronym: string;
  team_colour: string;
  avg_lap: number;
}

export interface SeasonData {
  year: number;
  standings: SeasonStanding[];
  projections: SeasonProjectionPoint[];
  teammates: TeammateH2H[];
  pace: PacePoint[];
}

export interface LapLike {
  driver_number: number;
  acronym: string;
  lap_number: number;
  lap_time: number | null;
  compound: string | null;
}

export interface DriverLike {
  driver_number: number;
  acronym: string;
  team_colour: string;
}

/* ---- Strategy optimizer (actual-data-first) ---- */

export interface StrategyScatterPoint {
  tyre_age: number;
  lap_time: number;
  corrected_time: number;
}

export type StrategyConfidence = "high" | "medium" | "low";

export interface StrategyCompoundModel {
  compound: string;
  base_offset_s: number;
  linear_deg_s_per_lap: number;
  quadratic_term: number | null;
  sample_count: number;
  r2: number;
  confidence: StrategyConfidence;
  scatter: StrategyScatterPoint[];
}

export interface StrategyOptimal {
  rank: number;
  stops: number;
  compounds: string[];
  pit_laps: number[];
  stint_lengths: number[];
  projected_time_s: number;
  delta_to_best_s: number;
}

export interface StrategyActualStint {
  compound: string;
  lap_start: number;
  lap_end: number;
  tyre_age_at_start: number;
}

export interface StrategyActual {
  driver_number: number;
  acronym: string;
  team_colour: string;
  stints: StrategyActualStint[];
  pit_laps: number[];
  modeled_time_s: number;
  delta_to_optimal_s: number;
  compound_delta_s: number | null;
  pit_timing_delta_s: number | null;
}

export interface StrategyNeutralWindow {
  lap_start: number;
  lap_end: number;
  kind: "SC" | "VSC" | "RED";
}

export interface StrategyDataQuality {
  clean_laps: number;
  neutral_laps: number;
  compounds_used: string[];
}

export interface StrategyOptimization {
  session_key: number;
  total_laps: number;
  dry_race: boolean;
  pit_loss_s: number;
  fuel_effect_s: number;
  retrieved_at: string;
  source: string;
  degradation_models: StrategyCompoundModel[];
  optimal_strategies: StrategyOptimal[];
  winner_actual: StrategyActual;
  driver_comparison: StrategyActual | null;
  sc_vsc_windows: StrategyNeutralWindow[];
  data_quality: StrategyDataQuality;
}
