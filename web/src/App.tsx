import { useEffect, useRef, useState } from 'react';
import { parseCommand } from '../../shared/parser.mjs';
import { RUNNER_URL } from '../../shared/ports.mjs';
import { assessAction } from '../../shared/safety.mjs';
import { applyAction, createDesktop, cursorTarget, moveWindow } from '../../shared/sandbox.mjs';
import {
  acceleratorFromEvent,
  eventMatchesAccelerator,
  isSafeAccelerator,
} from '../../shared/hotkeys.mjs';
import { ActionTrace } from './components/ActionTrace';
import { CommandPanel } from './components/CommandPanel';
import { FloatingCall } from './components/FloatingCall';
import { ConnectModal, RoadmapDrawer, SettingsDrawer } from './components/Overlays';
import { SandboxStage } from './components/SandboxStage';
import type { Action, CallState, ChatItem, LinkState, Mode, Plan, StepStatus, TraceRow } from './types';
import { createRecognition, startCommandListener, startDictation } from './voice/browserSpeech';
import { fetchVoiceToken, startGrokCall } from './voice/grokRealtime';

const FAST = new URLSearchParams(window.location.search).has('fast');
const PREFS_KEY = 'deckhand.prefs';

type Prefs = {
  confirm: boolean;
  hotkey: string;
  showOrb: boolean;
  autoSubmitVoice: boolean;
  runnerUrl: string;
};

type VoiceHandle = {
  stop: () => void;
  sendText?: (text: string) => void;
};

let seq = 0;
function nid(prefix: string) {
  seq += 1;
  return `${prefix}-${seq}`;
}

