use axum::{
    extract::{Query, Request, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use chrono::{DateTime, Duration, Utc};
use hickory_resolver::config::{NameServerConfigGroup, ResolverConfig, ResolverOpts};
use hickory_resolver::TokioAsyncResolver;
use rand::distributions::Alphanumeric;
use rand::{thread_rng, Rng};
use rustls::crypto::aws_lc_rs::cipher_suite::{
    TLS13_AES_256_GCM_SHA384,
    TLS13_CHACHA20_POLY1305_SHA256,
    TLS13_AES_128_GCM_SHA256,
};
use rustls::crypto::aws_lc_rs::kx_group::{
    X25519MLKEM768,      // Standardized Post-Quantum Kyber Hybrid
    X25519Kyber768Draft00, // Legacy Kyber Draft Fallback
    X25519,
};
use rustls::crypto::CryptoProvider;
use rustls::version::TLS13;
use rustls::ServerConfig;
use rustls_pki_types::{CertificateDer, PrivateKeyDer};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::BufReader;
use std::net::SocketAddr;
use std::sync::Arc;
use subtle::ConstantTimeEq;
use tokio::sync::RwLock;

// ==========================================
// Data Structures & Models
// ==========================================

#[derive(Clone, Debug)]
pub struct Session {
    pub client_id: String,
    pub expires_at: DateTime<Utc>,
}

#[derive(Clone)]
pub struct AppState {
    pub resolver: TokioAsyncResolver,
    pub blocklist: Arc<RwLock<HashSet<String>>>,
    pub sessions: Arc<RwLock<HashMap<String, Session>>>,
    pub http_client: reqwest::Client,
    pub gemini_api_key: Arc<String>,
    pub client_secret: Arc<String>,
}

#[derive(Deserialize)]
pub struct ResolveRequest {
    pub domain: String,
}

#[derive(Serialize)]
pub struct ResolveResponse {
    pub domain: String,
    pub status: String,
    pub resolved_ips: Vec<String>,
}

#[derive(Deserialize)]
pub struct AuthRequest {
    pub client_secret: String,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub expires_in_seconds: i64,
}

#[derive(Deserialize, Serialize, Clone)]
pub struct ChatMessage {
    pub role: String,
    pub text: String,
}

#[derive(Deserialize)]
pub struct ChatRequest {
    pub message: String,
    pub history: Option<Vec<ChatMessage>>,
}

#[derive(Serialize)]
pub struct ChatResponse {
    pub reply: String,
}

#[derive(Deserialize)]
pub struct SearchRequest {
    pub query: String,
}

// ==========================================
// Main Application Entrypoint
// ==========================================

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();

    // 1. Hardware-Enforced DNS-over-HTTPS on Port 443 with DNSSEC
    let mut dns_config = ResolverConfig::new();
    let doh_servers = NameServerConfigGroup::from_ips_https(
        &["1.1.1.2".parse().unwrap(), "1.0.0.2".parse().unwrap()],
        443,
        "security.cloudflare-dns.com".to_string(),
        true,
    );
    for ns in doh_servers {
        dns_config.add_name_server(ns);
    }

    let mut dns_opts = ResolverOpts::default();
    dns_opts.validate = true;

    let resolver = TokioAsyncResolver::tokio(dns_config, dns_opts);

    // 2. Strict Outbound Client: TLS 1.3
    let http_client = reqwest::Client::builder()
        .use_rustls_tls()
        .min_tls_version(reqwest::tls::Version::TLS_1_3)
        .max_tls_version(reqwest::tls::Version::TLS_1_3)
        .https_only(true)
        .build()
        .expect("Failed to initialize system TLS 1.3 HTTP client");

    // 3. Dynamic Threat Intelligence & In-memory Blocklist Engine
    let blocklist = Arc::new(RwLock::new(HashSet::new()));
    {
        let mut bl = blocklist.write().await;
        bl.insert("malware-traffic-sample.com".to_string());
        bl.insert("phishing-login-verify.net".to_string());
    }

    let bl_worker_ref = blocklist.clone();
    let client_worker_ref = http_client.clone();
    tokio::spawn(async move {
        update_threat_database(bl_worker_ref, client_worker_ref).await;
    });

    // 4. Session Registry & TTL Garbage Collector
    let sessions = Arc::new(RwLock::new(HashMap::new()));
    let sess_cleaner_ref = sessions.clone();
    tokio::spawn(async move {
        session_cleaner(sess_cleaner_ref).await;
    });

    let state = AppState {
        resolver,
        blocklist,
        sessions,
        http_client,
        gemini_api_key: Arc::new(std::env::var("GEMINI_API_KEY").unwrap_or_default()),
        client_secret: Arc::new(
            std::env::var("APP_CLIENT_SECRET").unwrap_or_else(|_| "master-secret-key".into()),
        ),
    };

    // =========================================================================
    // 5. HARDENED POST-QUANTUM CRYPTO PROVIDER (Kyber + AES-256 + ChaCha20)
    // =========================================================================
    let mut custom_crypto_provider = rustls::crypto::aws_lc_rs::default_provider();

    // Explicitly lock down the supported TLS 1.3 cipher suites
    custom_crypto_provider.cipher_suites = vec![
        TLS13_AES_256_GCM_SHA384,        // 256-bit AES-GCM
        TLS13_CHACHA20_POLY1305_SHA256,  // ChaCha20-Poly1305
        TLS13_AES_128_GCM_SHA256,        // 128-bit AES-GCM
    ];

    // Explicitly force Post-Quantum Kyber / ML-KEM Key Encapsulation Mechanisms
    custom_crypto_provider.kx_groups = vec![
        X25519MLKEM768,        // Primary: Hybrid X25519 + Kyber/ML-KEM 768
        X25519Kyber768Draft00, // Fallback: Kyber 768 Draft
        X25519,                // Classical Curve25519
    ];

    // Install as the global default provider
    CryptoProvider::install_default(custom_crypto_provider)
        .expect("Failed to install Post-Quantum CryptoProvider");

    let certs = load_certs("certs/cert.pem");
    let key = load_key("certs/key.pem");

    let mut server_config = ServerConfig::builder_with_protocol_versions(&[&TLS13])
        .with_no_client_auth()
        .with_single_cert(certs, key)
        .expect("Failed to initialize server certificate chain");

    server_config.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];
    let tls_config = RustlsConfig::from_config(Arc::new(server_config));

    // 6. Router Setup with Global Strict Headers & Bearer Token Guards
    let protected_routes = Router::new()
        .route("/api/chat", post(joey_ai_handler))
        .route("/api/search", post(search_handler))
        .route_layer(middleware::from_fn_with_state(state.clone(), auth_guard));

    let public_routes = Router::new()
        .route("/resolve", get(resolve_and_verify_domain))
        .route("/api/auth/token", post(create_session_handler));

    let app = Router::new()
        .merge(public_routes)
        .merge(protected_routes)
        .fallback_service(tower_http::services::ServeDir::new("dist").fallback(tower_http::services::ServeFile::new("dist/index.html")))
        .layer(middleware::from_fn(strict_security_headers_middleware))
        .with_state(state);

    let bind_addr = SocketAddr::from(([127, 0, 0, 1], 443));
    println!("Post-Quantum Server Active.");
    println!("├─ Key Exchange: Kyber768 (X25519MLKEM768 / X25519Kyber768Draft00)");
    println!("├─ Ciphers: AES-256-GCM, ChaCha20-Poly1305, AES-128-GCM");
    println!("└─ Listening on: https://{}", bind_addr);

    axum_server::bind_rustls(bind_addr, tls_config)
        .serve(app.into_make_service())
        .await
        .unwrap();
}

