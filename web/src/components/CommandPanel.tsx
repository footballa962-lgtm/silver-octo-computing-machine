import { useEffect, useRef } from 'react';
import { EXAMPLES } from '../../../shared/examples.mjs';
import type { CallState, ChatItem, Plan } from '../types';
import { MicIcon, SendIcon, WaveIcon } from './Icons';

export function CommandPanel({
  chat,
  plans,
  draft,
  placeholder,
  call,
  hint,
  mode,
  onDraft,
  onExample,
  onPrimary,
  onDictate,
  onRun,
}: {
  chat: ChatItem[];
  plans: Plan[];
  draft: string;
  placeholder: string;
  call: CallState | null;
  hint: string;
  mode: string;
  onDraft: (value: string) => void;
  onExample: (command: string) => void;
  onPrimary: () => void;
  onDictate: () => void;
  onRun: (planId: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [chat, plans]);

  useEffect(() => {
    if (call) input.current?.focus();
  }, [Boolean(call)]);

  const hasText = draft.trim().length > 0;
  const live = Boolean(call);
  const phase = call?.phase || 'idle';

  return (
    <aside className="rail">
      <div className="brand">
        <span className="mark" aria-hidden="true" />
        <div>
          <h1>Lightning</h1>
          <p>Voice and text desktop agent</p>
        </div>
      </div>
      <div className="chips">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            className="chip"
            data-testid="example-chip"
            data-command={example}
            onClick={() => onExample(example)}
          >
            {example}
          </button>
        ))}
      </div>
      <div className="messages" ref={scroller}>
        {chat.map((item) => {
          if (item.kind === 'user') return <div className="bubble" key={item.id}>{item.text}</div>;
          if (item.kind === 'note') return <div className="note" key={item.id}>{item.text}</div>;
          const plan = plans.find((entry) => entry.id === item.planId);
          if (!plan) return null;
          const canRun = plan.awaitingConfirm && plan.steps.some((step) => step.status === 'pending');
          return (
            <div className="plan" data-testid="plan" key={item.id}>
              <header>
                <span>Action plan</span>
                <span>{plan.steps.length} steps</span>
              </header>
              <ol className="steps">
                {plan.steps.map((step) => (
                  <li className="step" data-testid="step" data-status={step.status} key={step.id}>
                    <span className={`badge ${step.status}`}>{step.status}</span>
                    <strong>{step.label}</strong>
                    <code>{step.action.type}</code>
                    {step.detail ? <small>{step.detail}</small> : null}
                  </li>
                ))}
              </ol>
              {canRun ? (
                <button type="button" className="run" data-testid="run-plan" onClick={() => onRun(plan.id)}>
                  Run plan
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          onPrimary();
        }}
      >
        <textarea
          ref={input}
          data-testid="command-input"
          value={draft}
          placeholder={placeholder}
          aria-label="Command"
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              if (draft.trim()) onPrimary();
            }
          }}
        />
        <div className="composer-row">
          <p className="hint">Enter to run · Double Esc stops · {call ? 'Call is live' : 'F11 calls Grok'}</p>
          <button
            type="button"
            className="icon-btn"
            data-testid="dictate-button"
            aria-label="Dictate a command"
            disabled={live}
            onClick={onDictate}
          >
            <MicIcon />
          </button>
          <button
            type="button"
            className="primary"
            data-testid="send-button"
            data-phase={phase}
            aria-label={hasText ? 'Run command' : live ? 'End Grok call' : 'Call Grok'}
            onClick={onPrimary}
          >
            {live && !hasText ? (
              <span className="bars" aria-hidden="true"><i /><i /><i /><i /></span>
            ) : hasText ? <SendIcon /> : <WaveIcon />}
          </button>
        </div>
        <div className="sr-only" role="status" data-testid="voice-status">{hint || placeholder}</div>
        {hint ? <p className="hint">{hint}</p> : null}
      </form>
      <footer className="rail-foot">LN–01 · {mode === 'local' ? 'local runner' : 'sandbox desk'}</footer>
    </aside>
  );
}
