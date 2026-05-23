import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export type SessionStatus = 'idle' | 'running' | 'paused' | 'stopping';

export interface SessionInfo {
  status: SessionStatus;
  elapsed_secs: number;
  screen_path: string | null;
  webcam_path: string | null;
}

export interface WebcamConfig {
  enabled: boolean;
  device_name: string | null;
  width: number;
  height: number;
}

export interface AppConfig {
  sample_period_secs: number;
  monitor_index: number;
  output_dir: string;
  webcam: WebcamConfig;
  encoder: string;
  cached_encoder: string | null;
}

export interface MonitorInfo {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  is_primary: boolean;
}

export const api = {
  getSessionInfo: () => invoke<SessionInfo>('get_session_info'),
  getConfig: () => invoke<AppConfig>('get_config'),
  setConfig: (config: AppConfig) => invoke<void>('set_config', { config }),
  startRecording: () => invoke<void>('start_recording'),
  stopRecording: () => invoke<void>('stop_recording'),
  pauseRecording: () => invoke<void>('pause_recording'),
  resumeRecording: () => invoke<void>('resume_recording'),
  listMonitors: () => invoke<MonitorInfo[]>('list_monitors'),
  listWebcams: () => invoke<string[]>('list_webcams'),
  redetectEncoder: () => invoke<string>('redetect_encoder'),
  revealInExplorer: (path: string) => invoke<void>('reveal_in_explorer', { path }),
  openOverlay: () => invoke<void>('open_overlay'),
  closeOverlay: () => invoke<void>('close_overlay'),
  showSettings: () => invoke<void>('show_settings'),
};

export function onTimerTick(cb: (info: SessionInfo) => void) {
  return listen<SessionInfo>('timer-tick', (e) => cb(e.payload));
}

export function onSessionChanged(cb: (info: SessionInfo) => void) {
  return listen<SessionInfo>('session-changed', (e) => cb(e.payload));
}

export function onRecordingFinished(cb: (info: SessionInfo) => void) {
  return listen<SessionInfo>('recording-finished', (e) => cb(e.payload));
}

export function formatTime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
