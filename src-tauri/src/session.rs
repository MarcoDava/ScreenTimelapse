use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SessionStatus {
    Idle,
    Running,
    Paused,
    Stopping,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionInfo {
    pub status: SessionStatus,
    pub elapsed_secs: u64,
    pub screen_path: Option<String>,
    pub webcam_path: Option<String>,
}

#[derive(Debug)]
pub struct SessionState {
    pub status: SessionStatus,
    pub started_at: Option<Instant>,
    pub paused_accumulated: Duration,
    pub pause_started_at: Option<Instant>,
    pub screen_path: Option<String>,
    pub webcam_path: Option<String>,
}

impl Default for SessionState {
    fn default() -> Self {
        Self {
            status: SessionStatus::Idle,
            started_at: None,
            paused_accumulated: Duration::ZERO,
            pause_started_at: None,
            screen_path: None,
            webcam_path: None,
        }
    }
}

impl SessionState {
    pub fn elapsed_secs(&self) -> u64 {
        let Some(started) = self.started_at else { return 0 };
        let total = started.elapsed();
        let paused = self.paused_accumulated
            + self.pause_started_at.map(|p| p.elapsed()).unwrap_or(Duration::ZERO);
        total.saturating_sub(paused).as_secs()
    }

    pub fn to_info(&self) -> SessionInfo {
        SessionInfo {
            status: self.status.clone(),
            elapsed_secs: self.elapsed_secs(),
            screen_path: self.screen_path.clone(),
            webcam_path: self.webcam_path.clone(),
        }
    }

    pub fn start(&mut self) {
        self.status = SessionStatus::Running;
        self.started_at = Some(Instant::now());
        self.paused_accumulated = Duration::ZERO;
        self.pause_started_at = None;
        self.screen_path = None;
        self.webcam_path = None;
    }

    pub fn pause(&mut self) {
        if self.status == SessionStatus::Running {
            self.status = SessionStatus::Paused;
            self.pause_started_at = Some(Instant::now());
        }
    }

    pub fn resume(&mut self) {
        if self.status == SessionStatus::Paused {
            self.status = SessionStatus::Running;
            if let Some(p) = self.pause_started_at.take() {
                self.paused_accumulated += p.elapsed();
            }
        }
    }

    pub fn stop(&mut self) {
        self.status = SessionStatus::Stopping;
    }

    pub fn finish(&mut self, screen: Option<String>, webcam: Option<String>) {
        self.status = SessionStatus::Idle;
        self.started_at = None;
        self.screen_path = screen;
        self.webcam_path = webcam;
    }
}
