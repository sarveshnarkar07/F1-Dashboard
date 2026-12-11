use std::collections::HashMap;

use super::{driver_acronym, driver_colour, driver_lookup};
use crate::dto::{PacePoint, SeasonProjectionPoint, SeasonStanding, SeasonSummary, TeammateH2H};
use crate::error::AppError;
use crate::openf1::client::OpenF1Client;
use crate::openf1::models::{Driver, SessionResult};

struct RaceData {
    round: i32,
    meeting: String,
    results: Vec<SessionResult>,
    drivers: Vec<Driver>,
}

#[derive(Default)]
struct DriverAggregate {
    points: f64,
    wins: i32,
    podiums: i32,
    acronym: String,
    team_name: String,
    team_colour: String,
}

/// Season-wide standings, championship projections, teammate head-to-head and
/// per-race average pace. Results and drivers are fetched once per race and
/// cached by the shared OpenF1 client.
pub async fn build_season(client: &OpenF1Client, year: i32) -> Result<SeasonSummary, AppError> {
    let (sessions, meetings) =
        tokio::try_join!(client.sessions_by_year(year), client.meetings(year),)?;

    let meeting_names: HashMap<i64, String> = meetings
        .iter()
        .map(|meeting| (meeting.meeting_key, meeting.meeting_name.clone()))
        .collect();

    let mut races: Vec<_> = sessions
        .into_iter()
        .filter(|session| session.session_type.eq_ignore_ascii_case("race"))
        .collect();
    races.sort_by(|a, b| a.date_start.cmp(&b.date_start));

    let mut race_data = Vec::with_capacity(races.len());
    for (index, session) in races.iter().enumerate() {
        let (results, drivers) = tokio::try_join!(
            client.session_results(session.session_key),
            client.drivers(session.session_key),
        )?;

        let meeting = meeting_names
            .get(&session.meeting_key)
            .cloned()
            .or_else(|| session.circuit_short_name.clone())
            .unwrap_or_default();

        race_data.push(RaceData {
            round: index as i32 + 1,
            meeting,
            results,
            drivers,
        });
    }

    Ok(aggregate(year, &race_data))
}

fn is_classified(result: &SessionResult) -> bool {
    result.position.is_some()
        && !result.dnf.unwrap_or(false)
        && !result.dns.unwrap_or(false)
        && !result.dsq.unwrap_or(false)
}

fn aggregate(year: i32, races: &[RaceData]) -> SeasonSummary {
    let mut aggregates: HashMap<i64, DriverAggregate> = HashMap::new();
    let mut points_by_round: Vec<HashMap<i64, f64>> = Vec::with_capacity(races.len());
    let mut pace = Vec::new();

    for race in races {
        let lookup = driver_lookup(&race.drivers);
        let mut this_round = HashMap::new();

        for result in &race.results {
            let driver = lookup.get(&result.driver_number).copied();
            let acronym = driver
                .map(driver_acronym)
                .unwrap_or_else(|| result.driver_number.to_string());
            let colour = driver
                .map(driver_colour)
                .unwrap_or_else(|| "#71717a".into());

            let points = result.points.unwrap_or(0.0);
            let entry = aggregates.entry(result.driver_number).or_default();
            entry.points += points;
            entry.acronym = acronym.clone();
            entry.team_colour = colour.clone();
            if let Some(team_name) = driver.and_then(|driver| driver.team_name.clone()) {
                if !team_name.is_empty() {
                    entry.team_name = team_name;
                }
            }
            if let Some(position) = result.position {
                if position == 1 {
                    entry.wins += 1;
                }
                if position <= 3 {
                    entry.podiums += 1;
                }
            }

            this_round.insert(result.driver_number, points);

            if let (Some(duration), Some(laps)) = (result.duration, result.number_of_laps) {
                if duration > 0.0 && laps > 0 && is_classified(result) {
                    pace.push(PacePoint {
                        round: race.round,
                        meeting: race.meeting.clone(),
                        driver_number: result.driver_number as i32,
                        acronym,
                        team_colour: colour,
                        avg_lap: duration / f64::from(laps),
                    });
                }
            }
        }

        points_by_round.push(this_round);
    }

    let mut ranked: Vec<(i64, DriverAggregate)> = aggregates.into_iter().collect();
    ranked.sort_by(|a, b| {
        b.1.points
            .partial_cmp(&a.1.points)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(b.1.wins.cmp(&a.1.wins))
            .then(a.0.cmp(&b.0))
    });

    let standings = ranked
        .iter()
        .enumerate()
        .map(|(index, (driver_number, aggregate))| SeasonStanding {
            position: index as i32 + 1,
            driver_number: *driver_number as i32,
            acronym: aggregate.acronym.clone(),
            team_name: aggregate.team_name.clone(),
            team_colour: aggregate.team_colour.clone(),
            points: aggregate.points,
            wins: aggregate.wins,
            podiums: aggregate.podiums,
        })
        .collect();

    let projections = build_projections(races, &ranked, &points_by_round);
    let teammates = build_teammates(races, &ranked);
    pace.sort_by(|a, b| {
        a.round.cmp(&b.round).then(
            a.avg_lap
                .partial_cmp(&b.avg_lap)
                .unwrap_or(std::cmp::Ordering::Equal),
        )
    });

    SeasonSummary {
        year,
        standings,
        projections,
        teammates,
        pace,
    }
}