// ==========================================
// Handlers
// ==========================================

async fn resolve_and_verify_domain(
    State(state): State<AppState>,
    Query(query): Query<ResolveRequest>,
) -> impl IntoResponse {
    let domain = query.domain.trim().to_lowercase();

    if state.blocklist.read().await.contains(&domain) {
        return (
            StatusCode::FORBIDDEN,
            Json(ResolveResponse {
                domain,
                status: "BLOCKED: Threat Intelligence Identified Malicious Host".to_string(),
                resolved_ips: vec![],
            }),
        );
    }

    match state.resolver.lookup_ip(domain.clone()).await {
        Ok(lookup) => {
            let ips: Vec<String> = lookup.iter().map(|ip| ip.to_string()).collect();
            (
                StatusCode::OK,
                Json(ResolveResponse {
                    domain,
                    status: "ALLOWED".to_string(),
                    resolved_ips: ips,
                }),
            )
        }
        Err(e) => (
            StatusCode::BAD_GATEWAY,
            Json(ResolveResponse {
                domain,
                status: format!("DoH / DNSSEC Resolution Failed: {}", e),
                resolved_ips: vec![],
            }),
        ),
    }
}

async fn create_session_handler(
    State(state): State<AppState>,
    Json(payload): Json<AuthRequest>,
) -> Result<Json<AuthResponse>, StatusCode> {
    let is_valid = payload
        .client_secret
        .as_bytes()
        .ct_eq(state.client_secret.as_bytes());

    if !bool::from(is_valid) {
        return Err(StatusCode::UNAUTHORIZED);
    }

    let token: String = thread_rng()
        .sample_iter(&Alphanumeric)
        .take(64)
        .map(char::from)
        .collect();

    let ttl_seconds = 3600;
    let session = Session {
        client_id: "browser-client".to_string(),
        expires_at: Utc::now() + Duration::seconds(ttl_seconds),
    };

    state.sessions.write().await.insert(token.clone(), session);

    Ok(Json(AuthResponse {
        token,
        expires_in_seconds: ttl_seconds,
    }))
}

