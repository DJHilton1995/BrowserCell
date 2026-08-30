// src/main.rs
mod kem_adapter;

use axum::{
    extract::State,
    routing::post,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::{net::SocketAddr, sync::Arc};
use tracing_subscriber;
use axum_server::tls_rustls::RustlsConfig;
use rustls::{Certificate, PrivateKey, ServerConfig, cipher_suite::TLS13_CHACHA20_POLY1305_SHA256};
use std::fs::File;
use std::io::BufReader;
use base64::{engine::general_purpose, Engine as _};
use kem_adapter::{Kem, KemError};

#[derive(Clone)]
struct AppState {
    kem: Arc<dyn Kem + Send + Sync>,
}

#[derive(Deserialize)]
struct EncapsulateRequest {
    // client_public is base64-encoded Kyber public key (optional if server uses its own)
    client_public: Option<String>,
}

#[derive(Serialize)]
struct EncapsulateResponse {
    ciphertext: String, // base64
    // NOTE: Do not send shared_key in production. Shown here only for debugging.
    shared_key_b64: Option<String>,
}

#[derive(Deserialize)]
struct DecapsulateRequest {
    ciphertext: String, // base64
}

#[derive(Serialize)]
struct DecapsulateResponse {
    shared_key_b64: String, // base64
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt::init();

    // Load TLS cert/key (PEM)
    let certs = load_certs("cert.pem")?;
    let key = load_private_key("key.pem")?;

    // Build rustls ServerConfig and prefer ChaCha20-Poly1305
    let mut cfg = ServerConfig::builder()
        .with_safe_defaults()
        .with_no_client_auth()
        .with_single_cert(certs, key)?;
    cfg.cipher_suites = vec![&TLS13_CHACHA20_POLY1305_SHA256];

    let rustls_config = RustlsConfig::from_config(Arc::new(cfg));

    // Create KEM implementation (adapter)
    let kem_impl = kem_adapter::pqcrypto_adapter()?; // returns Arc<dyn Kem>
    let state = AppState { kem: kem_impl };

    let app = Router::new()
        .route("/kem/encapsulate", post(encapsulate_handler))
        .route("/kem/decapsulate", post(decapsulate_handler))
        .with_state(state);

    let addr: SocketAddr = "0.0.0.0:8443".parse()?;
    tracing::info!("listening on https://{}", addr);

    axum_server::bind_rustls(addr, rustls_config)
        .serve(app.into_make_service())
        .await?;

    Ok(())
}

async fn encapsulate_handler(
    State(state): State<AppState>,
    Json(req): Json<EncapsulateRequest>,
) -> Result<Json<EncapsulateResponse>, (axum::http::StatusCode, String)> {
    // If client provided a public key, server encapsulates to it.
    // Otherwise server can act as the encapsulator and return ciphertext for its own public key.
    match req.client_public {
        Some(pk_b64) => {
            let pk = general_purpose::STANDARD.decode(pk_b64).map_err(|e| (axum::http::StatusCode::BAD_REQUEST, format!("invalid base64: {}", e)))?;
            let (ct, ss) = state.kem.encapsulate_to(&pk).map_err(|e| (axum::http::StatusCode::INTERNAL_SERVER_ERROR, format!("kem error: {:?}", e)))?;
            Ok(Json(EncapsulateResponse {
                ciphertext: general_purpose::STANDARD.encode(ct),
                shared_key_b64: Some(general_purpose::STANDARD.encode(ss)), // remove in prod
            }))
        }
        None => {
            // Server generates a keypair and encapsulates to its own public key, returning ciphertext and (debug) shared key.
            let (ct, ss) = state.kem.server_encapsulate().map_err(|e| (axum::http::StatusCode::INTERNAL_SERVER_ERROR, format!("kem error: {:?}", e)))?;
            Ok(Json(EncapsulateResponse {
                ciphertext: general_purpose::STANDARD.encode(ct),
                shared_key_b64: Some(general_purpose::STANDARD.encode(ss)), // remove in prod
            }))
        }
    }
}

async fn decapsulate_handler(
    State(state): State<AppState>,
    Json(req): Json<DecapsulateRequest>,
) -> Result<Json<DecapsulateResponse>, (axum::http::StatusCode, String)> {
    let ct = general_purpose::STANDARD.decode(req.ciphertext).map_err(|e| (axum::http::StatusCode::BAD_REQUEST, format!("invalid base64: {}", e)))?;
    let ss = state.kem.decapsulate(&ct).map_err(|e| (axum::http::StatusCode::INTERNAL_SERVER_ERROR, format!("kem error: {:?}", e)))?;
    Ok(Json(DecapsulateResponse {
        shared_key_b64: general_purpose::STANDARD.encode(ss),
    }))
}

fn load_certs(path: &str) -> anyhow::Result<Vec<Certificate>> {
    let f = File::open(path)?;
    let mut reader = BufReader::new(f);
    let certs = rustls_pemfile::certs(&mut reader)?
        .into_iter()
        .map(Certificate)
        .collect();
    Ok(certs)
}

fn load_private_key(path: &str) -> anyhow::Result<PrivateKey> {
    let f = File::open(path)?;
    let mut reader = BufReader::new(f);
    let keys = rustls_pemfile::pkcs8_private_keys(&mut reader)?;
    if keys.is_empty() {
        anyhow::bail!("no private keys found");
    }
    Ok(PrivateKey(keys[0].clone()))
}
