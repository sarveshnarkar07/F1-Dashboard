use std::collections::HashMap;

use super::{driver_acronym, driver_colour, driver_lookup};
use crate::dto::{DriverTrack, PitMarker, PositionPoint, PositionResponse};
use crate::openf1::models::{Driver, Lap, Pit, Position};

/// Build lap-by-lap position series. Each position sample is bucketed onto the
/// lap whose start precedes it, so the chart steps at lap boundaries.
pub fn build_positions(
    drivers: &[Driver],
    laps: &[Lap],
    positions: &[Position],
    pits: &[Pit],
) -> PositionResponse {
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

    let mut positions_by_driver: HashMap<i64, Vec<&Position>> = HashMap::new();
    for position in positions {
        positions_by_driver
            .entry(position.driver_number)
            .or_default()
            .push(position);
    }
    for list in positions_by_driver.values_mut() {
        list.sort_by(|a, b| a.date.cmp(&b.date));
    }

    let mut tracks = Vec::new();
    let mut total_laps = 0;

    for (driver_number, driver_laps) in &laps_by_driver {
        total_laps = total_laps.max(
            driver_laps
                .iter()
                .map(|lap| lap.lap_number)
                .max()
                .unwrap_or(0),
        );

        let driver = lookup.get(driver_number).copied();
        let acronym = driver
            .map(driver_acronym)
            .unwrap_or_else(|| driver_number.to_string());
        let colour = driver
            .map(driver_colour)
            .unwrap_or_else(|| "#71717a".into());

        let samples = positions_by_driver.get(driver_number);
        let mut points = Vec::new();
        let mut cursor = 0usize;
        let mut current: Option<i32> = None;

        if let Some(samples) = samples {
            for lap in driver_laps {
                if let Some(start) = lap.date_start.as_deref() {
                    while cursor < samples.len() && samples[cursor].date.as_str() <= start {
                        current = Some(samples[cursor].position);
                        cursor += 1;
                    }
                }
                if let Some(position) = current {
                    points.push(PositionPoint {
                        lap: lap.lap_number,
                        position,
                    });
                }
            }

            if points.is_empty() {
                for (index, sample) in samples.iter().enumerate() {
                    points.push(PositionPoint {
                        lap: i32::try_from(index + 1).unwrap_or(i32::MAX),
                        position: sample.position,
                    });
                }
            }
        }

        if !points.is_empty() {
            tracks.push(DriverTrack {
                driver_number: *driver_number as i32,
                acronym,
                team_colour: colour.clone(),
                color: colour,
                points,
            });
        }
    }

    tracks.sort_by_key(|track| {
        track
            .points
            .last()
            .map(|point| point.position)
            .unwrap_or(i32::MAX)
    });

    let pit_stops = pits
        .iter()
        .map(|pit| {
            let driver = lookup.get(&pit.driver_number).copied();
            PitMarker {
                driver_number: pit.driver_number as i32,
                acronym: driver
                    .map(driver_acronym)
                    .unwrap_or_else(|| pit.driver_number.to_string()),
                lap_number: pit.lap_number,
                pit_duration: pit.pit_duration,
            }
        })
        .collect();

    PositionResponse {
        drivers: tracks,
        pit_stops,
        total_laps,
    }
}
