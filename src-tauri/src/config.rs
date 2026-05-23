use anyhow::Result;
use dirs::data_dir;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebcamConfig {
    pub enabled: bool,
    pub device_name: Option<String>,
    pub width: u32,
    pub height: u32,
}

impl Default for WebcamConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            device_name: None,
            width: 1280,
            height: 720,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub sample_period_secs: u64,
    pub monitor_index: usize,
    pub output_dir: PathBuf,
    pub webcam: WebcamConfig,
    pub encoder: String,
    pub cached_encoder: Option<String>,
}

impl Default for AppConfig {
    fn default() -> Self {
        let output_dir = dirs::video_dir()
            .unwrap_or_else(|| dirs::home_dir().unwrap_or_default())
            .join("ScreenTimelapse");
        Self {
            sample_period_secs: 25,
            monitor_index: 0,
            output_dir,
            webcam: WebcamConfig::default(),
            encoder: "auto".to_string(),
            cached_encoder: None,
        }
    }
}

fn config_path() -> PathBuf {
    data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("ScreenTimelapse")
        .join("config.json")
}

pub fn load_config() -> AppConfig {
    let path = config_path();
    if path.exists() {
        if let Ok(data) = std::fs::read_to_string(&path) {
            if let Ok(cfg) = serde_json::from_str::<AppConfig>(&data) {
                return cfg;
            }
        }
    }
    AppConfig::default()
}

pub fn save_config(cfg: &AppConfig) -> Result<()> {
    let path = config_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let data = serde_json::to_string_pretty(cfg)?;
    std::fs::write(&path, data)?;
    Ok(())
}