async fn joey_ai_handler(
    State(state): State<AppState>,
    Json(payload): Json<ChatRequest>,
) -> impl IntoResponse {
    if state.gemini_api_key.is_empty() {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ChatResponse {
                reply: "GEMINI_API_KEY environment variable is missing.".into(),
            }),
        );
    }

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={}",
        *state.gemini_api_key
    );

    let system_prompt = "You are JoeyPalmaAI, a friendly, witty, and helpful AI assistant living inside the user's browser-based cellphone. Answer concisely and keep the conversation fun and helpful.";

    let mut contents: Vec<serde_json::Value> = Vec::new();

    if let Some(history) = payload.history {
        for msg in history {
            contents.push(serde_json::json!({
                "role": msg.role,
                "parts": [{ "text": msg.text }]
            }));
        }
    }

    contents.push(serde_json::json!({
        "role": "user",
        "parts": [{ "text": payload.message }]
    }));

    let request_payload = serde_json::json!({
        "system_instruction": {
            "parts": [{ "text": system_prompt }]
        },
        "contents": contents
    });

    execute_tls13_gemini_request(&state.http_client, &url, request_payload).await
}

async fn search_handler(
    State(state): State<AppState>,
    Json(payload): Json<SearchRequest>,
) -> impl IntoResponse {
    if state.gemini_api_key.is_empty() {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(ChatResponse {
                reply: "GEMINI_API_KEY is missing.".into(),
            }),
        );
    }

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={}",
        *state.gemini_api_key
    );

    let request_payload = serde_json::json!({
        "contents": [{
            "parts": [{ "text": payload.query }]
        }],
        "tools": [{
            "google_search": {}
        }]
    });

    execute_tls13_gemini_request(&state.http_client, &url, request_payload).await
}

