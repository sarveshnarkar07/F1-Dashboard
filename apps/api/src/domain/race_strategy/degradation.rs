//! Clean-air pace extraction and per-compound tyre-degradation fitting.
//!
//! Everything here is pure: it takes OpenF1 session rows and returns models.
//! No network, no panics on sparse data.

use std::collections::{HashMap, HashSet};

use crate::openf1::models::{Lap, Pit, Stint};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Compound {
    Soft,
    Medium,
    Hard,
    Intermediate,
    Wet,
    Unknown,
}

impl Compound {
    pub const DRY: [Compound; 3] = [Compound::Soft, Compound::Medium, Compound::Hard];

    pub fn parse(raw: &str) -> Self {
        match raw.trim().to_uppercase().as_str() {
            "SOFT" => Compound::Soft,
            "MEDIUM" => Compound::Medium,
            "HARD" => Compound::Hard,
            "INTERMEDIATE" => Compound::Intermediate,
            "WET" => Compound::Wet,
            _ => Compound::Unknown,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Compound::Soft => "SOFT",
            Compound::Medium => "MEDIUM",
            Compound::Hard => "HARD",
            Compound::Intermediate => "INTERMEDIATE",
            Compound::Wet => "WET",
            Compound::Unknown => "UNKNOWN",
        }
    }

    pub fn index(self) -> Option<usize> {
        match self {
            Compound::Soft => Some(0),
            Compound::Medium => Some(1),
            Compound::Hard => Some(2),
            _ => None,
        }
    }

    pub fn from_index(index: usize) -> Self {
        match index {
            0 => Compound::Soft,
            1 => Compound::Medium,
            2 => Compound::Hard,
            _ => Compound::Unknown,
        }
    }

