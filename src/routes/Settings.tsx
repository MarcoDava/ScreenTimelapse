import { useEffect, useState } from 'react';
import type { AppConfig, MonitorInfo, SessionInfo } from '../lib/api';
import {
  api,
  formatTime,
  onRecordingFinished,
  onSessionChanged,
  onTimerTick,
} from '../lib/api';

const DEFAULT_CONFIG: AppConfig = {
  sample_period_secs: 25,
  monitor_index: 0,
  output_dir: '',
  webcam: { enabled: false, device_name: null, width: 1280, height: 720 },
  encoder: 'auto',
  cached_encoder: null,
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="text-[10px] uppercase tracking-[0.15em] text-zinc-600 mb-3 font-medium">
        {title}
      </div>
      <div className="bg-zinc-900/50 rounded-xl border border-zinc-800/60 divide-y divide-zinc-800/40">
        {children}
      </div>
    </div>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-zinc-200 leading-snug">{label}</div>
        {hint && <div className="text-[11px] text-zinc-600 mt-0.5 leading-snug">{hint}</div>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

const inputCls =
  'bg-zinc-800/60 border border-zinc-700/50 rounded-lg px-3 py-1.5 text-sm text-zinc-200 ' +
  'focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/20 ' +
  'placeholder:text-zinc-600 transition-all w-48';

const selectCls =
  'bg-zinc-800/60 border border-zinc-700/50 rounded-lg px-3 py-1.5 text-sm text-zinc-200 ' +
  'focus:outline-none focus:border-zinc-500 transition-all w-48 cursor-pointer';

const toggleBase =
  'relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none flex-shrink-0 cursor-pointer';

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`${toggleBase} ${value ? 'bg-zinc-200' : 'bg-zinc-700'}`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-zinc-900 transition-transform ${
          value ? 'translate-x-[18px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export default function Settings() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [session, setSession] = useState<SessionInfo>({
    status: 'idle',
    elapsed_secs: 0,
    screen_path: null,
    webcam_path: null,
  });
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [webcams, setWebcams] = useState<string[]>([]);
  const [detecting, setDetecting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<SessionInfo | null>(null);

  const isRecording = session.status === 'running';
  const isPaused = session.status === 'paused';
  const isActive = isRecording || isPaused;

  useEffect(() => {
    const unsubs: Array<() => void> = [];

    api.getConfig().then(setConfig);
    api.getSessionInfo().then(setSession);
    api.listMonitors().then(setMonitors);
    api.listWebcams().then(setWebcams);

    onTimerTick(setSession).then((u) => unsubs.push(u));
    onSessionChanged((i) => {
      setSession(i);
      if (i.status === 'idle') setResult(null);
    }).then((u) => unsubs.push(u));
    onRecordingFinished((i) => {
      setResult(i);
      setSession(i);
    }).then((u) => unsubs.push(u));

    return () => unsubs.forEach((u) => u());
  }, []);

  const updateConfig = (patch: Partial<AppConfig>) => {
    setConfig((c) => ({ ...c, ...patch }));
    setDirty(true);
  };

  const updateWebcam = (patch: Partial<AppConfig['webcam']>) => {
    setConfig((c) => ({ ...c, webcam: { ...c.webcam, ...patch } }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    await api.setConfig(config);
    setSaving(false);
    setDirty(false);
  };

  const handleStart = async () => {
    if (dirty) await api.setConfig(config);
    await api.startRecording();
  };

  const handleDetectEncoder = async () => {
    setDetecting(true);
    const enc = await api.redetectEncoder();
    setConfig((c) => ({ ...c, cached_encoder: enc }));
    setDetecting(false);
  };

  const statusLabel = isRecording ? 'Recording' : isPaused ? 'Paused' : 'Ready';
  const statusColor = isRecording ? 'text-rec' : isPaused ? 'text-pause' : 'text-zinc-500';

  return (
    <div className="w-full h-full bg-[#0A0A0C] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 px-6 pt-6 pb-4 border-b border-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-zinc-100 leading-none">Screen Timelapse</h1>
            <div className={`text-xs mt-1 ${statusColor} leading-none`}>
              {isActive ? `${statusLabel} · ${formatTime(session.elapsed_secs)}` : statusLabel}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isActive && (
              <>
                <button
                  onClick={() => (isPaused ? api.resumeRecording() : api.pauseRecording())}
                  className="px-3 py-1.5 text-xs rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-zinc-100 transition-all border border-zinc-700/50"
                >
                  {isPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  onClick={() => api.stopRecording()}
                  className="px-3 py-1.5 text-xs rounded-lg bg-rec/10 hover:bg-rec/20 text-rec border border-rec/20 hover:border-rec/40 transition-all"
                >
                  Stop
                </button>
              </>
            )}

            {!isActive && (
              <button
                onClick={handleStart}
                className="
                  px-4 py-2 text-sm font-medium rounded-xl transition-all
                  bg-zinc-100 hover:bg-white text-zinc-900
                  shadow-lg shadow-black/30
                "
              >
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rec inline-block" />
                  Start Recording
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Live timer bar */}
        {isActive && (
          <div className="mt-3 flex items-center gap-3">
            <div
              className={`w-2 h-2 rounded-full flex-shrink-0 ${isRecording ? 'bg-rec animate-pulse-rec' : 'bg-pause'}`}
            />
            <div className="timer-text text-2xl font-medium text-zinc-100">
              {formatTime(session.elapsed_secs)}
            </div>
          </div>
        )}
      </div>

      {/* Result panel */}
      {result && result.screen_path && (
        <div className="flex-shrink-0 mx-6 mt-4 p-4 rounded-xl bg-success/5 border border-success/20 animate-fade-up">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-success mb-1">Recording saved</div>
              <div className="text-[11px] text-zinc-500 font-mono truncate max-w-xs">
                {result.screen_path.split(/[/\\]/).pop()}
              </div>
              {result.webcam_path && (
                <div className="text-[11px] text-zinc-500 font-mono truncate max-w-xs mt-0.5">
                  {result.webcam_path.split(/[/\\]/).pop()}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              {result.screen_path && (
                <button
                  onClick={() => api.revealInExplorer(result.screen_path!)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700/50 transition-all"
                >
                  Reveal
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings body */}
      <div className="flex-1 overflow-y-auto px-6 pt-4 pb-6 settings-scroll">
        <Section title="Capture">
          <Row label="Sample interval" hint="One frame captured per interval">
            <select
              className={selectCls}
              value={config.sample_period_secs}
              onChange={(e) => updateConfig({ sample_period_secs: Number(e.target.value) })}
            >
              <option value={10}>Every 10s (360×)</option>
              <option value={20}>Every 20s (600×)</option>
              <option value={25}>Every 25s (750×)</option>
              <option value={30}>Every 30s (900×)</option>
              <option value={60}>Every 60s (1800×)</option>
            </select>
          </Row>

          <Row label="Monitor">
            <select
              className={selectCls}
              value={config.monitor_index}
              onChange={(e) => updateConfig({ monitor_index: Number(e.target.value) })}
            >
              {monitors.length === 0 ? (
                <option value={0}>Primary monitor</option>
              ) : (
                monitors.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.name} ({m.width}×{m.height})
                  </option>
                ))
              )}
            </select>
          </Row>

          <Row label="Output folder">
            <input
              className={inputCls}
              value={config.output_dir}
              onChange={(e) => updateConfig({ output_dir: e.target.value })}
              placeholder="C:\Videos\ScreenTimelapse"
              spellCheck={false}
            />
          </Row>
        </Section>

        <Section title="Webcam">
          <Row label="Record webcam" hint="Saves a separate timelapsed webcam file">
            <Toggle value={config.webcam.enabled} onChange={(v) => updateWebcam({ enabled: v })} />
          </Row>

          {config.webcam.enabled && (
            <>
              <Row label="Camera device">
                <select
                  className={selectCls}
                  value={config.webcam.device_name ?? ''}
                  onChange={(e) =>
                    updateWebcam({ device_name: e.target.value || null })
                  }
                >
                  <option value="">Select device…</option>
                  {webcams.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Row>

              <Row label="Resolution">
                <select
                  className={selectCls}
                  value={`${config.webcam.width}x${config.webcam.height}`}
                  onChange={(e) => {
                    const [w, h] = e.target.value.split('x').map(Number);
                    updateWebcam({ width: w, height: h });
                  }}
                >
                  <option value="1920x1080">1920×1080</option>
                  <option value="1280x720">1280×720</option>
                  <option value="640x480">640×480</option>
                </select>
              </Row>
            </>
          )}
        </Section>

        <Section title="Encoder">
          <Row
            label="Hardware encoder"
            hint={config.cached_encoder ? `Using: ${config.cached_encoder}` : 'Not detected yet'}
          >
            <button
              onClick={handleDetectEncoder}
              disabled={detecting}
              className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700/50 disabled:opacity-40 transition-all"
            >
              {detecting ? 'Detecting…' : 'Detect'}
            </button>
          </Row>
        </Section>
      </div>

      {/* Footer save */}
      {dirty && (
        <div className="flex-shrink-0 px-6 pb-4 animate-fade-up">
          <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-zinc-900/60 border border-zinc-800/60">
            <span className="text-xs text-zinc-500">Unsaved changes</span>
            <button
              onClick={handleSave}
              disabled={saving}
              className="text-xs px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-900 font-medium disabled:opacity-40 transition-all"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