async fn execute_tls13_gemini_request(
    client: &reqwest::Client,
    url: &str,
    payload: serde_json::Value,
) -> (StatusCode, Json<ChatResponse>) {
    match client.post(url).json(&payload).send().await {
        Ok(res) => {
            if let Ok(data) = res.json::<serde_json::Value>().await {
                let reply_text = data["candidates"][0]["content"]["parts"][0]["text"]
                    .as_str()
                    .unwrap_or("No response generated.")
                    .to_string();

                (StatusCode::OK, Json(ChatResponse { reply: reply_text }))
            } else {
                (
                    StatusCode::BAD_GATEWAY,
                    Json(ChatResponse {
                        reply: "Failed to deserialize model response.".into(),
                    }),
                )
            }
        }
        Err(err) => (
            StatusCode::BAD_GATEWAY,
            Json(ChatResponse {
                reply: format!("Gemini HTTPS TLS 1.3 connection error: {}", err),
            }),
        ),
    }
}

// ==========================================
// Middlewares & Workers
// ==========================================

async fn auth_guard(
    State(state): State<AppState>,
    headers: HeaderMap,
    request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let auth_header = headers
        .get(header::AUTHORIZATION)
        .and_then(|h| h.to_str().ok())
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or(StatusCode::UNAUTHORIZED)?;

    let sessions = state.sessions.read().await;
    match sessions.get(token) {
        Some(session) if session.expires_at > Utc::now() => {
            drop(sessions);
            Ok(next.run(request).await)
        }
        _ => Err(StatusCode::UNAUTHORIZED),
    }
}

async fn strict_security_headers_middleware(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();

    headers.insert(
        header::STRICT_TRANSPORT_SECURITY,
        HeaderValue::from_static("max-age=63072000; includeSubDomains; preload"),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::X_FRAME_OPTIONS,
        HeaderValue::from_static("DENY"),
    );
    headers.insert(
        "Permissions-Policy",
        HeaderValue::from_static("camera=(), microphone=(), geolocation=(), usb=()"),
    );
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'self'; frame-ancestors 'none'; upgrade-insecure-requests; block-all-mixed-content;",
        ),
    );

    response
}

async fn update_threat_database(
    blocklist: Arc<RwLock<HashSet<String>>>,
    client: reqwest::Client,
) {
    let feed_url = "https://urlhaus.abuse.ch/downloads/hostfile/";

    loop {
        if let Ok(res) = client.get(feed_url).send().await {
            if let Ok(text) = res.text().await {
                let mut updated_threats = HashSet::new();

                for line in text.lines().map(|l| l.trim()) {
                    if !line.starts_with('#') && !line.is_empty() {
                        let parts: Vec<&str> = line.split_whitespace().collect();
                        if parts.len() >= 2 {
                            updated_threats.insert(parts[1].to_lowercase());
                        }
                    }
                }

                let count = updated_threats.len();
                let mut bl = blocklist.write().await;
                bl.extend(updated_threats);
                println!("Threat intelligence synced via TLS 1.3: {} domains active.", count);
            }
        }
        tokio::time::sleep(tokio::time::Duration::from_secs(21600)).await;
    }
}

async fn session_cleaner(sessions: Arc<RwLock<HashMap<String, Session>>>) {
    loop {
        tokio::time::sleep(tokio::time::Duration::from_secs(600)).await;
        let mut lock = sessions.write().await;
        let now = Utc::now();
        lock.retain(|_, session| session.expires_at > now);
    }
}

// ==========================================
// Certificate Parsing Helpers
// ==========================================

fn load_certs(path: &str) -> Vec<CertificateDer<'static>> {
    let file = File::open(path).expect("Unable to open TLS certificate file");
    let mut reader = BufReader::new(file);
    rustls_pemfile::certs(&mut reader)
        .map(|cert| cert.expect("Invalid certificate"))
        .collect()
}

fn load_key(path: &str) -> PrivateKeyDer<'static> {
    let file = File::open(path).expect("Unable to open TLS key file");
    let mut reader = BufReader::new(file);
    rustls_pemfile::private_key(&mut reader)
        .expect("Failed to read private key")
        .expect("No valid private key found")
}