function loadPrefs(): Prefs {
  const defaults: Prefs = {
    confirm: false,
    hotkey: 'F11',
    showOrb: true,
    autoSubmitVoice: true,
    runnerUrl: RUNNER_URL,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) as Partial<Prefs> };
  } catch {
    return defaults;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function motionDelay(ms: number) {
  if (FAST) return Math.min(ms, 16);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Math.min(ms, 20);
  return ms;
}

function detailFor(result: {
  reason?: string;
  status?: string;
  plan?: { summary?: string };
  output?: { stderr?: string };
}) {
  if (result.reason) return result.reason;
  if (result.status === 'dry-run') return `Dry run: ${result.plan?.summary || 'planned'}`;
  const stderr = result.output?.stderr?.trim();
  if (stderr) return stderr.slice(0, 180);
  return result.plan?.summary || result.status || 'Done';
}

export function App() {
  const initial = loadPrefs();
  const [desktop, setDesktop] = useState(() => createDesktop());
  const [cursor, setCursor] = useState({ x: 70, y: 40, clicking: false });
  const [chat, setChat] = useState<ChatItem[]>([
    { id: 'hello', kind: 'note', text: 'Sandbox demo. Commands stay inside this desk until you connect a local runner.' },
  ]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [trace, setTrace] = useState<TraceRow[]>([]);
  const [draft, setDraft] = useState('');
  const [confirm, setConfirm] = useState(initial.confirm);
  const [mode, setMode] = useState<Mode>('sandbox');
  const [link, setLink] = useState<LinkState>({
    url: initial.runnerUrl,
    connected: false,
    execute: false,
    platform: null,
    voice: false,
    error: null,
  });
  const [call, setCall] = useState<CallState | null>(null);
  const [hint, setHint] = useState('');
  const [hotkey, setHotkey] = useState(initial.hotkey);
  const [hotkeyNote, setHotkeyNote] = useState('');
  const [showOrb, setShowOrb] = useState(initial.showOrb);
  const [autoSubmit, setAutoSubmit] = useState(initial.autoSubmitVoice);
  const [roadmapOpen, setRoadmapOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [running, setRunning] = useState(false);

  const desktopRef = useRef(desktop);
  const plansRef = useRef(plans);
  const confirmRef = useRef(confirm);
  const modeRef = useRef(mode);
  const linkRef = useRef(link);
  const autoRef = useRef(autoSubmit);
  const hotkeyRef = useRef(hotkey);
  const recordingRef = useRef(recording);
  const showOrbRef = useRef(showOrb);
  const runningRef = useRef(false);
  const abortRef = useRef(false);
  const queueRef = useRef<string[]>([]);
  const liveRef = useRef(false);
  const voiceRef = useRef<VoiceHandle | null>(null);
  const lastEsc = useRef(0);
  const beginCallRef = useRef<() => void>(() => {});
  const endCallRef = useRef<() => void>(() => {});
  const killRef = useRef<() => void>(() => {});
  const chooseHotkeyRef = useRef<(accelerator: string) => Promise<void>>(async () => {});
  const submitRef = useRef<(text: string) => Promise<{ ok: boolean; message: string }>>(async () => ({ ok: false, message: '' }));

  desktopRef.current = desktop;
  plansRef.current = plans;
  confirmRef.current = confirm;
  modeRef.current = mode;
  linkRef.current = link;
  autoRef.current = autoSubmit;
  hotkeyRef.current = hotkey;
  recordingRef.current = recording;
  showOrbRef.current = showOrb;

  function persist(patch: Partial<Prefs>) {
    const next = {
      confirm: patch.confirm ?? confirmRef.current,
      hotkey: patch.hotkey ?? hotkeyRef.current,
      showOrb: patch.showOrb ?? showOrbRef.current,
      autoSubmitVoice: patch.autoSubmitVoice ?? autoRef.current,
      runnerUrl: patch.runnerUrl ?? linkRef.current.url,
    };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  }

  function pushTrace(label: string, status: StepStatus, detail: string) {
    setTrace((rows) => [...rows, { id: nid('t'), at: Date.now(), label, status, detail }].slice(-80));
  }

  function updateStep(planId: string, stepId: string, status: StepStatus, detail: string) {
    setPlans((current) => current.map((plan) => plan.id !== planId ? plan : {
      ...plan,
      steps: plan.steps.map((step) => step.id === stepId ? { ...step, status, detail } : step),
    }));
  }

  function commit(action: Action) {
    const next = applyAction(desktopRef.current, action);
    desktopRef.current = next.state;
    setDesktop(next.state);
    return next.result as { ok: boolean; detail: string };
  }

  async function moveCursor(point: { x: number; y: number }) {
    setCursor({
      x: Math.max(8, Math.min(940, point.x)),
      y: Math.max(8, Math.min(580, point.y)),
      clicking: false,
    });
    await sleep(motionDelay(430));
  }

  async function flashClick() {
    setCursor((current) => ({ ...current, clicking: true }));
    await sleep(motionDelay(140));
    setCursor((current) => ({ ...current, clicking: false }));
  }

  async function performSandbox(action: Action) {
    const safety = assessAction(action);
    if (!safety.ok) return { ok: false, detail: safety.reason };
    await moveCursor(cursorTarget(desktopRef.current, action));
    if (abortRef.current) return { ok: false, detail: 'Stopped', aborted: true };
    if (action.type === 'click' || action.type === 'open_app' || action.type === 'navigate') {
      await flashClick();
      if (abortRef.current) return { ok: false, detail: 'Stopped', aborted: true };
    }
    if (action.type === 'wait') {
      let left = action.ms || 0;
      while (left > 0) {
        if (abortRef.current) return { ok: false, detail: 'Stopped', aborted: true };
        const slice = Math.min(50, left);
        await sleep(slice);
        left -= slice;
      }
      return { ok: true, detail: `Waited ${action.ms}ms` };
    }
    if (action.type === 'type_text' && !FAST && (action.text || '').length > 1) {
      let detail = 'Typed';
      for (const char of action.text || '') {
        if (abortRef.current) return { ok: false, detail: 'Stopped', aborted: true };
        const result = commit({ ...action, text: char });
        detail = result.detail;
        if (!result.ok) return result;
        await sleep(18);
      }
      return { ok: true, detail };
    }
    return commit(action);
  }

  async function executeLocal(plan: Plan) {
    for (const step of plan.steps) updateStep(plan.id, step.id, 'running', '');
    const lines: string[] = [];
    try {
      const response = await fetch(`${linkRef.current.url.replace(/\/$/, '')}/api/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actions: plan.steps.map((step) => step.action), dryRun: false }),
      });
      const body = await response.json() as {
        forcedDryRun?: boolean;
        results?: Array<{
          status?: string;
          reason?: string;
          plan?: { summary?: string };
          output?: { stderr?: string };
        }>;
      };
      plan.steps.forEach((step, index) => {
        const result = body.results?.[index];
        const status: StepStatus = !result || result.status === 'blocked' || result.status === 'error' ? 'blocked' : 'done';
        const detail = result ? detailFor(result) : 'No result';
        updateStep(plan.id, step.id, status, detail);
        pushTrace(step.label, status, detail);
        lines.push(`${step.label}: ${status} (${detail})`);
      });
      if (body.forcedDryRun) {
        setChat((items) => [...items, {
          id: nid('m'),
          kind: 'note',
          text: 'The runner is in dry-run. Start it with npm run runner:execute to allow real input.',
        }]);
      }
    } catch {
      for (const step of plan.steps) {
        updateStep(plan.id, step.id, 'blocked', 'Runner unreachable');
        pushTrace(step.label, 'blocked', 'Runner unreachable');
        lines.push(`${step.label}: blocked (Runner unreachable)`);
      }
    }
    return lines.join('; ');
  }

  async function executeSandbox(plan: Plan) {
    const lines: string[] = [];
    for (const step of plan.steps) {
      if (abortRef.current) break;
      updateStep(plan.id, step.id, 'running', '');
      const outcome = await performSandbox(step.action);
      if (abortRef.current || ('aborted' in outcome && outcome.aborted)) {
        updateStep(plan.id, step.id, 'blocked', 'Stopped');
        pushTrace(step.label, 'blocked', 'Stopped');
        lines.push(`${step.label}: blocked (Stopped)`);
        break;
      }
      const status: StepStatus = outcome.ok ? 'done' : 'blocked';
      updateStep(plan.id, step.id, status, outcome.detail);
      pushTrace(step.label, status, outcome.detail);
      lines.push(`${step.label}: ${status} (${outcome.detail})`);
    }
    if (abortRef.current) {
      setPlans((current) => current.map((entry) => entry.id !== plan.id ? entry : {
        ...entry,
        steps: entry.steps.map((step) => step.status === 'done' ? step : { ...step, status: 'blocked', detail: step.detail || 'Stopped' }),
      }));
    }
    return lines.join('; ') || 'Stopped';
  }

  async function executePlan(plan: Plan) {
    runningRef.current = true;
    abortRef.current = false;
    setRunning(true);
    setPlans((current) => current.map((entry) => entry.id === plan.id ? { ...entry, awaitingConfirm: false } : entry));
    let summary = 'Plan finished.';
    try {
      summary = modeRef.current === 'local' ? await executeLocal(plan) : await executeSandbox(plan);
    } finally {
      runningRef.current = false;
      setRunning(false);
      const next = queueRef.current.shift();
      if (next && !abortRef.current) void submitRef.current(next);
    }
    return summary;
  }

  async function submitCommand(raw: string) {
    const text = raw.trim();
    if (!text) return { ok: false, message: 'Enter a command first.' };
    if (runningRef.current) {
      queueRef.current.push(text);
      setChat((items) => [
        ...items,
        { id: nid('m'), kind: 'user', text },
        { id: nid('m'), kind: 'note', text: 'Queued behind the current plan.' },
      ]);
      setDraft('');
      return { ok: true, message: 'Queued behind the current plan.' };
    }
    const parsed = parseCommand(text) as { actions: Action[]; warnings: string[] };
    const items: ChatItem[] = [{ id: nid('m'), kind: 'user', text }];
    if (parsed.warnings.length) items.push({ id: nid('m'), kind: 'note', text: parsed.warnings.join(' ') });
    if (!parsed.actions.length) {
      setChat((current) => [...current, ...items]);
      setDraft('');
      return { ok: false, message: parsed.warnings.join(' ') || 'Nothing to run.' };
    }
    const plan: Plan = {
      id: nid('p'),
      command: text,
      awaitingConfirm: confirmRef.current,
      steps: parsed.actions.map((action) => ({
        id: nid('s'),
        action,
        label: action.label,
        status: 'pending',
        detail: '',
      })),
    };
    setPlans((current) => [...current, plan]);
    setChat((current) => [...current, ...items, { id: nid('m'), kind: 'plan', planId: plan.id }]);
    setDraft('');
    if (confirmRef.current) return { ok: true, message: 'Waiting for confirmation in Lightning.' };
    const summary = await executePlan(plan);
    return { ok: true, message: summary || 'Plan finished.' };
  }

  submitRef.current = submitCommand;

  function kill() {
    abortRef.current = true;
    queueRef.current = [];
    setPlans((current) => current.map((plan) => ({
      ...plan,
      awaitingConfirm: false,
      steps: plan.steps.map((step) => step.status === 'done' ? step : { ...step, status: 'blocked', detail: step.detail || 'Stopped' }),
    })));
    pushTrace('Kill switch', 'blocked', 'Execution stopped');
    endCallRef.current();
  }
  killRef.current = kill;

  function onUserAction(action: Action, traceIt = true) {
    if (runningRef.current && traceIt) return;
    const result = commit(action);
    if (traceIt) pushTrace(action.label, result.ok ? 'done' : 'blocked', result.detail);
  }

  function resetDesk() {
    if (runningRef.current) return;
    const fresh = createDesktop();
    desktopRef.current = fresh;
    setDesktop(fresh);
    setCursor({ x: 70, y: 40, clicking: false });
  }

  function endCall() {
    liveRef.current = false;
    voiceRef.current?.stop();
    voiceRef.current = null;
    setCall(null);
    setHint('');
  }
  endCallRef.current = endCall;

  async function beginCall() {
    if (liveRef.current) {
      document.querySelector<HTMLTextAreaElement>('[data-testid="command-input"]')?.focus();
      return;
    }
    liveRef.current = true;
    setHint('');
    setCall({ phase: 'connecting', mode: 'browser', unavailable: false });

    const wantGrok = linkRef.current.connected && linkRef.current.voice;
    const micPromise = wantGrok
      ? navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      }).catch(() => null)
      : Promise.resolve(null);
    const tokenPromise = wantGrok ? fetchVoiceToken(linkRef.current.url) : Promise.resolve(null);
    const [stream, token] = await Promise.all([micPromise, tokenPromise]);
    if (!liveRef.current) {
      stream?.getTracks().forEach((track) => track.stop());
      return;
    }

    if (stream && token) {
      const handle = await startGrokCall({
        token,
        stream,
        isActive: () => liveRef.current,
        onPhase: (phase) => setCall((current) => current ? { ...current, phase, mode: 'grok' } : current),
        onUserText: (text) => setDraft(text),
        onAssistantText: (text) => {
          setChat((items) => {
            const last = items[items.length - 1];
            if (last?.kind === 'note' && last.id.startsWith('grok-')) {
              return [...items.slice(0, -1), { ...last, text }];
            }
            return [...items, { id: nid('grok'), kind: 'note', text }];
          });
        },
        onCommand: async (command) => {
          const result = await submitRef.current(command);
          return result.message;
        },
      });
      if (handle && liveRef.current) {
        voiceRef.current = handle;
        setCall({ phase: 'listening', mode: 'grok', unavailable: false });
        return;
      }
      stream.getTracks().forEach((track) => track.stop());
    } else {
      stream?.getTracks().forEach((track) => track.stop());
    }

    if (!createRecognition()) {
      setCall({ phase: 'listening', mode: 'browser', unavailable: true });
      return;
    }
    const listener = startCommandListener({
      isActive: () => liveRef.current,
      onInterim: (text) => setDraft(text),
      onFinal: (text) => {
        setDraft('');
        void submitRef.current(text);
      },
      onError: (message) => {
        if (liveRef.current) setHint(message);
      },
    });
    if (!listener) {
      setCall({ phase: 'listening', mode: 'browser', unavailable: true });
      return;
    }
    voiceRef.current = listener;
    setCall({ phase: 'listening', mode: 'browser', unavailable: false });
  }
  beginCallRef.current = () => { void beginCall(); };

  function onPrimary() {
    setHint('');
    if (draft.trim()) {
      if (liveRef.current && call?.mode === 'grok' && voiceRef.current?.sendText) {
        const text = draft.trim();
        voiceRef.current.sendText(text);
        setChat((items) => [...items, { id: nid('m'), kind: 'user', text }]);
        setDraft('');
        return;
      }
      void submitCommand(draft);
      return;
    }
    if (liveRef.current) endCall();
    else void beginCall();
  }

  function dictate() {
    if (liveRef.current) return;
    setHint('');
    const session = startDictation({
      onInterim: (text) => setDraft(text),
      onFinal: (text) => {
        setDraft(text);
        if (autoRef.current) void submitCommand(text);
      },
      onError: (message) => setHint(message),
    });
    if (!session) setHint('This browser has no Web Speech API. Type the command instead.');
  }

  async function chooseHotkey(accelerator: string) {
    if (!isSafeAccelerator(accelerator)) return;
    setHotkey(accelerator);
    persist({ hotkey: accelerator });
    const bridge = window.deckhand;
    if (!bridge) {
      setHotkeyNote('');
      return;
    }
    const result = await bridge.setHotkey(accelerator);
    if (result.active) {
      setHotkey(result.active);
      persist({ hotkey: result.active });
    }
    setHotkeyNote(result.note || '');
  }
  chooseHotkeyRef.current = chooseHotkey;

  async function probe(url: string) {
    const clean = url.replace(/\/$/, '');
    try {
      const response = await fetch(`${clean}/api/health`);
      const body = await response.json() as { ok?: boolean; execute?: boolean; platform?: string; voice?: boolean };
      if (!response.ok || !body.ok) throw new Error('bad');
      setLink({
        url: clean,
        connected: true,
        execute: Boolean(body.execute),
        platform: body.platform || null,
        voice: Boolean(body.voice),
        error: null,
      });
      persist({ runnerUrl: clean });
    } catch {
      setLink({
        url: clean,
        connected: false,
        execute: false,
        platform: null,
        voice: false,
        error: 'Could not reach the runner. Start it, then test again.',
      });
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (recordingRef.current) {
        if (event.key === 'Escape') {
          setRecording(false);
          return;
        }
        const accelerator = acceleratorFromEvent(event);
        if (accelerator) {
          event.preventDefault();
          setRecording(false);
          void chooseHotkeyRef.current(accelerator);
        }
        return;
      }
      if (event.key === 'Escape') {
        const now = Date.now();
        if (now - lastEsc.current < 450) {
          event.preventDefault();
          killRef.current();
        }
        lastEsc.current = now;
        setRoadmapOpen(false);
        setSettingsOpen(false);
        setConnectOpen(false);
      }
      if (eventMatchesAccelerator(event, hotkeyRef.current)) {
        const typing = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
        const bare = !hotkeyRef.current.startsWith('F') && !hotkeyRef.current.includes('+');
        if (typing && bare) return;
        event.preventDefault();
        beginCallRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    window.deckhand?.setCallLive(Boolean(call));
  }, [call]);

  useEffect(() => {
    const bridge = window.deckhand;
    if (!bridge) return;
    setShowOrb(false);
    void bridge.getState().then((state) => {
      if (state.hotkey.active) setHotkey(state.hotkey.active);
      if (state.hotkey.note) setHotkeyNote(state.hotkey.note);
      setShowOrb(state.overlayVisible);
    });
    const offCall = bridge.onStartCall(() => beginCallRef.current());
    const offSettings = bridge.onOpenSettings(() => setSettingsOpen(true));
    const offOverlay = bridge.onOverlayVisible((visible) => {
      setShowOrb(visible);
      showOrbRef.current = visible;
    });
    return () => {
      offCall();
      offSettings();
      offOverlay();
    };
  }, []);

  const placeholder = !call
    ? 'Tell Lightning what to do…'
    : call.unavailable
      ? 'No microphone in this browser — type instead'
      : call.phase === 'connecting'
        ? 'Connecting…'
        : call.phase === 'thinking'
          ? 'Thinking…'
          : call.phase === 'speaking'
            ? 'Speaking…'
            : 'Listening…';

  const linkStatus = link.connected
    ? `Connected · ${link.platform} · ${link.execute ? 'execute mode' : 'dry-run'}${link.voice ? ' · Grok voice ready' : ''}`
    : link.error || 'Not connected.';

  return (
    <div className={FAST ? 'app is-fast' : 'app'}>
      <CommandPanel
        chat={chat}
        plans={plans}
        draft={draft}
        placeholder={placeholder}
        call={call}
        hint={hint}
        mode={mode}
        onDraft={(value) => { setDraft(value); setHint(''); }}
        onExample={(command) => { void submitCommand(command); }}
        onPrimary={onPrimary}
        onDictate={dictate}
        onRun={(planId) => {
          const plan = plansRef.current.find((entry) => entry.id === planId);
          if (plan && !runningRef.current) void executePlan(plan);
        }}
      />
      <div className="stage-col">
        <header className="topbar">
          <div className="seg" role="tablist" aria-label="Execution mode">
            <button type="button" className={mode === 'sandbox' ? 'on' : ''} data-testid="mode-sandbox" onClick={() => setMode('sandbox')}>Sandbox</button>
            <button
              type="button"
              className={mode === 'local' ? 'on' : ''}
              data-testid="mode-local"
              disabled={!link.connected}
              title={link.connected ? 'Run on this machine' : 'Connect a local runner first'}
              onClick={() => {
                setMode('local');
                setConfirm(true);
                confirmRef.current = true;
                persist({ confirm: true });
              }}
            >
              This machine
            </button>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={confirm}
            data-testid="confirm-toggle"
            className={confirm ? 'switch on' : 'switch'}
            onClick={() => {
              setConfirm((value) => {
                persist({ confirm: !value });
                confirmRef.current = !value;
                return !value;
              });
            }}
          >
            <span className="knob" />
            Confirm before executing
          </button>
          <span className="spacer" />
          <button type="button" className="ghost" data-testid="roadmap-button" onClick={() => setRoadmapOpen(true)}>What's next</button>
          <button type="button" className="ghost" data-testid="connect-button" onClick={() => setConnectOpen(true)}>Connect</button>
          <button type="button" className="ghost" data-testid="settings-button" onClick={() => setSettingsOpen(true)}>Settings</button>
          <button type="button" className="kill" data-testid="kill-switch" onClick={kill}>STOP</button>
        </header>
        <SandboxStage
          desktop={desktop}
          cursor={cursor}
          mode={mode}
          link={link}
          onAction={onUserAction}
          onMove={(app, x, y) => {
            const next = moveWindow(desktopRef.current, app, x, y);
            desktopRef.current = next;
            setDesktop(next);
          }}
          onReset={resetDesk}
        />
        <ActionTrace rows={trace} />
        {running ? <div className="sr-only" aria-live="polite">Running</div> : null}
      </div>
      {showOrb && !window.deckhand ? (
        <FloatingCall
          live={Boolean(call)}
          hotkey={hotkey}
          onToggle={() => { if (liveRef.current) endCall(); else void beginCall(); }}
          onSettings={() => setSettingsOpen(true)}
          onHide={() => {
            setShowOrb(false);
            persist({ showOrb: false });
          }}
        />
      ) : null}
      {roadmapOpen ? <RoadmapDrawer onClose={() => setRoadmapOpen(false)} /> : null}
      {settingsOpen ? (
        <SettingsDrawer
          hotkey={hotkey}
          hotkeyNote={hotkeyNote}
          showOrb={showOrb}
          autoSubmit={autoSubmit}
          recording={recording}
          onHotkey={(accelerator) => { void chooseHotkey(accelerator); }}
          onRecord={() => setRecording(true)}
          onShowOrb={(value) => {
            setShowOrb(value);
            persist({ showOrb: value });
            void window.deckhand?.setOverlayVisible(value);
          }}
          onAutoSubmit={(value) => {
            setAutoSubmit(value);
            persist({ autoSubmitVoice: value });
          }}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
      {connectOpen ? (
        <ConnectModal
          url={link.url}
          status={linkStatus}
          onUrl={(value) => setLink((current) => ({ ...current, url: value, connected: false }))}
          onTest={() => { void probe(link.url); }}
          onClose={() => setConnectOpen(false)}
        />
      ) : null}
    </div>
  );
}