fn build_projections(
    races: &[RaceData],
    ranked: &[(i64, DriverAggregate)],
    points_by_round: &[HashMap<i64, f64>],
) -> Vec<SeasonProjectionPoint> {
    let leaders: Vec<&(i64, DriverAggregate)> = ranked.iter().take(8).collect();
    let mut cumulative: HashMap<i64, f64> = HashMap::new();
    let mut projections = Vec::new();

    for (index, race) in races.iter().enumerate() {
        let round_points = points_by_round.get(index);
        for (driver_number, aggregate) in &leaders {
            let earned = round_points
                .and_then(|points| points.get(driver_number).copied())
                .unwrap_or(0.0);
            let total = cumulative.entry(*driver_number).or_insert(0.0);
            *total += earned;
            projections.push(SeasonProjectionPoint {
                round: race.round,
                meeting: race.meeting.clone(),
                driver_number: *driver_number as i32,
                acronym: aggregate.acronym.clone(),
                team_colour: aggregate.team_colour.clone(),
                cumulative_points: *total,
            });
        }
    }

    projections
}

fn build_teammates(races: &[RaceData], ranked: &[(i64, DriverAggregate)]) -> Vec<TeammateH2H> {
    let acronyms: HashMap<i64, String> = ranked
        .iter()
        .map(|(driver_number, aggregate)| (*driver_number, aggregate.acronym.clone()))
        .collect();

    let mut teams: HashMap<String, Vec<i64>> = HashMap::new();
    for (driver_number, aggregate) in ranked {
        if !aggregate.team_name.is_empty() {
            teams
                .entry(aggregate.team_name.clone())
                .or_default()
                .push(*driver_number);
        }
    }

    let mut teammates = Vec::new();
    for (team_name, mut members) in teams {
        if members.len() != 2 {
            continue;
        }
        members.sort_unstable();
        let driver_a = members[0];
        let driver_b = members[1];

        let mut race_wins_a = 0;
        let mut race_wins_b = 0;
        for race in races {
            let position_a = classified_position(&race.results, driver_a);
            let position_b = classified_position(&race.results, driver_b);
            if let (Some(position_a), Some(position_b)) = (position_a, position_b) {
                if position_a < position_b {
                    race_wins_a += 1;
                } else if position_b < position_a {
                    race_wins_b += 1;
                }
            }
        }

        teammates.push(TeammateH2H {
            team_name,
            driver_a: acronyms
                .get(&driver_a)
                .cloned()
                .unwrap_or_else(|| driver_a.to_string()),
            driver_b: acronyms
                .get(&driver_b)
                .cloned()
                .unwrap_or_else(|| driver_b.to_string()),
            race_wins_a,
            race_wins_b,
        });
    }

    teammates.sort_by(|a, b| a.team_name.cmp(&b.team_name));
    teammates
}

fn classified_position(results: &[SessionResult], driver_number: i64) -> Option<i32> {
    results
        .iter()
        .find(|result| result.driver_number == driver_number && is_classified(result))
        .and_then(|result| result.position)
}
