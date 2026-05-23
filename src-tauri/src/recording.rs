use crate::{
    encoder::{detect_encoder, FfmpegProcess, WebcamFfmpeg},
    session::SessionStatus,
    AppState,
};
use anyhow::Result;
use chrono::Local;
use screenshots::Screen;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tokio::time::interval;

pub async fn start(app: AppHandle, state: Arc<Mutex<AppState>>) -> Result<()> {
    let (config, encoder) = {
        let mut lock = state.lock().unwrap();
        let encoder = lock
            .config
            .cached_encoder
            .clone()
            .unwrap_or_else(|| "libx264".to_string());
        lock.session.start();
        (lock.config.clone(), encoder)
    };

    // Emit running state
    {
        let lock = state.lock().unwrap();
        let _ = app.emit("session-changed", lock.session.to_info());
    }

    // Show overlay
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.show();
    }

    tauri::async_runtime::spawn(async move {
        let ts = Local::now().format("%Y%m%d_%H%M%S");
        let out_dir = config.output_dir.clone();
        let screen_path = out_dir.join(format!("screen_{}.mp4", ts));
        let webcam_path = out_dir.join(format!("webcam_{}.mp4", ts));

        // Get screen and capture first frame to determine actual physical dimensions
        let screens = Screen::all().unwrap_or_default();
        let idx = config.monitor_index.min(screens.len().saturating_sub(1));
        let screen_handle = screens.get(idx).cloned();

        let first_frame = screen_handle.as_ref().and_then(|s| s.capture().ok());
        let (scr_w, scr_h) = first_frame
            .as_ref()
            .map(|img| (img.width(), img.height()))
            .or_else(|| screens.get(idx).map(|s| (s.display_info.width, s.display_info.height)))
            .unwrap_or((1920, 1080));

        // Resolve encoder
        let actual_encoder = if encoder == "libx264" {
            detect_encoder().await
        } else {
            encoder.clone()
        };

        // Spawn screen ffmpeg (screenshots crate returns BGRA on Windows)
        let mut screen_proc = match FfmpegProcess::spawn_rawvideo(
            "bgra", scr_w, scr_h, &actual_encoder, &screen_path,
        ).await {
            Ok(p) => p,
            Err(e) => {
                log::error!("screen ffmpeg spawn failed: {e}");
                let mut lock = state.lock().unwrap();
                lock.session.finish(None, None);
                let _ = app.emit("session-changed", lock.session.to_info());
                return;
            }
        };

        // Write the first frame we already captured
        if let Some(img) = &first_frame {
            if let Err(e) = screen_proc.write_frame(&img.to_vec()).await {
                log::error!("write first frame error: {e}");
            }
        }

        // Spawn webcam ffmpeg if enabled
        let webcam_proc: Option<WebcamFfmpeg> = if config.webcam.enabled {
            if let Some(dev) = &config.webcam.device_name {
                WebcamFfmpeg::spawn_dshow(dev, config.sample_period_secs, &actual_encoder, &webcam_path)
                    .await
                    .ok()
            } else {
                None
            }
        } else {
            None
        };

        let period = Duration::from_secs(config.sample_period_secs);
        let mut ticker = interval(period);
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        ticker.tick().await; // skip first immediate tick

        loop {
            ticker.tick().await;

            let status = state.lock().unwrap().session.status.clone();
            match status {
                SessionStatus::Stopping | SessionStatus::Idle => break,
                SessionStatus::Paused => continue,
                SessionStatus::Running => {}
            }

            if let Some(s) = &screen_handle {
                match s.capture() {
                    Ok(img) => {
                        let bytes = img.to_vec();
                        if let Err(e) = screen_proc.write_frame(&bytes).await {
                            log::error!("write frame error: {e}");
                            break;
                        }
                    }
                    Err(e) => log::warn!("capture failed: {e}"),
                }
            }
        }

        // Finalize
        let final_screen = screen_proc.finish().await.ok()
            .map(|p| p.to_string_lossy().into_owned());
        let final_webcam = if let Some(p) = webcam_proc {
            p.stop().await.ok().map(|pb| pb.to_string_lossy().into_owned())
        } else {
            None
        };

        // Hide overlay, show settings
        if let Some(w) = app.get_webview_window("overlay") {
            let _ = w.hide();
        }
        if let Some(w) = app.get_webview_window("settings") {
            let _ = w.show();
            let _ = w.set_focus();
        }

        {
            let mut lock = state.lock().unwrap();
            lock.session.finish(final_screen, final_webcam);
        }

        let info = state.lock().unwrap().session.to_info();
        let _ = app.emit("session-changed", &info);
        let _ = app.emit("recording-finished", &info);
    });

    Ok(())
}
