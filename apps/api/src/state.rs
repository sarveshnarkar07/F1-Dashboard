use std::sync::Arc;

use moka::sync::Cache as MokaCache;

use crate::config::AppConfig;
use crate::dto::StrategyOptimization;
use crate::openf1::client::OpenF1Client;

/// Shared application state handed to every Axum handler.
pub struct AppState {
    pub cfg: Arc<AppConfig>,
    pub client: Arc<OpenF1Client>,
    /// Computed strategy results keyed by session + What-If parameters.
    pub strategy_cache: MokaCache<String, Arc<StrategyOptimization>>,
}

impl AppState {
    pub fn new(cfg: Arc<AppConfig>, client: Arc<OpenF1Client>) -> Self {
        Self {
            cfg,
            client,
            strategy_cache: MokaCache::builder().max_capacity(64).build(),
        }
    }
}
