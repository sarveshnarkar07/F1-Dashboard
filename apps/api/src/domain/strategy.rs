use std::collections::HashMap;

use super::{driver_acronym, driver_colour, driver_lookup};
use crate::dto::{StintRow, StrategyResponse};
use crate::openf1::models::{Driver, Lap, Stint};

/// Stint Gantt rows enriched with each stint's average clean-lap pace.
pub fn build_strategy(drivers: &[Driver], laps: &[Lap], stints: &[Stint]) -> StrategyResponse {
    let lookup = driver_lookup(drivers);

    let mut laps_by_driver: HashMap<i64, Vec<&Lap>> = HashMap::new();
    for lap in laps {
        laps_by_driver
            .entry(lap.driver_number)
            .or_default()
            .push(lap);
    }

    let mut rows = Vec::with_capacity(stints.len());
    let mut total_laps = 0;

    for stint in stints {
        total_laps = total_laps.max(stint.lap_end);

        let driver = lookup.get(&stint.driver_number).copied();
        let acronym = driver
            .map(driver_acronym)
            .unwrap_or_else(|| stint.driver_number.to_string());
        let colour = driver
            .map(driver_colour)
            .unwrap_or_else(|| "#71717a".into());

        let avg_lap_time = laps_by_driver.get(&stint.driver_number).and_then(|list| {
            let durations: Vec<f64> = list
                .iter()
                .filter(|lap| lap.lap_number >= stint.lap_start && lap.lap_number <= stint.lap_end)
                .filter_map(|lap| lap.lap_duration)
                .collect();
            if durations.is_empty() {
                None
            } else {
                Some(durations.iter().sum::<f64>() / durations.len() as f64)
            }
        });

        rows.push(StintRow {
            driver_number: stint.driver_number as i32,
            acronym,
            team_colour: colour,
            stint: stint.stint_number,
            lap_start: stint.lap_start,
            lap_end: stint.lap_end,
            lap_count: (stint.lap_end - stint.lap_start + 1).max(1),
            compound: stint.compound.clone(),
            tyre_age_at_start: stint.tyre_age_at_start,
            avg_lap_time,
        });
    }

    rows.sort_by(|a, b| {
        a.driver_number
            .cmp(&b.driver_number)
            .then(a.stint.cmp(&b.stint))
    });

    StrategyResponse {
        stints: rows,
        total_laps,
    }
}
