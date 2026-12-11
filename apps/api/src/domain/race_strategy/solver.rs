//! Dynamic-programming strategy solver.
//!
//! State at the start of a lap: (compound, tyre age, stops made, used-compound
//! bitmask). Transition = drive the lap, optionally pit at the end. The search
//! is exhaustive within the configured stint caps, so it finds the true optimum
//! for the fitted curves. ~4k states per lap keeps this well under 10 ms.

use super::degradation::Compound;

const N_COMPOUNDS: usize = 3;
const N_MASKS: usize = 8;
const INF: f64 = f64::INFINITY;

#[derive(Debug, Clone, Copy)]
pub struct SolverModel {
    pub base: f64,
    pub linear: f64,
    pub quadratic: Option<f64>,
}

impl SolverModel {
    pub fn predict(&self, age: i32) -> f64 {
        let age = age as f64;
        self.base + self.linear * age + self.quadratic.unwrap_or(0.0) * age * age
    }
}

#[derive(Debug, Clone)]
pub struct SolverConfig {
    pub total_laps: i32,
    pub models: [SolverModel; 3],
    pub max_stint: [i32; 3],
    pub pit_loss_s: f64,
    pub max_stops: i32,
    pub min_stops: i32,
    pub require_two_compounds: bool,
    /// Index 0 unused; `sc_pit_laps[lap] == true` when a pit there is neutralised.
    pub sc_pit_laps: Vec<bool>,
    pub include_sc_windows: bool,
}

#[derive(Debug, Clone)]
pub struct StintPlan {
    pub stops: i32,
    pub compounds: Vec<Compound>,
    pub pit_laps: Vec<i32>,
    pub stint_lengths: Vec<i32>,
    pub total_time_s: f64,
}

#[derive(Debug, Clone, Default)]
pub struct SolverOutput {
    pub best: Option<StintPlan>,
    pub by_stops: Vec<StintPlan>,
}

