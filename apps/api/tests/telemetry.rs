use chrono::{DateTime, Utc};
use f1_api::domain::telemetry::{build_samples, interp};
use f1_api::openf1::models::CarData;

fn car(date: &str, speed: i64) -> CarData {
    CarData {
        date: date.to_string(),
        driver_number: 1,
        session_key: 1,
        meeting_key: None,
        speed: Some(speed),
        throttle: Some(100),
        brake: Some(0),
        n_gear: Some(7),
        rpm: Some(12_000),
        drs: Some(0),
    }
}

fn lap_start() -> DateTime<Utc> {
    DateTime::parse_from_rfc3339("2024-03-02T15:00:00Z")
        .unwrap()
        .with_timezone(&Utc)
}

fn approx(a: f64, b: f64) -> bool {
    (a - b).abs() < 1e-6
}

#[test]
fn interpolation_is_linear() {
    let xs = [0.0, 10.0, 20.0];
    let ys = [0.0, 100.0, 200.0];

    let mid = interp(&xs, &ys, 5.0).unwrap();
    assert!(approx(mid, 50.0), "expected 50.0, got {mid}");

    let exact = interp(&xs, &ys, 10.0).unwrap();
    assert!(approx(exact, 100.0));
}

#[test]
fn interpolation_clamps_outside_range() {
    let xs = [0.0, 10.0];
    let ys = [5.0, 15.0];

    assert!(approx(interp(&xs, &ys, -3.0).unwrap(), 5.0));
    assert!(approx(interp(&xs, &ys, 99.0).unwrap(), 15.0));
    assert!(interp(&[], &[], 0.0).is_none());
}

#[test]
fn constant_speed_integrates_distance() {
    // 36 km/h == 10 m/s, one second apart => 10 m.
    let data = vec![
        car("2024-03-02T15:00:00.000Z", 36),
        car("2024-03-02T15:00:01.000Z", 36),
    ];
    let samples = build_samples(&data, lap_start(), 2.0);
    assert_eq!(samples.len(), 2);
    assert!(
        approx(samples[1].dist, 10.0),
        "expected 10.0 m, got {}",
        samples[1].dist
    );
}

#[test]
fn trapezoidal_distance_uses_average_speed() {
    // 0 -> 72 km/h (0 -> 20 m/s) over one second => average 10 m/s => 10 m.
    let data = vec![
        car("2024-03-02T15:00:00.000Z", 0),
        car("2024-03-02T15:00:01.000Z", 72),
    ];
    let samples = build_samples(&data, lap_start(), 2.0);
    assert!(
        approx(samples[1].dist, 10.0),
        "expected 10.0 m, got {}",
        samples[1].dist
    );
}

#[test]
fn samples_outside_lap_window_are_dropped() {
    let data = vec![
        car("2024-03-02T14:59:59.000Z", 36), // before lap
        car("2024-03-02T15:00:00.000Z", 36),
        car("2024-03-02T15:00:01.000Z", 36),
        car("2024-03-02T15:00:05.000Z", 36), // after short lap
    ];
    let samples = build_samples(&data, lap_start(), 1.5);
    assert_eq!(samples.len(), 2);
}
