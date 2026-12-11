use std::collections::HashMap;

use super::driver_lookup;
use crate::dto::{DriverDto, ResultRow, SessionOverview};
use crate::error::AppError;
use crate::openf1::client::OpenF1Client;
use crate::openf1::models::Position;
use crate::util::{acronym_of, normalize_colour};

/// Assemble the session overview. Fetches independently-cached resources
/// concurrently; the client's rate limiter serializes actual upstream calls.
pub async fn build_overview(
    client: &OpenF1Client,
    session_key: i64,
) -> Result<SessionOverview, AppError> {
    let sessions = client.session_by_key(session_key).await?;
    let session = sessions
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NotFound(format!("session {session_key}")))?;

    let (drivers, laps, positions) = tokio::try_join!(
        client.drivers(session_key),
        client.laps(session_key, None),
        client.positions(session_key),
    )?;

    let total_laps = laps.iter().map(|lap| lap.lap_number).max().unwrap_or(0);

    let mut latest: HashMap<i64, &Position> = HashMap::new();
    for position in &positions {
        match latest.get(&position.driver_number) {
            Some(existing) if existing.date >= position.date => {}
            _ => {
                latest.insert(position.driver_number, position);
            }
        }
    }

    let mut ordered: Vec<&Position> = latest.values().copied().collect();
    ordered.sort_by_key(|position| position.position);

    let is_race = session.session_type.eq_ignore_ascii_case("race");
    let lookup = driver_lookup(&drivers);

    let results = ordered
        .iter()
        .map(|position| {
            let driver = lookup.get(&position.driver_number).copied();
            ResultRow {
                position: position.position,
                driver_number: position.driver_number as i32,
                acronym: driver
                    .map(|d| acronym_of(d.driver_number, d.name_acronym.as_deref()))
                    .unwrap_or_else(|| position.driver_number.to_string()),
                team_name: driver.and_then(|d| d.team_name.clone()).unwrap_or_default(),
                team_colour: driver
                    .map(|d| normalize_colour(d.team_colour.as_deref()))
                    .unwrap_or_else(|| "#71717a".into()),
                points: if is_race {
                    race_points(position.position)
                } else {
                    0.0
                },
            }
        })
        .collect();

    let driver_dtos: Vec<DriverDto> = drivers.iter().map(DriverDto::from).collect();

    Ok(SessionOverview {
        session_key: session_key as i32,
        session_name: session.session_name,
        session_type: session.session_type,
        year: session.year,
        circuit_short_name: session.circuit_short_name.unwrap_or_default(),
        total_laps,
        drivers: driver_dtos,
        results,
    })
}

/// Standard F1 points for the top ten; zero elsewhere.
fn race_points(position: i32) -> f64 {
    match position {
        1 => 25.0,
        2 => 18.0,
        3 => 15.0,
        4 => 12.0,
        5 => 10.0,
        6 => 8.0,
        7 => 6.0,
        8 => 4.0,
        9 => 2.0,
        10 => 1.0,
        _ => 0.0,
    }
}
