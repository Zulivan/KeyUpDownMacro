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
import { sendShortcut, sendShortcutToWindow, getOpenWindows } from "../keyboard.js";

const logger = streamDeck.logger.createScope("KeyMacro");

export interface KeyMacroSettings {
  keyDownShortcut: string;
  keyUpShortcut: string;
  keyDownEnabled: boolean;
  keyUpEnabled: boolean;
  label: string;
  targetWindow: string;
}

const DEFAULT_SETTINGS: KeyMacroSettings = {
  keyDownShortcut: "",
  keyUpShortcut: "",
  keyDownEnabled: true,
  keyUpEnabled: true,
  label: "",
  targetWindow: "",
};

@action({ UUID: "com.keyupdown.macro.key-macro" })
export class KeyMacroAction extends SingletonAction<KeyMacroSettings> {
  override async onWillAppear(ev: WillAppearEvent<KeyMacroSettings>): Promise<void> {
    const raw = ev.payload.settings as Partial<KeyMacroSettings>;
    logger.info(`onWillAppear payload=${JSON.stringify(raw)}`);
    const settings = { ...DEFAULT_SETTINGS, ...raw };
    // Only write back if no shortcuts are saved yet (first-time setup)
    if (!raw.keyDownShortcut && !raw.keyUpShortcut) {
      await ev.action.setSettings(settings as any);
    }
    const title = settings.label || this.buildTitle(settings);
    await ev.action.setTitle(title);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<KeyMacroSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    const title = settings.label || this.buildTitle(settings);
    await ev.action.setTitle(title);
  }

  override async onSendToPlugin(ev: SendToPluginEvent<Record<string, unknown>, KeyMacroSettings>): Promise<void> {
    logger.info(`onSendToPlugin payload=${JSON.stringify(ev.payload)}`);
    if ((ev.payload as any).type === "getWindows") {
      const windows = await getOpenWindows();
      logger.info(`getOpenWindows result: ${JSON.stringify(windows)}`);
      await (ev.action as any).sendToPropertyInspector({ type: "windowList", windows });
    }
  }

  override async onKeyDown(ev: KeyDownEvent<KeyMacroSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    logger.info(`onKeyDown shortcut="${settings.keyDownShortcut}" enabled=${settings.keyDownEnabled} targetWindow="${settings.targetWindow}"`);
    await ev.action.showOk();
    if (settings.keyDownEnabled && settings.keyDownShortcut) {
      try {
        if (settings.targetWindow) {
          await sendShortcutToWindow(settings.keyDownShortcut, settings.targetWindow);
          logger.info(`onKeyDown sent to window "${settings.targetWindow}" OK`);
        } else {
          await sendShortcut(settings.keyDownShortcut);
        }
        logger.info("onKeyDown shortcut sent OK");
      } catch (err: any) {
        logger.error(`onKeyDown: ${err.message}`);
      }
    }
  }

  override async onKeyUp(ev: KeyUpEvent<KeyMacroSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    logger.info(`onKeyUp shortcut="${settings.keyUpShortcut}" enabled=${settings.keyUpEnabled}`);
    if (settings.keyUpEnabled && settings.keyUpShortcut) {
      try {
        if (settings.targetWindow) {
          await sendShortcutToWindow(settings.keyUpShortcut, settings.targetWindow);
        } else {
          sendShortcut(settings.keyUpShortcut);
        }
        logger.info("onKeyUp shortcut sent OK");
      } catch (err: any) {
        logger.error(`onKeyUp: ${err.message}`);
      }
    }
  }

  buildTitle(settings: KeyMacroSettings): string {
    const down = settings.keyDownEnabled && settings.keyDownShortcut
      ? `↓ ${settings.keyDownShortcut}`
      : "";
    const up = settings.keyUpEnabled && settings.keyUpShortcut
      ? `↑ ${settings.keyUpShortcut}`
      : "";
    return [down, up].filter(Boolean).join("\n") || "Key Macro";
  }
}
