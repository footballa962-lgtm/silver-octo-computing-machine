import { readSpeechEvent } from '../../../shared/speech.mjs';

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: unknown) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

export function createRecognition(): Recognition | null {
  const ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!ctor) return null;
  return new ctor();
}

function speechMessage(code: string) {
  if (code === 'not-allowed') return 'Microphone permission is blocked. Allow it in the browser, or type the command.';
  if (code === 'no-speech') return 'No speech detected.';
  return 'The microphone could not start. Type the command instead.';
}

export { speechMessage };

export function startDictation(handlers: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
}) {
  const recognition = createRecognition();
  if (!recognition) return null;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  recognition.onresult = (event) => {
    const { finals, interim } = readSpeechEvent(event as never);
    if (interim) handlers.onInterim(interim);
    for (const text of finals) {
      const trimmed = text.trim();
      if (trimmed) handlers.onFinal(trimmed);
    }
  };
  recognition.onerror = (event) => {
    if (event?.error === 'aborted' || event?.error === 'no-speech') return;
    handlers.onError(speechMessage(event?.error || 'speech-error'));
  };
  try {
    recognition.start();
  } catch {
    handlers.onError(speechMessage('speech-start'));
    return null;
  }
  return {
    stop() {
      try {
        recognition.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}

export function startCommandListener(handlers: {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  isActive: () => boolean;
}) {
  const recognition = createRecognition();
  if (!recognition) return null;
  let stopped = false;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  recognition.onresult = (event) => {
    const { finals, interim } = readSpeechEvent(event as never);
    if (interim) handlers.onInterim(interim);
    for (const text of finals) {
      const trimmed = text.trim();
      if (trimmed) handlers.onFinal(trimmed);
    }
  };
  recognition.onerror = (event) => {
    const code = event?.error || 'speech-error';
    if (code === 'aborted' || code === 'no-speech') return;
    handlers.onError(speechMessage(code));
    if (code === 'not-allowed') stopped = true;
  };
  recognition.onend = () => {
    if (stopped || !handlers.isActive()) return;
    try {
      recognition.start();
    } catch {
      /* the engine restarts after onend settles */
    }
  };
  try {
    recognition.start();
  } catch {
    handlers.onError(speechMessage('speech-start'));
    return null;
  }
  return {
    stop() {
      stopped = true;
      try {
        recognition.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}

declare global {
  interface Window {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  }
}
