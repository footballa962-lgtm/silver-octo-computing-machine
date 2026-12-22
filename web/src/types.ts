export type StepStatus = 'pending' | 'running' | 'done' | 'blocked';

export type Action = {
  type: string;
  label: string;
  app?: string;
  text?: string;
  x?: number | null;
  y?: number | null;
  target?: string | null;
  name?: string | null;
  keys?: string[];
  key?: string;
  url?: string;
  ms?: number;
};

export type Step = {
  id: string;
  action: Action;
  label: string;
  status: StepStatus;
  detail: string;
};

export type Plan = {
  id: string;
  command: string;
  awaitingConfirm: boolean;
  steps: Step[];
};

export type ChatItem =
  | { id: string; kind: 'user'; text: string }
  | { id: string; kind: 'note'; text: string }
  | { id: string; kind: 'plan'; planId: string };

export type TraceRow = {
  id: string;
  at: number;
  label: string;
  status: StepStatus;
  detail: string;
};

export type CallPhase = 'connecting' | 'listening' | 'thinking' | 'speaking';

export type CallState = {
  phase: CallPhase;
  mode: 'grok' | 'browser';
  unavailable: boolean;
};

export type LinkState = {
  url: string;
  connected: boolean;
  execute: boolean;
  platform: string | null;
  voice: boolean;
  error: string | null;
};

export type Mode = 'sandbox' | 'local';
