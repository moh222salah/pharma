#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

/// The window shows the live PHARMA application and nothing else: there is no second frontend.
const HOST: &str = "pharma-phi-three.vercel.app";

/// Only the application's own https address, plus the bundled page Tauri itself serves.
fn allowed(url: &Url) -> bool {
    match url.scheme() {
        "https" => url.host_str() == Some(HOST) || url.host_str() == Some("tauri.localhost"),
        "tauri" => true,
        "http" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let start: Url = format!("https://{HOST}/ar/pos").parse()?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(start))
                .title("PHARMA")
                .inner_size(1280.0, 800.0)
                .min_inner_size(380.0, 600.0)
                .on_navigation(allowed)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("could not start PHARMA");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url { s.parse().unwrap() }

    #[test]
    fn keeps_the_window_on_pharma() {
        assert!(allowed(&url("https://pharma-phi-three.vercel.app/en/pos")));
        assert!(!allowed(&url("http://pharma-phi-three.vercel.app/en/pos")));
        assert!(!allowed(&url("https://pharma-phi-three.vercel.app.evil.com/")));
        assert!(!allowed(&url("https://example.com/")));
        assert!(!allowed(&url("file:///etc/passwd")));
    }
}
