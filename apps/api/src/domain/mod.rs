use std::collections::HashMap;

use crate::openf1::models::Driver;
use crate::util::{acronym_of, normalize_colour};

pub mod laps;
pub mod position;
pub mod race_strategy;
pub mod replay;
pub mod season;
pub mod session;
pub mod strategy;
pub mod telemetry;
pub mod track;

pub fn driver_acronym(driver: &Driver) -> String {
    acronym_of(driver.driver_number, driver.name_acronym.as_deref())
}

pub fn driver_colour(driver: &Driver) -> String {
    normalize_colour(driver.team_colour.as_deref())
}

pub fn driver_lookup(drivers: &[Driver]) -> HashMap<i64, &Driver> {
    drivers
        .iter()
        .map(|driver| (driver.driver_number, driver))
        .collect()
}
