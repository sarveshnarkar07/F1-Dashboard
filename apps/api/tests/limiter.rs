use std::num::NonZeroU32;

use f1_api::openf1::client::canonical_cache_key;
use governor::{Quota, RateLimiter};

#[test]
fn cache_key_is_order_independent() {
    let a = canonical_cache_key(
        "laps",
        &[
            ("session_key".into(), "9".into()),
            ("driver_number".into(), "1".into()),
        ],
    );
    let b = canonical_cache_key(
        "laps",
        &[
            ("driver_number".into(), "1".into()),
            ("session_key".into(), "9".into()),
        ],
    );
    assert_eq!(a, b);
}

#[test]
fn cache_key_distinguishes_values() {
    let a = canonical_cache_key("laps", &[("session_key".into(), "9".into())]);
    let b = canonical_cache_key("laps", &[("session_key".into(), "10".into())]);
    assert_ne!(a, b);
}

#[test]
fn burst_bucket_enforces_configured_burst() {
    let limiter = RateLimiter::direct(
        Quota::per_second(NonZeroU32::new(2).unwrap()).allow_burst(NonZeroU32::new(3).unwrap()),
    );

    assert!(limiter.check().is_ok());
    assert!(limiter.check().is_ok());
    assert!(limiter.check().is_ok());
    assert!(limiter.check().is_err());
}