pub fn solve(config: &SolverConfig) -> SolverOutput {
    let laps = config.total_laps.max(0) as usize;
    if laps == 0 {
        return SolverOutput::default();
    }

    let max_stint = [
        config.max_stint[0].max(1) as usize,
        config.max_stint[1].max(1) as usize,
        config.max_stint[2].max(1) as usize,
    ];
    let storage_age = max_stint.iter().copied().max().unwrap_or(30) + 1;
    let stops_max = config.max_stops.clamp(0, 6) as usize;
    let stops_width = stops_max + 1;
    let state_count = N_COMPOUNDS * (storage_age + 1) * stops_width * N_MASKS;

    let index = |compound: usize, age: usize, stops: usize, mask: usize| -> usize {
        ((compound * (storage_age + 1) + age) * stops_width + stops) * N_MASKS + mask
    };
    let decode = |value: usize| -> (usize, usize, usize, usize) {
        let mask = value % N_MASKS;
        let rest = value / N_MASKS;
        let stops = rest % stops_width;
        let rest = rest / stops_width;
        let age = rest % (storage_age + 1);
        let compound = rest / (storage_age + 1);
        (compound, age, stops, mask)
    };

    let mut costs = vec![INF; state_count];
    for compound in 0..N_COMPOUNDS {
        costs[index(compound, 0, 0, 1 << compound)] = 0.0;
    }

    let mut parents: Vec<Vec<u32>> = vec![vec![u32::MAX; state_count]; laps + 2];
    let mut actions: Vec<Vec<u8>> = vec![vec![0u8; state_count]; laps + 2];

    for lap in 1..=laps {
        let mut next = vec![INF; state_count];
        let mut next_parent = vec![u32::MAX; state_count];
        let mut next_action = vec![0u8; state_count];

        for (current, &cost) in costs.iter().enumerate() {
            if !cost.is_finite() {
                continue;
            }
            let (compound, age, stops, mask) = decode(current);
            if compound >= N_COMPOUNDS || age > max_stint[compound] {
                continue;
            }

            let drive = config.models[compound].predict(age as i32);

            // Drive the lap without stopping.
            let can_drive = age < max_stint[compound] || lap == laps;
            if can_drive {
                let next_age = if lap == laps {
                    (age + 1).min(storage_age)
                } else {
                    age + 1
                };
                relax(
                    &mut next,
                    &mut next_parent,
                    &mut next_action,
                    index(compound, next_age, stops, mask),
                    cost + drive,
                    current as u32,
                    0,
                );
            }

            // Drive the lap and pit at the end of it.
            if lap < laps && stops < stops_max {
                let loss = pit_loss(config, lap);
                for next_compound in 0..N_COMPOUNDS {
                    relax(
                        &mut next,
                        &mut next_parent,
                        &mut next_action,
                        index(next_compound, 0, stops + 1, mask | (1 << next_compound)),
                        cost + drive + loss,
                        current as u32,
                        1 + next_compound as u8,
                    );
                }
            }
        }

        costs = next;
        parents[lap + 1] = next_parent;
        actions[lap + 1] = next_action;
    }

    let min_stops = config.min_stops.max(0) as usize;
    let mut best: Option<(u32, f64)> = None;
    let mut best_by_stops: Vec<Option<(u32, f64)>> = vec![None; stops_width];

    for (state, &cost) in costs.iter().enumerate() {
        if !cost.is_finite() {
            continue;
        }
        let (_, _, stops, mask) = decode(state);
        if stops < min_stops || stops > stops_max {
            continue;
        }
        if config.require_two_compounds && mask.count_ones() < 2 {
            continue;
        }
        if best.is_none_or(|(_, best_cost)| cost < best_cost) {
            best = Some((state as u32, cost));
        }
        if let Some(slot) = best_by_stops.get_mut(stops) {
            if slot.is_none_or(|(_, slot_cost)| cost < slot_cost) {
                *slot = Some((state as u32, cost));
            }
        }
    }

    let Some((best_state, best_cost)) = best else {
        return SolverOutput::default();
    };

    let best_plan = reconstruct(
        best_state,
        best_cost,
        &parents,
        &actions,
        laps,
        storage_age,
        stops_width,
    );

    let mut by_stops = Vec::new();
    for slot in best_by_stops.iter().take(stops_max + 1).skip(1) {
        if let Some((state, cost)) = *slot {
            by_stops.push(reconstruct(
                state,
                cost,
                &parents,
                &actions,
                laps,
                storage_age,
                stops_width,
            ));
        }
    }

    SolverOutput {
        best: Some(best_plan),
        by_stops,
    }
}

fn pit_loss(config: &SolverConfig, lap: usize) -> f64 {
    if config.include_sc_windows && config.sc_pit_laps.get(lap).copied().unwrap_or(false) {
        config.pit_loss_s * 0.55
    } else {
        config.pit_loss_s
    }
}

fn relax(
    next: &mut [f64],
    parent: &mut [u32],
    action: &mut [u8],
    target: usize,
    cost: f64,
    from: u32,
    act: u8,
) {
    if cost < next[target] {
        next[target] = cost;
        parent[target] = from;
        action[target] = act;
    }
}

fn decode_state(
    value: usize,
    storage_age: usize,
    stops_width: usize,
) -> (usize, usize, usize, usize) {
    let mask = value % N_MASKS;
    let rest = value / N_MASKS;
    let stops = rest % stops_width;
    let rest = rest / stops_width;
    let age = rest % (storage_age + 1);
    let compound = rest / (storage_age + 1);
    (compound, age, stops, mask)
}