    pub fn is_dry(self) -> bool {
        matches!(self, Compound::Soft | Compound::Medium | Compound::Hard)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Confidence {
    High,
    Medium,
    Low,
}

impl Confidence {
    pub fn as_str(self) -> &'static str {
        match self {
            Confidence::High => "high",
            Confidence::Medium => "medium",
            Confidence::Low => "low",
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct FitPoint {
    pub driver_number: i64,
    pub tyre_age: i32,
    pub lap_time: f64,
    pub corrected_time: f64,
}

#[derive(Debug, Clone)]
pub struct DegradationModel {
    pub compound: Compound,
    pub base_offset_s: f64,
    pub linear_s_per_lap: f64,
    pub quadratic_term: Option<f64>,
    pub sample_count: usize,
    pub r2: f64,
    pub confidence: Confidence,
    pub scatter: Vec<FitPoint>,
}

impl DegradationModel {
    /// Predicted fuel-corrected lap time at a given tyre age.
    pub fn predict(&self, age: f64) -> f64 {
        self.base_offset_s
            + self.linear_s_per_lap * age
            + self.quadratic_term.unwrap_or(0.0) * age * age
    }
}

#[derive(Debug, Clone)]
pub struct CleanLap {
    pub driver_number: i64,
    pub lap_number: i32,
    pub compound: Compound,
    pub tyre_age: i32,
    pub lap_time: f64,
    pub corrected_time: f64,
}

/// Normalise a lap to a zero-fuel baseline.
pub fn fuel_correct(lap_time: f64, lap_number: i32, total_laps: i32, fuel_effect: f64) -> f64 {
    let remaining = (total_laps - lap_number).max(0) as f64;
    lap_time - fuel_effect * remaining
}

/// Build the clean-lap set used for regression.
pub fn build_clean_laps(
    laps: &[Lap],
    stints: &[Stint],
    pits: &[Pit],
    neutral_laps: &HashSet<i32>,
    total_laps: i32,
    fuel_effect: f64,
) -> Vec<CleanLap> {
    let cap = total_laps.max(1);

    let mut stint_lookup: HashMap<(i64, i32), (Compound, i32)> = HashMap::new();
    for stint in stints {
        let compound = Compound::parse(&stint.compound);
        let start = stint.lap_start.max(1);
        let end = stint.lap_end.min(cap);
        for lap in start..=end {
            let age = stint.tyre_age_at_start + (lap - stint.lap_start);
            stint_lookup.insert((stint.driver_number, lap), (compound, age.max(0)));
        }
    }

    let pit_in: HashSet<(i64, i32)> = pits
        .iter()
        .map(|pit| (pit.driver_number, pit.lap_number))
        .collect();

    // First pass: the cheap, unambiguous exclusions.
    let mut raw: Vec<(i64, i32, Compound, i32, f64)> = Vec::new();
    for lap in laps {
        let number = lap.lap_number;
        if number <= 1 || number > cap {
            continue;
        }
        if lap.is_pit_out_lap == Some(true) {
            continue;
        }
        if neutral_laps.contains(&number) {
            continue;
        }
        if pit_in.contains(&(lap.driver_number, number)) {
            continue;
        }
        let Some(duration) = lap.lap_duration else {
            continue;
        };
        if !duration.is_finite() || duration <= 0.0 {
            continue;
        }
        let Some(&(compound, age)) = stint_lookup.get(&(lap.driver_number, number)) else {
            continue;
        };
        if !compound.is_dry() {
            continue;
        }
        raw.push((lap.driver_number, number, compound, age, duration));
    }

    // Per-driver median + MAD for traffic/outlier rejection.
    let mut by_driver: HashMap<i64, Vec<f64>> = HashMap::new();
    for (driver, _, _, _, time) in &raw {
        by_driver.entry(*driver).or_default().push(*time);
    }
    let mut stats: HashMap<i64, (f64, f64)> = HashMap::new();
    for (driver, mut values) in by_driver {
        let driver_median = median(&mut values);
        let mut deviations: Vec<f64> = values
            .iter()
            .map(|value| (value - driver_median).abs())
            .collect();
        let mad = median(&mut deviations);
        stats.insert(driver, (driver_median, mad));
    }

    let mut clean = Vec::with_capacity(raw.len());
    for (driver, number, compound, age, time) in raw {
        let Some(&(median, mad)) = stats.get(&driver) else {
            continue;
        };
        if time > median * 1.07 || time < median * 0.93 {
            continue;
        }
        if mad > 0.05 && (time - median).abs() > 3.5 * mad {
            continue;
        }
        clean.push(CleanLap {
            driver_number: driver,
            lap_number: number,
            compound,
            tyre_age: age,
            lap_time: time,
            corrected_time: fuel_correct(time, number, total_laps, fuel_effect),
        });
    }

    clean
}

/// Fit one model per dry compound. Compounds with too few points fall back to
/// prior slopes and are marked low confidence.
pub fn fit_models(clean: &[CleanLap], reference_pace: f64) -> Vec<DegradationModel> {
    Compound::DRY
        .iter()
        .map(|&compound| {
            let points: Vec<FitPoint> = clean
                .iter()
                .filter(|lap| lap.compound == compound)
                .map(|lap| FitPoint {
                    driver_number: lap.driver_number,
                    tyre_age: lap.tyre_age,
                    lap_time: lap.lap_time,
                    corrected_time: lap.corrected_time,
                })
                .collect();
            fit_compound(compound, &points, reference_pace)
        })
        .collect()
}

fn fit_compound(compound: Compound, points: &[FitPoint], reference_pace: f64) -> DegradationModel {
    if points.len() < 5 {
        return fallback_model(compound, points, reference_pace);
    }

    // Driver-centred y removes per-driver pace differences, so the slope is
    // tyre degradation rather than "who is quicker".
    let centered = driver_centered(points);
    let Some((_intercept, slope, linear_r2)) = linear_fit(&centered) else {
        return fallback_model(compound, points, reference_pace);
    };

    let mut linear = slope;
    let mut quadratic = None;
    let mut r2 = linear_r2;
    let mut base = median_relative_base(&centered, reference_pace, linear, quadratic);

    if points.len() >= 12 {
        if let Some((_a, b, c, quadratic_r2)) = quadratic_fit(&centered) {
            if quadratic_r2 > linear_r2 + 0.05 && c.abs() < 0.02 {
                linear = b;
                quadratic = Some(c);
                r2 = quadratic_r2;
                base = median_relative_base(&centered, reference_pace, linear, quadratic);
            }
        }
    }

    let confidence = if points.len() >= 20 && r2 >= 0.4 {
        Confidence::High
    } else if points.len() >= 8 {
        Confidence::Medium
    } else {
        Confidence::Low
    };

    DegradationModel {
        compound,
        base_offset_s: base,
        linear_s_per_lap: linear,
        quadratic_term: quadratic,
        sample_count: points.len(),
        r2: r2.clamp(0.0, 1.0),
        confidence,
        scatter: cap_scatter(points, 400),
    }
}

fn driver_centered(points: &[FitPoint]) -> Vec<(f64, f64)> {
    let mut sums: std::collections::HashMap<i64, (f64, usize)> = std::collections::HashMap::new();
    for point in points {
        let entry = sums.entry(point.driver_number).or_insert((0.0, 0));
        entry.0 += point.corrected_time;
        entry.1 += 1;
    }
    let means: std::collections::HashMap<i64, f64> = sums
        .into_iter()
        .map(|(driver, (sum, count))| (driver, sum / count.max(1) as f64))
        .collect();
    points
        .iter()
        .map(|point| {
            let mean = means.get(&point.driver_number).copied().unwrap_or(0.0);
            (point.tyre_age as f64, point.corrected_time - mean)
        })
        .collect()
}

fn median_relative_base(
    centered: &[(f64, f64)],
    reference_pace: f64,
    linear: f64,
    quadratic: Option<f64>,
) -> f64 {
    let quad = quadratic.unwrap_or(0.0);
    let mut values: Vec<f64> = centered
        .iter()
        .map(|(age, relative)| relative - linear * age - quad * age * age)
        .collect();
    reference_pace + median(&mut values)
}

fn fallback_model(
    compound: Compound,
    points: &[FitPoint],
    reference_pace: f64,
) -> DegradationModel {
    let (offset, slope) = match compound {
        Compound::Soft => (-0.55, 0.085),
        Compound::Medium => (0.0, 0.060),
        Compound::Hard => (0.45, 0.045),
        _ => (0.0, 0.060),
    };
    let reference = if reference_pace.is_finite() && reference_pace > 0.0 {
        reference_pace
    } else {
        90.0
    };
    DegradationModel {
        compound,
        base_offset_s: reference + offset,
        linear_s_per_lap: slope,
        quadratic_term: None,
        sample_count: points.len(),
        r2: 0.0,
        confidence: Confidence::Low,
        scatter: cap_scatter(points, 200),
    }
}

fn cap_scatter(points: &[FitPoint], cap: usize) -> Vec<FitPoint> {
    if points.len() <= cap {
        return points.to_vec();
    }
    let step = (points.len() as f64 / cap as f64).ceil() as usize;
    points.iter().step_by(step.max(1)).copied().collect()
}

fn linear_fit(points: &[(f64, f64)]) -> Option<(f64, f64, f64)> {
    let n = points.len() as f64;
    let mut sx = 0.0;
    let mut sy = 0.0;
    let mut sxx = 0.0;
    let mut sxy = 0.0;
    for (x, y) in points {
        sx += x;
        sy += y;
        sxx += x * x;
        sxy += x * y;
    }
    let denominator = n * sxx - sx * sx;
    if denominator.abs() < 1e-9 {
        return None;
    }
    let slope = (n * sxy - sx * sy) / denominator;
    let intercept = (sy - slope * sx) / n;
    let mean = sy / n;
    let mut ss_res = 0.0;
    let mut ss_tot = 0.0;
    for (x, y) in points {
        let predicted = intercept + slope * x;
        ss_res += (y - predicted).powi(2);
        ss_tot += (y - mean).powi(2);
    }
    let r2 = if ss_tot < 1e-9 {
        0.0
    } else {
        1.0 - ss_res / ss_tot
    };
    Some((intercept, slope, r2))
}

fn quadratic_fit(points: &[(f64, f64)]) -> Option<(f64, f64, f64, f64)> {
    let n = points.len() as f64;
    let mut sx = 0.0;
    let mut sx2 = 0.0;
    let mut sx3 = 0.0;
    let mut sx4 = 0.0;
    let mut sy = 0.0;
    let mut sxy = 0.0;
    let mut sx2y = 0.0;
    for (x, y) in points {
        sx += x;
        sx2 += x * x;
        sx3 += x * x * x;
        sx4 += x * x * x * x;
        sy += y;
        sxy += x * y;
        sx2y += x * x * y;
    }
    let matrix = [[n, sx, sx2, sy], [sx, sx2, sx3, sxy], [sx2, sx3, sx4, sx2y]];
    let [a, b, c] = solve3(matrix)?;

    let mean = sy / n;
    let mut ss_res = 0.0;
    let mut ss_tot = 0.0;
    for (x, y) in points {
        let predicted = a + b * x + c * x * x;
        ss_res += (y - predicted).powi(2);
        ss_tot += (y - mean).powi(2);
    }
    let r2 = if ss_tot < 1e-9 {
        0.0
    } else {
        1.0 - ss_res / ss_tot
    };
    Some((a, b, c, r2))
}

fn solve3(mut matrix: [[f64; 4]; 3]) -> Option<[f64; 3]> {
    for column in 0..3 {
        let mut pivot = column;
        for row in (column + 1)..3 {
            if matrix[row][column].abs() > matrix[pivot][column].abs() {
                pivot = row;
            }
        }
        if matrix[pivot][column].abs() < 1e-9 {
            return None;
        }
        matrix.swap(column, pivot);
        let diagonal = matrix[column][column];
        for value in matrix[column].iter_mut().skip(column) {
            *value /= diagonal;
        }
        for row in 0..3 {
            if row == column {
                continue;
            }
            let factor = matrix[row][column];
            for index in column..4 {
                matrix[row][index] -= factor * matrix[column][index];
            }
        }
    }
    Some([matrix[0][3], matrix[1][3], matrix[2][3]])
}

fn median(values: &mut [f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let len = values.len();
    if len.is_multiple_of(2) {
        (values[len / 2 - 1] + values[len / 2]) / 2.0
    } else {
        values[len / 2]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn clean(compound: Compound, age: i32, corrected: f64) -> CleanLap {
        CleanLap {
            driver_number: 1,
            lap_number: age + 1,
            compound,
            tyre_age: age,
            lap_time: corrected,
            corrected_time: corrected,
        }
    }

    #[test]
    fn fuel_correction_removes_fuel_effect() {
        // 10 laps left at 0.033 s/lap -> 0.33 s slower than zero-fuel.
        let corrected = fuel_correct(90.33, 50, 60, 0.033);
        assert!((corrected - 90.0).abs() < 1e-9);
    }

    #[test]
    fn linear_fit_recovers_known_slope() {
        let points: Vec<CleanLap> = (0..15)
            .map(|age| clean(Compound::Medium, age, 90.0 + 0.08 * age as f64))
            .collect();
        let models = fit_models(&points, 90.0);
        let medium = models
            .iter()
            .find(|model| model.compound == Compound::Medium)
            .expect("medium model");
        assert!((medium.linear_s_per_lap - 0.08).abs() < 1e-6);
        assert!(medium.base_offset_s - 90.0 < 1e-6);
        assert!(medium.r2 > 0.99);
    }

    #[test]
    fn sparse_compounds_fall_back_without_panicking() {
        let points = [
            clean(Compound::Soft, 1, 91.0),
            clean(Compound::Soft, 2, 91.1),
        ];
        let models = fit_models(&points, 90.5);
        assert_eq!(models.len(), 3);
        let soft = models
            .iter()
            .find(|model| model.compound == Compound::Soft)
            .expect("soft model");
        assert_eq!(soft.sample_count, 2);
        assert_eq!(soft.confidence, Confidence::Low);
        assert!(soft.predict(10.0).is_finite());
        let hard = models
            .iter()
            .find(|model| model.compound == Compound::Hard)
            .expect("hard fallback");
        assert_eq!(hard.sample_count, 0);
        assert_eq!(hard.confidence, Confidence::Low);
    }

    #[test]
    fn empty_input_is_safe() {
        let models = fit_models(&[], 0.0);
        assert_eq!(models.len(), 3);
        for model in &models {
            assert!(model.predict(20.0).is_finite());
            assert_eq!(model.confidence, Confidence::Low);
        }
    }
}
