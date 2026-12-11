//! F1-Dashboard v3 backend.
//!
//! Pure-Rust ingestion + analytics layer over the OpenF1 REST API. See
//! `README.md` for the architecture and endpoint contract.

pub mod app;
pub mod cache;
pub mod config;
pub mod domain;
pub mod dto;
pub mod error;
pub mod openf1;
pub mod routes;
pub mod state;
pub mod util;