fn reconstruct(
    mut current: u32,
    total_time: f64,
    parents: &[Vec<u32>],
    actions: &[Vec<u8>],
    laps: usize,
    storage_age: usize,
    stops_width: usize,
) -> StintPlan {
    let mut compound_per_lap = vec![0usize; laps + 1];
    let mut pit_laps = Vec::new();

    for lap in (1..=laps).rev() {
        let parent = parents[lap + 1][current as usize];
        if parent == u32::MAX {
            break;
        }
        let (compound, _, _, _) = decode_state(parent as usize, storage_age, stops_width);
        compound_per_lap[lap] = compound;
        let action = actions[lap + 1][current as usize];
        if action >= 1 {
            pit_laps.push(lap as i32);
        }
        current = parent;
    }

    pit_laps.sort_unstable();

    let mut compounds = Vec::new();
    let mut stint_lengths = Vec::new();
    let mut active = compound_per_lap.get(1).copied().unwrap_or(0);
    let mut length = 0i32;
    for &compound in compound_per_lap.iter().take(laps + 1).skip(1) {
        if compound != active {
            compounds.push(Compound::from_index(active));
            stint_lengths.push(length);
            active = compound;
            length = 1;
        } else {
            length += 1;
        }
    }
    if length > 0 {
        compounds.push(Compound::from_index(active));
        stint_lengths.push(length);
    }

    StintPlan {
        stops: pit_laps.len() as i32,
        compounds,
        pit_laps,
        stint_lengths,
        total_time_s: total_time,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn model(base: f64, linear: f64) -> SolverModel {
        SolverModel {
            base,
            linear,
            quadratic: None,
        }
    }

    fn base_config() -> SolverConfig {
        SolverConfig {
            total_laps: 40,
            models: [model(90.0, 0.120), model(90.2, 0.060), model(90.6, 0.030)],
            max_stint: [25, 30, 35],
            pit_loss_s: 22.0,
            max_stops: 3,
            min_stops: 1,
            require_two_compounds: true,
            sc_pit_laps: vec![false; 41],
            include_sc_windows: false,
        }
    }

    fn plan_time(plan: &StintPlan, config: &SolverConfig) -> f64 {
        let mut total = 0.0;
        let mut lap = 1usize;
        for (index, compound) in plan.compounds.iter().enumerate() {
            let length = plan.stint_lengths[index] as usize;
            for offset in 0..length {
                total += config.models[compound.index().unwrap()].predict(offset as i32);
                let current_lap = lap + offset;
                if current_lap < config.total_laps as usize
                    && plan.pit_laps.contains(&(current_lap as i32))
                {
                    total += pit_loss(config, current_lap);
                }
            }
            lap += length;
        }
        total
    }

    #[test]
    fn dry_race_enforces_two_compounds() {
        let config = base_config();
        let output = solve(&config);
        let best = output.best.expect("a valid strategy");
        assert!(best.stops >= 1, "dry race must stop at least once");
        let mut unique: Vec<Compound> = best.compounds.clone();
        unique.sort_by_key(|compound| compound.as_str());
        unique.dedup();
        assert!(unique.len() >= 2, "must use at least two compounds");
        assert!((plan_time(&best, &config) - best.total_time_s).abs() < 1e-6);
    }

    #[test]
    fn relaxed_constraint_allows_zero_stop() {
        let mut config = base_config();
        config.min_stops = 0;
        config.require_two_compounds = false;
        // Let the hard compound cover the full race; otherwise the stint cap
        // legally forces a stop.
        config.max_stint = [30, 35, 40];
        let output = solve(&config);
        let best = output.best.expect("a valid strategy");
        assert_eq!(best.stops, 0);
        assert_eq!(best.compounds.len(), 1);
    }

    #[test]
    fn sc_discount_never_increases_best_time() {
        let mut config = base_config();
        config.sc_pit_laps = vec![true; 41];
        config.include_sc_windows = false;
        let without = solve(&config).best.expect("no SC plan");

        config.include_sc_windows = true;
        let with = solve(&config).best.expect("SC plan");

        assert!(with.total_time_s <= without.total_time_s + 1e-9);
    }

    #[test]
    fn per_stop_counts_are_returned() {
        let config = base_config();
        let output = solve(&config);
        assert!(!output.by_stops.is_empty());
        for plan in &output.by_stops {
            assert!(plan.stops >= 1 && plan.stops <= 3);
        }
    }

    #[test]
    fn solver_is_fast_enough() {
        let config = base_config();
        let start = std::time::Instant::now();
        for _ in 0..20 {
            let _ = solve(&config);
        }
        let elapsed = start.elapsed();
        // Generous debug-build bound; release is far below 10 ms per solve.
        assert!(elapsed.as_millis() < 500, "20 solves took {elapsed:?}");
    }
}
