mod commands;
mod config;
mod encoder;
mod recording;
mod session;

use config::load_config;
use session::SessionState;
use std::sync::{Arc, Mutex};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
use std::time::Duration;

pub struct AppState {
    pub config: config::AppConfig,
    pub session: SessionState,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            config: load_config(),
            session: SessionState::default(),
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            app.handle().plugin(tauri_plugin_shell::init())?;

            let state = Arc::new(Mutex::new(AppState::default()));
            app.manage(state.clone());

            // Probe encoder in background
            {
                let state_clone = state.clone();
                tauri::async_runtime::spawn(async move {
                    let enc = encoder::detect_encoder().await;
                    let mut lock = state_clone.lock().unwrap();
                    lock.config.cached_encoder = Some(enc);
                });
            }

            // Timer loop — emits session info every second
            {
                let state_clone = state.clone();
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let mut ticker = tokio::time::interval(Duration::from_secs(1));
                    loop {
                        ticker.tick().await;
                        let info = {
                            let lock = state_clone.lock().unwrap();
                            lock.session.to_info()
                        };
                        let _ = handle.emit("timer-tick", &info);
                    }
                });
            }

            // System tray
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let settings_item = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&settings_item, &quit_item])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => app.exit(0),
                    "settings" => {
                        if let Some(w) = app.get_webview_window("settings") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(w) = app.get_webview_window("settings") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_session_info,
            commands::get_config,
            commands::set_config,
            commands::start_recording,
            commands::stop_recording,
            commands::pause_recording,
            commands::resume_recording,
            commands::list_monitors,
            commands::list_webcams,
            commands::redetect_encoder,
            commands::reveal_in_explorer,
            commands::open_overlay,
            commands::close_overlay,
            commands::show_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
