/// Normalize an OpenF1 `team_colour` (usually hex without `#`) to a CSS color.
pub fn normalize_colour(raw: Option<&str>) -> String {
    match raw {
        Some(value) if !value.trim().is_empty() => {
            let value = value.trim();
            if value.starts_with('#') {
                value.to_string()
            } else {
                format!("#{value}")
            }
        }
        _ => "#71717a".to_string(),
    }
}

/// Driver display code, falling back to the car number when absent.
pub fn acronym_of(driver_number: i64, raw: Option<&str>) -> String {
    raw.filter(|value| !value.is_empty())
        .map(|value| value.to_string())
        .unwrap_or_else(|| driver_number.to_string())
}
