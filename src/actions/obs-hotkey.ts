import {
  action,
  DidReceiveSettingsEvent,
  KeyDownEvent,
  KeyUpEvent,
  SendToPluginEvent,
  SingletonAction,
  WillAppearEvent,
  streamDeck,
} from "@elgato/streamdeck";

export interface ObsRegistry {
  obsRegistry?: Record<string, ObsHotkeySettings>;
}
import { ObsWebSocket } from "../obs-websocket.js";
import { setObsStatus, setObsConnectCallback } from "../keyboard.js";

const logger = streamDeck.logger.createScope("ObsHotkey");

export interface ObsHotkeySettings {
  obsHost: string;
  obsPort: number;
  obsPassword: string;
  keyDownShortcut: string;
  keyDownEnabled: boolean;
  keyUpShortcut: string;
  keyUpEnabled: boolean;
  label: string;
}

const DEFAULT_SETTINGS: ObsHotkeySettings = {
  obsHost: "localhost",
  obsPort: 4455,
  obsPassword: "",
  keyDownShortcut: "",
  keyDownEnabled: true,
  keyUpShortcut: "",
  keyUpEnabled: true,
  label: "",
};

const OBS_KEY_MAP: Record<string, string> = {
  space: "OBS_KEY_SPACE", enter: "OBS_KEY_RETURN", return: "OBS_KEY_RETURN",
  esc: "OBS_KEY_ESCAPE", escape: "OBS_KEY_ESCAPE", tab: "OBS_KEY_TAB",
  backspace: "OBS_KEY_BACKSPACE", delete: "OBS_KEY_DELETE", del: "OBS_KEY_DELETE",
  insert: "OBS_KEY_INSERT", ins: "OBS_KEY_INSERT",
  home: "OBS_KEY_HOME", end: "OBS_KEY_END",
  pageup: "OBS_KEY_PAGEUP", pgup: "OBS_KEY_PAGEUP",
  pagedown: "OBS_KEY_PAGEDOWN", pgdn: "OBS_KEY_PAGEDOWN",
  up: "OBS_KEY_UP", down: "OBS_KEY_DOWN", left: "OBS_KEY_LEFT", right: "OBS_KEY_RIGHT",
  num0: "OBS_KEY_NUM0", num1: "OBS_KEY_NUM1", num2: "OBS_KEY_NUM2",
  num3: "OBS_KEY_NUM3", num4: "OBS_KEY_NUM4", num5: "OBS_KEY_NUM5",
  num6: "OBS_KEY_NUM6", num7: "OBS_KEY_NUM7", num8: "OBS_KEY_NUM8", num9: "OBS_KEY_NUM9",
  numdecimal: "OBS_KEY_NUMPERIOD", numadd: "OBS_KEY_NUMPLUS",
  numsubtract: "OBS_KEY_NUMMINUS", nummultiply: "OBS_KEY_NUMASTERISK",
  numdivide: "OBS_KEY_NUMSLASH",
};
for (let i = 1; i <= 24; i++) OBS_KEY_MAP[`f${i}`] = `OBS_KEY_F${i}`;
for (let i = 0; i <= 9; i++) OBS_KEY_MAP[`${i}`] = `OBS_KEY_${i}`;
for (let i = 0; i < 26; i++) OBS_KEY_MAP[String.fromCharCode(97 + i)] = `OBS_KEY_${String.fromCharCode(65 + i)}`;

function parseToObsShortcut(shortcut: string) {
  const parts = shortcut.split("+").map(p => p.trim().toLowerCase());
  let shift = false, control = false, alt = false, keyId: string | null = null;
  for (const part of parts) {
    if (part === "ctrl" || part === "control") { control = true; continue; }
    if (part === "shift") { shift = true; continue; }
    if (part === "alt") { alt = true; continue; }
    keyId = OBS_KEY_MAP[part] ?? null;
    if (!keyId) return null;
  }
  return keyId ? { keyId, shift, control, alt } : null;
}

@action({ UUID: "com.keyupdown.macro.obs-hotkey" })
export class ObsHotkeyAction extends SingletonAction<ObsHotkeySettings> {
  // One connection per action button (keyed by action context ID)
  private connections = new Map<string, ObsWebSocket>();

