import {
  action,
  DidReceiveSettingsEvent,
  KeyDownEvent,
  KeyUpEvent,
  SingletonAction,
  WillAppearEvent,
  streamDeck,
} from "@elgato/streamdeck";
import { sendShortcut } from "../keyboard.js";

const logger = streamDeck.logger.createScope("KeyMacro");

export interface KeyMacroSettings {
  keyDownShortcut: string;
  keyUpShortcut: string;
  keyDownEnabled: boolean;
  keyUpEnabled: boolean;
  label: string;
}

const DEFAULT_SETTINGS: KeyMacroSettings = {
  keyDownShortcut: "",
  keyUpShortcut: "",
  keyDownEnabled: true,
  keyUpEnabled: true,
  label: "",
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

  override async onKeyDown(ev: KeyDownEvent<KeyMacroSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    logger.info(`onKeyDown shortcut="${settings.keyDownShortcut}" enabled=${settings.keyDownEnabled}`);
    await ev.action.showOk();
    if (settings.keyDownEnabled && settings.keyDownShortcut) {
      try {
        await sendShortcut(settings.keyDownShortcut);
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
        sendShortcut(settings.keyUpShortcut);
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
