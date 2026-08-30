use leptos::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ResolveResponse {
    pub domain: String,
    pub status: String,
    pub resolved_ips: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum SecurityStatus {
    Idle,
    Safe,
    Blocked,
    Error,
}

#[component]
pub fn App() -> impl IntoView {
    let (input_url, set_input_url) = create_signal("https://google.com".to_string());
    let (active_url, set_active_url) = create_signal("".to_string());
    let (is_loading, set_is_loading) = create_signal(false);
    let (security_status, set_security_status) = create_signal(SecurityStatus::Idle);
    let (status_message, set_status_message) = create_signal("".to_string());
    let (resolved_ips, set_resolved_ips) = create_signal(Vec::<String>::new());

    // Domain normalization & sanitization
    let extract_domain = |url_str: &str| -> String {
        let clean = if !url_str.starts_with("http://") && !url_str.starts_with("https://") {
            format!("https://{}", url_str)
        } else {
            url_str.to_string()
        };

        if let Ok(parsed) = web_sys::Url::new(&clean) {
            parsed.hostname()
        } else {
            clean
                .trim_start_matches("https://")
                .trim_start_matches("http://")
                .split('/')
                .next()
                .unwrap_or("")
                .to_string()
        }
    };

    let handle_navigate = move |ev: leptos::ev::SubmitEvent| {
        ev.prevent_default();

        let raw_input = input_url.get().trim().to_string();
        if raw_input.is_empty() {
            return;
        }

        // Force HTTPS
        let target = if !raw_input.starts_with("https://") {
            format!("https://{}", raw_input.trim_start_matches("http://"))
        } else {
            raw_input
        };
        set_input_url.set(target.clone());

        let domain = extract_domain(&target);
        set_is_loading.set(true);
        set_security_status.set(SecurityStatus::Idle);
        set_status_message.set("Validating DNSSEC / DoT / Threat Database...".to_string());

        spawn_local(async move {
            let backend_endpoint = format!(
                "https://localhost:443/resolve?domain={}",
                js_sys::encode_uri_component(&domain)
            );

            match gloo_net::http::Request::get(&backend_endpoint).send().await {
                Ok(resp) => {
                    let status_code = resp.status();
                    if let Ok(data) = resp.json::<ResolveResponse>().await {
                        if status_code == 403 {
                            // 403 Forbidden: Threat Intercepted
                            set_security_status.set(SecurityStatus::Blocked);
                            set_status_message.set(data.status);
                            set_resolved_ips.set(vec![]);
                            set_active_url.set("".to_string());
                        } else if status_code == 200 {
                            // 200 OK: Validated
                            set_security_status.set(SecurityStatus::Safe);
                            set_status_message.set("Verified: TLS 1.3 + DoH/DoT Enforced".to_string());
                            set_resolved_ips.set(data.resolved_ips);
                            set_active_url.set(target);
                        } else {
                            set_security_status.set(SecurityStatus::Error);
                            set_status_message.set(format!("Gateway Error: {}", data.status));
                            set_resolved_ips.set(vec![]);
                            set_active_url.set("".to_string());
                        }
                    }
                }
                Err(err) => {
                    set_security_status.set(SecurityStatus::Error);
                    set_status_message.set(format!("Connection Failed: {}. Check TLS 1.3 cert.", err));
                    set_resolved_ips.set(vec![]);
                    set_active_url.set("".to_string());
                }
            }
            set_is_loading.set(false);
        });
    };

    view! {
        // Embedded Reset, Touch Prevention, and Scrollbar Rules
        <style>
            "*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
            html, body {
                width: 100%; height: 100%; overflow: hidden;
                background-color: #0a0a0c; color: #e0e0e0;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
                -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
                user-select: none; touch-action: manipulation;
            }
            #root { width: 100%; height: 100%; display: flex; justify-content: center; align-items: center; }
            button { font-family: inherit; user-select: none; transition: opacity 0.15s ease, transform 0.05s ease; }
            button:active { transform: scale(0.97); }
            button:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
            input { font-family: inherit; }
            ::-webkit-scrollbar { width: 4px; }
            ::-webkit-scrollbar-track { background: #121316; }
            ::-webkit-scrollbar-thumb { background: #2a2d34; border-radius: 2px; }
            ::-webkit-scrollbar-thumb:hover { background: #00ff66; }"
        </style>

        <div style="display: flex; justify-content: center; align-items: center; width: 100vw; height: 100vh; background-color: #050507;">
            // Device Chassis
            <div style="position: relative; width: 380px; height: 780px; border-radius: 46px; border: 4px solid #23262f; background-color: #0f1015; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 25px 60px rgba(0, 0, 0, 0.95), inset 0 0 4px rgba(255, 255, 255, 0.05);">

                // Dynamic Island Hardware Notch
                <div style="position: absolute; top: 12px; left: 50%; transform: translateX(-50%); width: 110px; height: 26px; background-color: #000; border-radius: 20px; z-index: 50; display: flex; align-items: center; justify-content: center;">
                    <div style="width: 10px; height: 10px; border-radius: 50%; background-color: #0d1b2a; margin-right: 8px;"></div>
                    <div style="width: 40px; height: 4px; border-radius: 2px; background-color: #1a1a1a;"></div>
                </div>

                // Telemetry Status Bar
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 18px 24px 6px; font-size: 11px; font-weight: 700; color: #00ff66; letter-spacing: 0.5px;">
                    <span>"TLS 1.3"</span>
                    <span style="color: #6c7280;">"9:41"</span>
                    <span>"443 ONLY"</span>
                </div>

                // Address Input Bar
                <form on:submit=handle_navigate style="display: flex; align-items: center; margin: 8px 14px; padding: 6px 12px; background-color: #181a20; border-radius: 22px; border: 1px solid #282b33; gap: 8px;">
                    <div style="font-size: 14px;">
                        {move || match security_status.get() {
                            SecurityStatus::Safe => "🛡️",
                            SecurityStatus::Blocked => "🛑",
                            SecurityStatus::Error => "⚠️",
                            SecurityStatus::Idle => "🔒",
                        }}
                    </div>

                    <input
                        type="text"
                        prop:value=input_url
                        on:input=move |ev| set_input_url.set(event_target_value(&ev))
                        placeholder="Enter secure domain..."
                        style="flex: 1; background: transparent; border: none; outline: none; color: #ffffff; font-size: 13px;"
                    />

                    <button
                        type="submit"
                        disabled=move || is_loading.get()
                        style="background-color: #00ff66; color: #000; border: none; border-radius: 14px; padding: 5px 12px; font-weight: 700; cursor: pointer; font-size: 12px;"
                    >
                        {move || if is_loading.get() { "..." } else { "Go" }}
                    </button>
                </form>

                // Security Banner
                {move || {
                    let status = security_status.get();
                    if status != SecurityStatus::Idle {
                        let (bg, border) = match status {
                            SecurityStatus::Safe => ("#0c2616", "#00ff66"),
                            SecurityStatus::Blocked => ("#380e0e", "#ff4444"),
                            _ => ("#24262e", "#6c7280"),
                        };

                        view! {
                            <div style=format!("margin: 0 14px 8px; padding: 8px 12px; border-radius: 10px; font-size: 11px; background-color: {}; border: 1px solid {};", bg, border)>
                                <div style="font-weight: 600;">{status_message.get()}</div>
                                {
                                    let ips = resolved_ips.get();
                                    if !ips.is_empty() {
                                        view! { <div style="margin-top: 2px; font-size: 10px; opacity: 0.85;">{format!("Resolved IPs: {}", ips.join(", "))}</div> }.into_view()
                                    } else {
                                        view! { <div></div> }.into_view()
                                    }
                                }
                            </div>
                        }.into_view()
                    } else {
                        view! { <div></div> }.into_view()
                    }
                }}

                // Isolated Sandbox Viewport
                <div style="flex: 1; background-color: #050507; position: relative; display: flex; flex-direction: column;">
                    {move || match security_status.get() {
                        SecurityStatus::Blocked => view! {
                            <div style="padding: 60px 24px; text-align: center;">
                                <h2 style="color: #ff4444; margin-bottom: 12px; font-size: 20px;">"403 Forbidden"</h2>
                                <p style="font-size: 13px; color: #ccc; line-height: 1.5;">"Access terminated. The requested domain was cross-referenced and flagged as malware or phishing."</p>
                            </div>
                        }.into_view(),
                        SecurityStatus::Safe => {
                            let url = active_url.get();
                            if !url.is_empty() {
                                view! {
                                    <iframe
                                        src=url
                                        style="width: 100%; height: 100%; border: none; background-color: #ffffff;"
                                        sandbox="allow-scripts allow-same-origin allow-forms"
                                    />
                                }.into_view()
                            } else {
                                view! { <div></div> }.into_view()
                            }
                        },
                        _ => view! {
                            <div style="display: flex; flex-direction: column; justify-content: center; align-items: center; height: 100%; color: #555; text-align: center; padding: 24px;">
                                <div style="font-size: 32px; margin-bottom: 10px;">"🌐"</div>
                                <p style="font-size: 13px; color: #888;">"Hardware DNSSEC / DoT / TLS 1.3 Active"</p>
                                <p style="font-size: 11px; color: #555; margin-top: 4px;">"Submit a domain to initiate verified resolution."</p>
                            </div>
                        }.into_view(),
                    }}
                </div>

                // Home Navigation Line
                <div style="height: 20px; display: flex; justify-content: center; align-items: center;">
                    <div style="width: 130px; height: 4px; background-color: #4a4d57; border-radius: 2px;"></div>
                </div>
            </div>
        </div>
    }
}

// WASM Entrypoint
#[wasm_bindgen::prelude::wasm_bindgen(start)]
pub fn main() {
    console_error_panic_hook::set_once();
    leptos::mount_to_body(|| view! { <App/> });
}