  private getConn(id: string, settings: ObsHotkeySettings): ObsWebSocket {
    let conn = this.connections.get(id);
    if (!conn) {
      conn = new ObsWebSocket(settings.obsHost, settings.obsPort, settings.obsPassword);
      conn.onStatusChange = (s) => { setObsStatus(id, s); };
      this.connections.set(id, conn);
      conn.connect();
    } else {
      conn.onStatusChange = (s) => { setObsStatus(id, s); };
      conn.reconfigure(settings.obsHost, settings.obsPort, settings.obsPassword);
    }
    setObsStatus(id, conn.status);
    return conn;
  }

  connectFromHttp(contextId: string, settings: ObsHotkeySettings): void {
    this.getConn(contextId, { ...DEFAULT_SETTINGS, ...settings });
  }

  private async saveToRegistry(contextId: string, settings: ObsHotkeySettings): Promise<void> {
    const global = await streamDeck.settings.getGlobalSettings<ObsRegistry>();
    const registry = global.obsRegistry ?? {};
    registry[contextId] = settings;
    await streamDeck.settings.setGlobalSettings<ObsRegistry>({ ...global, obsRegistry: registry });
  }

  async initAllFromRegistry(): Promise<void> {
    const global = await streamDeck.settings.getGlobalSettings<ObsRegistry>();
    const registry = global.obsRegistry ?? {};
    for (const [contextId, settings] of Object.entries(registry)) {
      this.getConn(contextId, { ...DEFAULT_SETTINGS, ...settings });
    }
  }

  override async onWillAppear(ev: WillAppearEvent<ObsHotkeySettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings as Partial<ObsHotkeySettings> };
    await ev.action.setTitle(settings.label || this.buildTitle(settings));
    this.getConn(ev.action.id, settings);
    this.saveToRegistry(ev.action.id, settings);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<ObsHotkeySettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    await ev.action.setTitle(settings.label || this.buildTitle(settings));
    this.getConn(ev.action.id, settings);
    this.saveToRegistry(ev.action.id, settings);
    const conn = this.connections.get(ev.action.id);
    if (conn) this.pushStatus(conn.status);
  }

  override async onSendToPlugin(ev: SendToPluginEvent<Record<string, unknown>, ObsHotkeySettings>): Promise<void> {
    if (ev.payload.type === "connect") {
      const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings as Partial<ObsHotkeySettings> };
      const conn = this.getConn(ev.action.id, settings);
      this.pushStatus(conn.status);
    } else if (ev.payload.type === "getStatus") {
      const conn = this.connections.get(ev.action.id);
      this.pushStatus(conn?.status ?? "disconnected");
    }
  }

  override async onKeyDown(ev: KeyDownEvent<ObsHotkeySettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    if (!settings.keyDownEnabled || !settings.keyDownShortcut) return;
    await ev.action.showOk();
    const parsed = parseToObsShortcut(settings.keyDownShortcut);
    if (!parsed) { logger.error(`Cannot parse: "${settings.keyDownShortcut}"`); await ev.action.showAlert(); return; }
    try {
      const conn = this.getConn(ev.action.id, settings);
      await conn.sendRequest("TriggerHotkeyByKeySequence", {
        keyId: parsed.keyId,
        keyModifiers: { shift: parsed.shift, control: parsed.control, alt: parsed.alt, command: false },
      });
    } catch (err: any) {
      logger.error(`keyDown: ${err.message}`);
      await ev.action.showAlert();
    }
  }

  override async onKeyUp(ev: KeyUpEvent<ObsHotkeySettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    if (!settings.keyUpEnabled || !settings.keyUpShortcut) return;
    const parsed = parseToObsShortcut(settings.keyUpShortcut);
    if (!parsed) return;
    try {
      const conn = this.getConn(ev.action.id, settings);
      await conn.sendRequest("TriggerHotkeyByKeySequence", {
        keyId: parsed.keyId,
        keyModifiers: { shift: parsed.shift, control: parsed.control, alt: parsed.alt, command: false },
      });
    } catch (err: any) {
      logger.error(`keyUp: ${err.message}`);
    }
  }

  buildTitle(settings: ObsHotkeySettings): string {
    const down = settings.keyDownEnabled && settings.keyDownShortcut ? `↓ ${settings.keyDownShortcut}` : "";
    const up = settings.keyUpEnabled && settings.keyUpShortcut ? `↑ ${settings.keyUpShortcut}` : "";
    return [down, up].filter(Boolean).join("\n") || "OBS";
  }
}
