use std::collections::{HashMap, HashSet};

use super::{driver_acronym, driver_colour, driver_lookup};
use crate::dto::{FastestLapDto, LapDto, LapsResponse};
use crate::openf1::models::{Driver, Lap, Pit, Stint};

/// Build the lap-analysis payload: every lap enriched with compound/stint
/// context and pit flags, plus each driver's fastest clean lap.
pub fn build_laps(
    drivers: &[Driver],
    laps: &[Lap],
    stints: &[Stint],
    pits: &[Pit],
) -> LapsResponse {
    let lookup = driver_lookup(drivers);
    let pit_set: HashSet<(i64, i32)> = pits
        .iter()
        .map(|pit| (pit.driver_number, pit.lap_number))
        .collect();

    let mut stints_by_driver: HashMap<i64, Vec<&Stint>> = HashMap::new();
    for stint in stints {
        stints_by_driver
            .entry(stint.driver_number)
            .or_default()
            .push(stint);
    }

    let mut best: HashMap<i64, f64> = HashMap::new();
    for lap in laps {
        if lap.is_pit_out_lap == Some(true) {
            continue;
        }
        if let Some(duration) = lap.lap_duration {
            let entry = best.entry(lap.driver_number).or_insert(f64::MAX);
            if duration < *entry {
                *entry = duration;
            }
        }
    }

    let mut out = Vec::with_capacity(laps.len());
    for lap in laps {
        let driver = lookup.get(&lap.driver_number).copied();
        let acronym = driver
            .map(driver_acronym)
            .unwrap_or_else(|| lap.driver_number.to_string());
        let colour = driver
            .map(driver_colour)
            .unwrap_or_else(|| "#71717a".into());

        let stint = stints_by_driver.get(&lap.driver_number).and_then(|list| {
            list.iter()
                .find(|s| lap.lap_number >= s.lap_start && lap.lap_number <= s.lap_end)
        });
        let compound = stint.map(|s| s.compound.clone());
        let tyre_age = stint.map(|s| s.tyre_age_at_start + (lap.lap_number - s.lap_start));

        let is_outlier = match (lap.lap_duration, best.get(&lap.driver_number)) {
            (Some(duration), Some(&best_lap)) if best_lap > 0.0 => duration > best_lap * 1.07,
            _ => false,
        };

        out.push(LapDto {
            driver_number: lap.driver_number as i32,
            acronym,
            team_colour: colour,
            lap_number: lap.lap_number,
            lap_time: lap.lap_duration,
            sector1: lap.duration_sector_1,
            sector2: lap.duration_sector_2,
            sector3: lap.duration_sector_3,
            compound,
            tyre_age,
            is_pit_out: lap.is_pit_out_lap.unwrap_or(false),
            is_pit_in: pit_set.contains(&(lap.driver_number, lap.lap_number)),
            is_outlier,
        });
    }

    let mut fastest_by_driver: HashMap<i64, &Lap> = HashMap::new();
    for lap in laps {
        if lap.is_pit_out_lap == Some(true) {
            continue;
        }
        let Some(duration) = lap.lap_duration else {
            continue;
        };
        let entry = fastest_by_driver.entry(lap.driver_number).or_insert(lap);
        if duration < entry.lap_duration.unwrap_or(f64::MAX) {
            *entry = lap;
        }
    }

    let mut fastest_laps: Vec<&Lap> = fastest_by_driver.values().copied().collect();
    fastest_laps.sort_by(|a, b| {
        a.lap_duration
            .unwrap_or(f64::MAX)
            .partial_cmp(&b.lap_duration.unwrap_or(f64::MAX))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let leader = fastest_laps
        .first()
        .and_then(|lap| lap.lap_duration)
        .unwrap_or(0.0);

    let fastest_laps = fastest_laps
        .into_iter()
        .map(|lap| {
            let driver = lookup.get(&lap.driver_number).copied();
            let duration = lap.lap_duration.unwrap_or(0.0);
            FastestLapDto {
                driver_number: lap.driver_number as i32,
                acronym: driver
                    .map(driver_acronym)
                    .unwrap_or_else(|| lap.driver_number.to_string()),
                team_colour: driver
                    .map(driver_colour)
                    .unwrap_or_else(|| "#71717a".into()),
                lap_number: lap.lap_number,
                lap_time: duration,
                compound: compound_for(&stints_by_driver, lap.driver_number, lap.lap_number),
                gap_to_leader: duration - leader,
            }
        })
        .collect();

    LapsResponse {
        laps: out,
        fastest_laps,
    }
}

fn compound_for(stints: &HashMap<i64, Vec<&Stint>>, driver: i64, lap: i32) -> Option<String> {
    stints
        .get(&driver)?
        .iter()
        .find(|s| lap >= s.lap_start && lap <= s.lap_end)
        .map(|s| s.compound.clone())
}
