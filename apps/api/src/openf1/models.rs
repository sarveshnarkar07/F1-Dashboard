//! Serde mirrors of the OpenF1 `/v1` response objects. Fields are nullable in
//! the upstream API, so everything optional and `#[serde(default)]` at the
//! struct level keeps deserialization resilient to schema drift.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Meeting {
    pub meeting_key: i64,
    pub meeting_name: String,
    pub meeting_official_name: String,
    pub location: String,
    pub country_name: String,
    pub circuit_key: Option<i64>,
    pub circuit_short_name: String,
    pub date_start: String,
    pub gmt_offset: Option<String>,
    pub year: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Session {
    pub session_key: i64,
    pub session_type: String,
    pub session_name: String,
    pub date_start: String,
    pub date_end: Option<String>,
    pub meeting_key: i64,
    pub circuit_key: Option<i64>,
    pub circuit_short_name: Option<String>,
    pub country_name: Option<String>,
    pub year: i32,
    pub gmt_offset: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Driver {
    pub driver_number: i64,
    pub broadcast_name: Option<String>,
    pub full_name: Option<String>,
    pub name_acronym: Option<String>,
    pub team_name: Option<String>,
    pub team_colour: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub headshot_url: Option<String>,
    pub session_key: i64,
    pub meeting_key: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Lap {
    pub session_key: i64,
    pub driver_number: i64,
    pub lap_number: i32,
    pub date_start: Option<String>,
    pub lap_duration: Option<f64>,
    pub duration_sector_1: Option<f64>,
    pub duration_sector_2: Option<f64>,
    pub duration_sector_3: Option<f64>,
    pub i1_speed: Option<i32>,
    pub i2_speed: Option<i32>,
    pub st_speed: Option<i32>,
    pub is_pit_out_lap: Option<bool>,
    pub segments_sector_1: Option<Vec<Option<i32>>>,
    pub segments_sector_2: Option<Vec<Option<i32>>>,
    pub segments_sector_3: Option<Vec<Option<i32>>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct CarData {
    pub date: String,
    pub driver_number: i64,
    pub session_key: i64,
    pub meeting_key: Option<i64>,
    pub speed: Option<i64>,
    pub throttle: Option<i64>,
    pub brake: Option<i64>,
    pub n_gear: Option<i64>,
    pub rpm: Option<i64>,
    pub drs: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Position {
    pub date: String,
    pub driver_number: i64,
    pub position: i32,
    pub session_key: i64,
    pub meeting_key: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Stint {
    pub stint_number: i32,
    pub driver_number: i64,
    pub lap_start: i32,
    pub lap_end: i32,
    pub compound: String,
    pub tyre_age_at_start: i32,
    pub session_key: i64,
    pub meeting_key: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Pit {
    pub date: String,
    pub driver_number: i64,
    pub lap_number: i32,
    pub pit_duration: Option<f64>,
    pub session_key: i64,
    pub meeting_key: Option<i64>,
}

/// OpenF1 occasionally encodes lapped-car gaps as `"+1 LAP"` rather than a
/// number. Treat any non-numeric value as "unknown" instead of failing the
/// whole multi-megabyte response.
fn de_lap_gap<'de, D>(deserializer: D) -> Result<Option<f64>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    use serde::Deserialize;

    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match value {
        Some(serde_json::Value::Number(number)) => number.as_f64(),
        Some(serde_json::Value::String(text)) => text.parse::<f64>().ok(),
        _ => None,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Interval {
    pub date: String,
    pub session_key: i64,
    pub driver_number: i64,
    pub meeting_key: Option<i64>,
    #[serde(deserialize_with = "de_lap_gap")]
    pub gap_to_leader: Option<f64>,
    #[serde(deserialize_with = "de_lap_gap")]
    pub interval: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Location {
    pub date: String,
    pub session_key: i64,
    pub driver_number: i64,
    pub meeting_key: Option<i64>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub z: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct SessionResult {
    pub position: Option<i32>,
    pub driver_number: i64,
    pub number_of_laps: Option<i32>,
    pub points: Option<f64>,
    pub dnf: Option<bool>,
    pub dns: Option<bool>,
    pub dsq: Option<bool>,
    pub duration: Option<f64>,
    #[serde(deserialize_with = "de_lap_gap")]
    pub gap_to_leader: Option<f64>,
    pub session_key: i64,
    pub meeting_key: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct RaceControl {
    pub date: String,
    pub driver_number: Option<i64>,
    pub lap_number: Option<i32>,
    pub category: String,
    pub flag: Option<String>,
    pub scope: Option<String>,
    pub sector: Option<i32>,
    pub message: String,
    pub meeting_key: Option<i64>,
}

#[cfg(test)]
mod tests {
    use super::{Interval, SessionResult};

    #[test]
    fn lapped_gap_strings_decode_as_unknown() {
        let interval: Interval =
            serde_json::from_str(r#"{"driver_number":1,"gap_to_leader":"+1 LAP","interval":2.5}"#)
                .expect("interval should decode");
        assert_eq!(interval.gap_to_leader, None);
        assert_eq!(interval.interval, Some(2.5));
    }

    #[test]
    fn numeric_gaps_decode() {
        let interval: Interval =
            serde_json::from_str(r#"{"driver_number":1,"gap_to_leader":12.25,"interval":0.8}"#)
                .expect("interval should decode");
        assert_eq!(interval.gap_to_leader, Some(12.25));
        assert_eq!(interval.interval, Some(0.8));
    }

    #[test]
    fn result_gap_strings_decode_as_unknown() {
        let result: SessionResult = serde_json::from_str(
            r#"{"driver_number":1,"position":12,"points":0.0,"gap_to_leader":"+2 LAPS"}"#,
        )
        .expect("session result should decode");
        assert_eq!(result.gap_to_leader, None);
        assert_eq!(result.position, Some(12));
    }
}
