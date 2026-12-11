use chrono::{DateTime, Utc};

use super::{driver_acronym, driver_colour, driver_lookup};
use crate::dto::{TelemetryChannel, TelemetryDriver, TelemetryResponse};
use crate::error::AppError;
use crate::openf1::models::{CarData, Driver, Lap};

/// Shared distance grid resolution, in meters.
pub const GRID_STEP_M: f64 = 5.0;

/// One decoded car-data sample, re-based to lap-relative seconds and with a
/// cumulative distance derived by integrating speed.
#[derive(Debug, Clone, Copy, Default)]
pub struct Sample {
    pub t: f64,
    pub speed: f64,
    pub throttle: f64,
    pub brake: f64,
    pub gear: f64,
    pub rpm: f64,
    pub dist: f64,
}

pub fn parse_date(value: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(value)
        .ok()
        .map(|date| date.with_timezone(&Utc))
}

/// Decode a driver's raw car-data window into clean, sorted samples.
///
/// Distance is the trapezoidal integral of speed over time — OpenF1 does not
/// expose it, and this is the value the comparison is aligned on.
pub fn build_samples(car: &[CarData], lap_start: DateTime<Utc>, lap_duration: f64) -> Vec<Sample> {
    let mut rows: Vec<(f64, f64, f64, f64, f64, f64)> = car
        .iter()
        .filter_map(|sample| {
            let date = parse_date(&sample.date)?;
            let t = (date - lap_start).num_milliseconds() as f64 / 1000.0;
            if t < -0.5 || t > lap_duration + 0.5 {
                return None;
            }
            Some((
                t.max(0.0),
                sample.speed? as f64,
                sample.throttle? as f64,
                sample.brake? as f64,
                sample.n_gear? as f64,
                sample.rpm? as f64,
            ))
        })
        .collect();

    rows.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

    let mut out = Vec::with_capacity(rows.len());
    let mut distance = 0.0_f64;
    for index in 0..rows.len() {
        let (t, speed, throttle, brake, gear, rpm) = rows[index];
        if index > 0 {
            let (prev_t, prev_speed, ..) = rows[index - 1];
            let dt = t - prev_t;
            if dt > 0.0 {
                let avg_mps = (prev_speed + speed) * 0.5 / 3.6;
                distance += avg_mps * dt;
            }
        }
        out.push(Sample {
            t,
            speed,
            throttle,
            brake,
            gear,
            rpm,
            dist: distance,
        });
    }
    out
}

/// Linear interpolation of `y` at `x` over a monotonically increasing `xs`.
pub fn interp(xs: &[f64], ys: &[f64], x: f64) -> Option<f64> {
    if xs.is_empty() || xs.len() != ys.len() {
        return None;
    }
    if x <= xs[0] {
        return Some(ys[0]);
    }
    let last = xs.len() - 1;
    if x >= xs[last] {
        return Some(ys[last]);
    }

    let mut lo = 0usize;
    let mut hi = last;
    while hi - lo > 1 {
        let mid = (lo + hi) / 2;
        if xs[mid] <= x {
            lo = mid;
        } else {
            hi = mid;
        }
    }

    let (x0, x1) = (xs[lo], xs[hi]);
    let (y0, y1) = (ys[lo], ys[hi]);
    if (x1 - x0).abs() < f64::EPSILON {
        Some(y0)
    } else {
        Some(y0 + (y1 - y0) * (x - x0) / (x1 - x0))
    }
}

fn channel_at(samples: &[Sample], grid: &[f64], get: impl Fn(&Sample) -> f64) -> Vec<f64> {
    let xs: Vec<f64> = samples.iter().map(|sample| sample.dist).collect();
    let ys: Vec<f64> = samples.iter().map(&get).collect();
    grid.iter()
        .map(|&distance| interp(&xs, &ys, distance).unwrap_or(0.0))
        .collect()
}

/// Pick the requested lap, or the driver's fastest clean lap when unspecified.
pub fn select_lap(laps: &[Lap], driver: i64, wanted: Option<i32>) -> Option<&Lap> {
    let driver_laps: Vec<&Lap> = laps
        .iter()
        .filter(|lap| lap.driver_number == driver)
        .collect();

    if let Some(number) = wanted {
        return driver_laps.into_iter().find(|lap| lap.lap_number == number);
    }

    driver_laps
        .into_iter()
        .filter(|lap| lap.is_pit_out_lap != Some(true))
        .filter(|lap| lap.lap_duration.is_some() && lap.date_start.is_some())
        .min_by(|a, b| {
            a.lap_duration
                .unwrap_or(f64::MAX)
                .partial_cmp(&b.lap_duration.unwrap_or(f64::MAX))
                .unwrap_or(std::cmp::Ordering::Equal)
        })
}

