use crate::{
    config::{save_config, AppConfig},
    encoder::{detect_encoder, list_dshow_devices},
    session::SessionInfo,
    AppState,
};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

#[tauri::command]
pub fn get_session_info(state: State<'_, Arc<Mutex<AppState>>>) -> SessionInfo {
    state.lock().unwrap().session.to_info()
}

#[tauri::command]
pub fn get_config(state: State<'_, Arc<Mutex<AppState>>>) -> AppConfig {
    state.lock().unwrap().config.clone()
}

#[tauri::command]
pub fn set_config(
    config: AppConfig,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let mut lock = state.lock().unwrap();
    lock.config = config.clone();
    save_config(&config).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn start_recording(
    app: AppHandle,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    {
        let lock = state.lock().unwrap();
        use crate::session::SessionStatus;
        if lock.session.status != SessionStatus::Idle {
            return Err("already recording".into());
        }
    }
    let arc = state.inner().clone();
    crate::recording::start(app, arc).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn stop_recording(
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    state.lock().unwrap().session.stop();
    Ok(())
}

#[tauri::command]
pub fn pause_recording(state: State<'_, Arc<Mutex<AppState>>>) -> Result<(), String> {
    state.lock().unwrap().session.pause();
    Ok(())
}

#[tauri::command]
pub fn resume_recording(state: State<'_, Arc<Mutex<AppState>>>) -> Result<(), String> {
    state.lock().unwrap().session.resume();
    Ok(())
}

#[tauri::command]
pub fn list_monitors() -> Vec<MonitorInfo> {
    screenshots::Screen::all()
        .unwrap_or_default()
        .into_iter()
        .enumerate()
        .map(|(i, s)| MonitorInfo {
            index: i,
            name: if s.display_info.is_primary {
                format!("Monitor {} (Primary)", i + 1)
            } else {
                format!("Monitor {}", i + 1)
            },
            x: s.display_info.x,
            y: s.display_info.y,
            width: s.display_info.width,
            height: s.display_info.height,
            is_primary: s.display_info.is_primary,
        })
        .collect()
}

#[tauri::command]
pub async fn list_webcams() -> Vec<String> {
    list_dshow_devices().await
}

#[tauri::command]
pub async fn redetect_encoder(
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<String, String> {
    let encoder = detect_encoder().await;
    {
        let mut lock = state.lock().unwrap();
        lock.config.cached_encoder = Some(encoder.clone());
        let cfg = lock.config.clone();
        save_config(&cfg).ok();
    }
    Ok(encoder)
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    std::process::Command::new("explorer")
        .args(["/select,", &path])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn open_overlay(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("overlay") {
        w.show().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn close_overlay(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("overlay") {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn show_settings(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("settings") {
        w.show().map_err(|e| e.to_string())?;
        w.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}
