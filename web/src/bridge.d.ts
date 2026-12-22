export type HotkeyState = {
  requested: string;
  active: string | null;
  fallback: boolean;
  note: string | null;
  ok?: boolean;
};

export type DesktopState = {
  isDesktop: boolean;
  platform: string;
  overlayVisible: boolean;
  hotkey: HotkeyState;
};

declare global {
  interface Window {
    deckhand?: {
      isDesktop: true;
      getState: () => Promise<DesktopState>;
      setHotkey: (accelerator: string) => Promise<HotkeyState>;
      setOverlayVisible: (visible: boolean) => Promise<boolean>;
      setCallLive: (live: boolean) => void;
      onStartCall: (cb: () => void) => () => void;
      onOpenSettings: (cb: () => void) => () => void;
      onOverlayVisible: (cb: (visible: boolean) => void) => () => void;
    };
  }
}

export {};