/// Exact OpenF1 `date>=` / `date<=` window for a lap, with a small tail pad.
pub fn lap_window(lap: &Lap) -> Result<(String, String), AppError> {
    let start = lap
        .date_start
        .as_deref()
        .ok_or_else(|| AppError::BadRequest("lap has no date_start".into()))?;
    let duration = lap
        .lap_duration
        .ok_or_else(|| AppError::BadRequest("lap has no duration".into()))?;

    let start_dt = parse_date(start)
        .ok_or_else(|| AppError::BadRequest(format!("invalid lap date_start: {start}")))?;
    let end_dt = start_dt + chrono::Duration::milliseconds((duration * 1000.0) as i64 + 500);

    Ok((start.to_string(), end_dt.to_rfc3339()))
}

/// Align two drivers onto a shared distance grid and emit per-channel series
/// plus the continuous inter-driver time delta.
pub fn assemble(
    drivers: &[Driver],
    lap1: &Lap,
    lap2: &Lap,
    car1: &[CarData],
    car2: &[CarData],
) -> Result<TelemetryResponse, AppError> {
    let start1 = lap1
        .date_start
        .as_deref()
        .and_then(parse_date)
        .ok_or_else(|| AppError::Upstream("driver1 lap missing date_start".into()))?;
    let start2 = lap2
        .date_start
        .as_deref()
        .and_then(parse_date)
        .ok_or_else(|| AppError::Upstream("driver2 lap missing date_start".into()))?;
    let dur1 = lap1
        .lap_duration
        .ok_or_else(|| AppError::Upstream("driver1 lap missing duration".into()))?;
    let dur2 = lap2
        .lap_duration
        .ok_or_else(|| AppError::Upstream("driver2 lap missing duration".into()))?;

    let samples1 = build_samples(car1, start1, dur1);
    let samples2 = build_samples(car2, start2, dur2);
    if samples1.len() < 2 || samples2.len() < 2 {
        return Err(AppError::Upstream(
            "insufficient car data for the selected lap".into(),
        ));
    }

    let common = samples1[samples1.len() - 1]
        .dist
        .min(samples2[samples2.len() - 1].dist);
    if common <= GRID_STEP_M {
        return Err(AppError::Upstream(
            "lap distance too small to compare".into(),
        ));
    }

    let steps = (common / GRID_STEP_M).floor() as usize + 1;
    let distance: Vec<f64> = (0..steps).map(|i| i as f64 * GRID_STEP_M).collect();

    let time1 = channel_at(&samples1, &distance, |sample| sample.t);
    let time2 = channel_at(&samples2, &distance, |sample| sample.t);
    let delta: Vec<f64> = time1.iter().zip(time2.iter()).map(|(a, b)| a - b).collect();

    let lookup = driver_lookup(drivers);
    let meta1 = lookup.get(&lap1.driver_number).copied();
    let meta2 = lookup.get(&lap2.driver_number).copied();

    Ok(TelemetryResponse {
        grid_step: GRID_STEP_M,
        driver1: TelemetryDriver {
            driver_number: lap1.driver_number as i32,
            acronym: meta1
                .map(driver_acronym)
                .unwrap_or_else(|| lap1.driver_number.to_string()),
            team_colour: meta1.map(driver_colour).unwrap_or_else(|| "#71717a".into()),
            lap_number: lap1.lap_number,
            lap_duration: dur1,
            channel: TelemetryChannel {
                speed: channel_at(&samples1, &distance, |sample| sample.speed),
                throttle: channel_at(&samples1, &distance, |sample| sample.throttle),
                brake: channel_at(&samples1, &distance, |sample| sample.brake),
                gear: channel_at(&samples1, &distance, |sample| sample.gear),
                rpm: channel_at(&samples1, &distance, |sample| sample.rpm),
                time: time1,
            },
        },
        driver2: TelemetryDriver {
            driver_number: lap2.driver_number as i32,
            acronym: meta2
                .map(driver_acronym)
                .unwrap_or_else(|| lap2.driver_number.to_string()),
            team_colour: meta2.map(driver_colour).unwrap_or_else(|| "#71717a".into()),
            lap_number: lap2.lap_number,
            lap_duration: dur2,
            channel: TelemetryChannel {
                speed: channel_at(&samples2, &distance, |sample| sample.speed),
                throttle: channel_at(&samples2, &distance, |sample| sample.throttle),
                brake: channel_at(&samples2, &distance, |sample| sample.brake),
                gear: channel_at(&samples2, &distance, |sample| sample.gear),
                rpm: channel_at(&samples2, &distance, |sample| sample.rpm),
                time: time2,
            },
        },
        delta,
        distance,
    })
}
