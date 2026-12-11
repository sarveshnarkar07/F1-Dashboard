use std::sync::Arc;

use f1_api::app;
use f1_api::cache::Cache;
use f1_api::config::AppConfig;
use f1_api::openf1::client::OpenF1Client;
use f1_api::state::AppState;
use tokio::net::TcpListener;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("f1_api=info,tower_http=info")),
        )
        .init();

    let cfg = Arc::new(AppConfig::from_env());
    let cache = Arc::new(Cache::new(cfg.cache_enabled, &cfg.cache_dir)?);
    let client = Arc::new(OpenF1Client::new(cfg.clone(), cache)?);
    let state = Arc::new(AppState::new(cfg.clone(), client));
    let router = app::build_router(state);

    let addr = format!("{}:{}", cfg.host, cfg.port);
    let listener = TcpListener::bind(&addr).await?;
    tracing::info!("f1-api listening on http://{addr}");
    axum::serve(listener, router).await?;
    Ok(())
}
