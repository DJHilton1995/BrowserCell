pub mod app;

#[cfg(target_arch = "wasm32")]
pub use app::*;
