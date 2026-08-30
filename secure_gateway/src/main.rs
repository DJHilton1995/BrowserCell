use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use hickory_resolver::config::{
    NameServerConfigGroup, ResolverConfig, ResolverOpts,
};
use hickory_resolver::TokioAsyncResolver;
use rustls::version::TLS13;
use rustls::ServerConfig;
use rustls_pki_types::{CertificateDer, PrivateKeyDer};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::File;
use std::io::BufReader;
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::sync::RwLock;

// Threat Intelligence and Filter State
#[derive(Clone)]
struct AppState {
    resolver: TokioAsyncResolver,
    blocklist: Arc<RwLock<HashSet<String>>>,
}

#[derive(Deserialize)]
struct ResolveRequest {
    domain: String,
}

#[derive(Serialize)]
struct ResolveResponse {
    domain: String,
    status: String,
    resolved_ips: Vec<String>,
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();

    // 1. Configure Custom DoT / DoH Resolver (Quad9 Malware Blocking + Cloudflare DoH Fallback)
    let mut config = ResolverConfig::new();
    
    // DNS-over-TLS (DoT via Quad9 on port 853)
    let dot_servers = NameServerConfigGroup::from_ips_tls(
        &["9.9.9.9".parse().unwrap(), "149.112.112.112".parse().unwrap()],
        853,
        "dns.quad9.net".to_string(),
        true,
    );
    for ns in dot_servers {
        config.add_name_server(ns);
    }

    // DNS-over-HTTPS (DoH via Cloudflare Security on port 443)
    let doh_servers = NameServerConfigGroup::from_ips_https(
        &["1.1.1.2".parse().unwrap(), "1.0.0.2".parse().unwrap()],
        443,
        "security.cloudflare-dns.com".to_string(),
        true,
    );
    for ns in doh_servers {
        config.add_name_server(ns);
    }

    let mut opts = ResolverOpts::default();
    opts.validate = true; // DNSSEC validation enabled

    let resolver = TokioAsyncResolver::tokio(config, opts);

    // 2. Initialize Threat Intelligence Cross-Referencing Engine
    let blocklist = Arc::new(RwLock::new(HashSet::new()));

    // Seed blocklist with known malicious samples and start dynamic sync task
    {
        let mut bl = blocklist.write().await;
        bl.insert("malware-traffic-sample.com".to_string());
        bl.insert("phishing-login-verify.net".to_string());
    }

    let state = AppState {
        resolver,
        blocklist: blocklist.clone(),
    };

    // Background job: Periodically fetch external public threat feeds
    tokio::spawn(async move {
        update_threat_database(blocklist).await;
    });

    // 3. Configure Strict TLS 1.3 Server
    let certs = load_certs("certs/cert.pem");
    let key = load_key("certs/key.pem");

    let mut server_config = ServerConfig::builder_with_protocol_versions(&[&TLS13])
        .with_no_client_auth()
        .with_single_cert(certs, key)
        .expect("Failed to initialize TLS 1.3 configuration");

    server_config.alpn_protocols = vec![b"h2".to_vec(), b"http/1.1".to_vec()];

    let tls_config = RustlsConfig::from_config(Arc::new(server_config));

    // 4. Build Router (No Port 80, No Port 3000, Pure 443)
    let app = Router::new()
        .route("/resolve", get(resolve_and_verify_domain))
        .with_state(state);

    let bind_addr = SocketAddr::from(([0, 0, 0, 0], 443));
    println!("Enforcing TLS 1.3 Server listening strictly on {}", bind_addr);

    axum_server::bind_rustls(bind_addr, tls_config)
        .serve(app.into_make_service())
        .await
        .unwrap();
}

// Request Handler: Intercepts browser requests, cross-references threats, and performs encrypted resolution
async fn resolve_and_verify_domain(
    State(state): State<AppState>,
    Query(query): Query<ResolveRequest>,
) -> impl IntoResponse {
    let domain = query.domain.trim().to_lowercase();

    // Cross-reference against loaded threat feeds
    let is_blocked = {
        let bl = state.blocklist.read().await;
        bl.contains(&domain)
    };

    if is_blocked {
        return (
            StatusCode::FORBIDDEN,
            Json(ResolveResponse {
                domain,
                status: "BLOCKED: Phishing/Malware Threat Detected".to_string(),
                resolved_ips: vec![],
            }),
        );
    }

    // Execute DoT / DoH query via DNSSEC-validated upstream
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
                status: format!("DNSSEC/DoT Lookup Failed: {}", e),
                resolved_ips: vec![],
            }),
        ),
    }
}

// Background sync for public threat feeds (e.g., URLhaus / PhishTank / Custom feed)
async fn update_threat_database(blocklist: Arc<RwLock<HashSet<String>>>) {
    let client = reqwest::Client::builder()
        .use_rustls_tls()
        .min_tls_version(reqwest::tls::Version::TLS_1_3)
        .build()
        .unwrap();

    loop {
        // Fetch raw domains from public anti-malware feed (URLhaus plaintext list)
        let feed_url = "https://urlhaus.abuse.ch/downloads/hostfile/";
        if let Ok(response) = client.get(feed_url).send().await {
            if let Ok(text) = response.text().await {
                let mut new_threats = HashSet::new();
                for line in text.lines() {
                    let trimmed = line.trim();
                    if !trimmed.starts_with('#') && !trimmed.is_empty() {
                        let parts: Vec<&str> = trimmed.split_whitespace().collect();
                        if parts.len() >= 2 {
                            new_threats.insert(parts[1].to_lowercase());
                        }
                    }
                }

                let count = new_threats.len();
                let mut bl = blocklist.write().await;
                bl.extend(new_threats);
                println!("Updated threat database: {} active malicious domains loaded.", count);
            }
        }
        // Poll every 6 hours
        tokio::time::sleep(tokio::time::Duration::from_secs(21600)).await;
    }
}

// Helper: Read X.509 Certificates
fn load_certs(path: &str) -> Vec<CertificateDer<'static>> {
    let file = File::open(path).expect("Cannot open certificate file");
    let mut reader = BufReader::new(file);
    rustls_pemfile::certs(&mut reader)
        .map(|cert| cert.expect("Invalid certificate"))
        .collect()
}

// Helper: Read Private Key
fn load_key(path: &str) -> PrivateKeyDer<'static> {
    let file = File::open(path).expect("Cannot open private key file");
    let mut reader = BufReader::new(file);
    rustls_pemfile::private_key(&mut reader)
        .expect("Failed to read private key")
        .expect("No valid private key found in file")
}
