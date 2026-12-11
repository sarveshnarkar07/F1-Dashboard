use std::collections::HashMap;

use super::position::build_positions;
use super::strategy::build_strategy;
use super::telemetry::parse_date;
use super::{driver_acronym, driver_colour, driver_lookup};
use crate::dto::{GapPoint, GapSeries, RaceControlEvent, ReplayResponse};
use crate::error::AppError;
use crate::openf1::client::OpenF1Client;
use crate::openf1::models::{Driver, Interval, Lap, RaceControl};

/// Full-race replay payload: position tracks, gap-to-leader series, stint
/// strategy, pit markers and the race-control feed.
pub async fn build_replay(
    client: &OpenF1Client,
    session_key: i64,
) -> Result<ReplayResponse, AppError> {
    let (drivers, laps, stints, pits, positions, intervals, controls) = tokio::try_join!(
        client.drivers(session_key),
        client.laps(session_key, None),
        client.stints(session_key),
        client.pit(session_key),
        client.positions(session_key),
        client.intervals(session_key),
        client.race_control(session_key),
    )?;

    let position_response = build_positions(&drivers, &laps, &positions, &pits);
    let strategy = build_strategy(&drivers, &laps, &stints);
    let final_positions = final_positions(&position_response.drivers);
    let gaps = build_gaps(&drivers, &laps, &intervals, &final_positions);

    let mut race_control: Vec<RaceControlEvent> = controls.iter().map(map_race_control).collect();
    race_control.sort_by(|a, b| a.date.cmp(&b.date));

    Ok(ReplayResponse {
        total_laps: position_response.total_laps,
        positions: position_response.drivers,
        gaps,
        stints: strategy.stints,
        pit_stops: position_response.pit_stops,
        race_control,
    })
}

/// Last recorded position per driver, used to order the gap chart.
fn final_positions(tracks: &[crate::dto::DriverTrack]) -> HashMap<i64, i32> {
    tracks
        .iter()
        .filter_map(|track| {
            let point = track.points.last()?;
            Some((i64::from(track.driver_number), point.position))
        })
        .collect()
}

fn build_gaps(
    drivers: &[Driver],
    laps: &[Lap],
    intervals: &[Interval],
    final_positions: &HashMap<i64, i32>,
) -> Vec<GapSeries> {
    let lookup = driver_lookup(drivers);

    let mut laps_by_driver: HashMap<i64, Vec<&Lap>> = HashMap::new();
    for lap in laps {
        laps_by_driver
            .entry(lap.driver_number)
            .or_default()
            .push(lap);
    }
    for list in laps_by_driver.values_mut() {
        list.sort_by_key(|lap| lap.lap_number);
    }

    let mut intervals_by_driver: HashMap<i64, Vec<&Interval>> = HashMap::new();
    for interval in intervals {
        intervals_by_driver
            .entry(interval.driver_number)
            .or_default()
            .push(interval);
    }
    for list in intervals_by_driver.values_mut() {
        list.sort_by(|a, b| a.date.cmp(&b.date));
    }

    let mut order: Vec<i64> = laps_by_driver.keys().copied().collect();
    order.sort_by_key(|driver| {
        (
            final_positions.get(driver).copied().unwrap_or(i32::MAX),
            *driver,
        )
    });

    let mut series = Vec::new();
    for driver_number in order {
        let driver_laps = &laps_by_driver[&driver_number];
        let driver_intervals = intervals_by_driver.get(&driver_number);
        let is_leader = final_positions.get(&driver_number) == Some(&1);

        let mut points = Vec::new();
        let mut cursor = 0usize;
        let mut current_gap: Option<f64> = None;

        for lap in driver_laps {
            let (Some(start), Some(duration)) = (lap.date_start.as_deref(), lap.lap_duration)
            else {
                continue;
            };
            let Some(start_dt) = parse_date(start) else {
                continue;
            };
            let end_dt = start_dt + chrono::Duration::milliseconds((duration * 1000.0) as i64);

            if let Some(samples) = driver_intervals {
                while cursor < samples.len() {
                    let Some(sample_dt) = parse_date(&samples[cursor].date) else {
                        cursor += 1;
                        continue;
                    };
                    if sample_dt > end_dt {
                        break;
                    }
                    if sample_dt >= start_dt {
                        if let Some(gap) = samples[cursor].gap_to_leader {
                            current_gap = Some(gap);
                        }
                    }
                    cursor += 1;
                }
            }

            // The leader is the reference car; keep the line pinned at zero
            // even when interval samples are sparse.
            let gap = if is_leader { Some(0.0) } else { current_gap };
            if let Some(gap) = gap {
                points.push(GapPoint {
                    lap: lap.lap_number,
                    gap,
                });
            }
        }

        if points.is_empty() {
            continue;
        }

        let driver = lookup.get(&driver_number).copied();
        series.push(GapSeries {
            driver_number: driver_number as i32,
            acronym: driver
                .map(driver_acronym)
                .unwrap_or_else(|| driver_number.to_string()),
            team_colour: driver
                .map(driver_colour)
                .unwrap_or_else(|| "#71717a".into()),
            points,
        });
    }

    series
}

/// Shared mapping so the replay payload and the dedicated race-control
/// endpoint emit identical shapes.
pub fn map_race_control(control: &RaceControl) -> RaceControlEvent {
    RaceControlEvent {
        date: control.date.clone(),
        lap_number: control.lap_number,
        category: control.category.clone(),
        flag: control.flag.clone(),
        scope: control.scope.clone(),
        message: control.message.clone(),
    }
}
