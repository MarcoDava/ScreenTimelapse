import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEffect, useRef, useState } from 'react';
import type { SessionInfo } from '../lib/api';
import { api, formatTime, onSessionChanged, onTimerTick } from '../lib/api';

const win = getCurrentWindow();

export default function Overlay() {
  const [info, setInfo] = useState<SessionInfo>({
    status: 'idle',
    elapsed_secs: 0,
    screen_path: null,
    webcam_path: null,
  });
  const [collapsed, setCollapsed] = useState(false);
  const collapseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isRecording = info.status === 'running';
  const isPaused = info.status === 'paused';
  const isActive = isRecording || isPaused;

  useEffect(() => {
    const unsubs: Array<() => void> = [];

    onTimerTick(setInfo).then((u) => unsubs.push(u));
    onSessionChanged((i) => {
      setInfo(i);
      if (i.status === 'idle') setCollapsed(false);
    }).then((u) => unsubs.push(u));

    api.getSessionInfo().then(setInfo);

    return () => unsubs.forEach((u) => u());
  }, []);

  const handleMouseEnter = () => {
    if (collapseTimer.current) clearTimeout(collapseTimer.current);
    setCollapsed(false);
    win.setIgnoreCursorEvents(false).catch(() => {});
  };

  const handleMouseLeave = () => {
    if (!isActive) return;
    collapseTimer.current = setTimeout(() => {
      setCollapsed(true);
      win.setIgnoreCursorEvents(true).catch(() => {});
    }, 800);
  };

  const handleStop = () => {
    api.stopRecording();
    setCollapsed(false);
  };

  const handlePauseResume = () => {
    if (isPaused) api.resumeRecording();
    else api.pauseRecording();
  };

  const handleDrag = () => win.startDragging();

  const statusColor = isRecording
    ? 'bg-rec'
    : isPaused
      ? 'bg-pause'
      : 'bg-zinc-600';

  const pillBg = isRecording
    ? 'bg-zinc-950/90 border-rec/20'
    : isPaused
      ? 'bg-zinc-950/90 border-pause/20'
      : 'bg-zinc-950/90 border-zinc-800/60';

  if (collapsed) {
    return (
      <div
        className="w-full h-full flex items-center justify-end pr-0"
        onMouseEnter={handleMouseEnter}
      >
        <div
          className={`w-2 h-10 rounded-l-full cursor-pointer ${statusColor} opacity-80 hover:opacity-100 transition-opacity`}
          onMouseEnter={handleMouseEnter}
        />
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center p-2"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div
        className={`
          flex items-center gap-2 px-3 py-0 h-14 rounded-2xl border backdrop-blur-2xl
          shadow-2xl transition-all duration-200 animate-fade-up w-full
          ${pillBg}
        `}
        style={{ boxShadow: isRecording ? '0 0 0 1px rgba(255,45,32,0.15), 0 8px 32px rgba(0,0,0,0.6)' : '0 8px 32px rgba(0,0,0,0.6)' }}
      >
        {/* Status dot */}
        <div className="flex-shrink-0">
          <div
            className={`w-2.5 h-2.5 rounded-full ${statusColor} ${isRecording ? 'animate-pulse-rec' : ''}`}
          />
        </div>

        {/* Timer */}
        <div className="flex-1 min-w-0">
          <div className={`timer-text text-sm font-medium text-primary leading-none ${isPaused ? 'opacity-50' : ''}`}>
            {formatTime(info.elapsed_secs)}
          </div>
          <div className="text-[9px] uppercase tracking-widest text-muted mt-0.5 leading-none">
            {isRecording ? 'Recording' : isPaused ? 'Paused' : 'Idle'}
          </div>
        </div>

        {isActive && (
          <>
            {/* Pause / Resume */}
            <button
              onClick={handlePauseResume}
              className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-lg bg-zinc-800/60 hover:bg-zinc-700/60 text-zinc-400 hover:text-primary transition-all"
              title={isPaused ? 'Resume' : 'Pause'}
            >
              {isPaused ? (
                <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
                  <path d="M0 0l10 6-10 6z" />
                </svg>
              ) : (
                <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
                  <rect x="0" y="0" width="3.5" height="12" rx="1" />
                  <rect x="6.5" y="0" width="3.5" height="12" rx="1" />
                </svg>
              )}
            </button>

            {/* Stop */}
            <button
              onClick={handleStop}
              className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-lg bg-rec/10 hover:bg-rec/20 text-rec/70 hover:text-rec transition-all"
              title="Stop recording"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                <rect width="10" height="10" rx="2" />
              </svg>
            </button>
          </>
        )}

        {/* Drag handle */}
        <button
          onMouseDown={handleDrag}
          className="flex-shrink-0 flex flex-col gap-0.5 cursor-grab active:cursor-grabbing p-1 opacity-30 hover:opacity-60 transition-opacity"
          title="Drag to move"
        >
          <div className="flex gap-0.5">
            <span className="w-1 h-1 rounded-full bg-zinc-400" />
            <span className="w-1 h-1 rounded-full bg-zinc-400" />
          </div>
          <div className="flex gap-0.5">
            <span className="w-1 h-1 rounded-full bg-zinc-400" />
            <span className="w-1 h-1 rounded-full bg-zinc-400" />
          </div>
        </button>

        {/* Settings link */}
        <button
          onClick={() => api.showSettings()}
          className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-lg text-zinc-600 hover:text-zinc-400 transition-colors"
          title="Open settings"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
