import {
  action,
  DidReceiveSettingsEvent,
  KeyAction,
  KeyDownEvent,
  KeyUpEvent,
  SingletonAction,
  WillAppearEvent,
  streamDeck,
} from "@elgato/streamdeck";
import { exec } from "child_process";

const logger = streamDeck.logger.createScope("UpDownLogic");

export interface UpDownLogicSettings {
  keyDownCommand: string;
  keyUpCommand: string;
  keyDownEnabled: boolean;
  keyUpEnabled: boolean;
  label: string;
}

const DEFAULT_SETTINGS: UpDownLogicSettings = {
  keyDownCommand: "",
  keyUpCommand: "",
  keyDownEnabled: true,
  keyUpEnabled: true,
  label: "",
};

function runCommand(command: string): Promise<void> {
  return new Promise((resolve, reject) => {
    exec(command, { shell: "powershell.exe" }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

@action({ UUID: "com.keyupdown.macro.updown-logic" })
export class UpDownLogicAction extends SingletonAction<UpDownLogicSettings> {
  override async onWillAppear(ev: WillAppearEvent<UpDownLogicSettings>): Promise<void> {
    const raw = ev.payload.settings as Partial<UpDownLogicSettings>;
    logger.info(`onWillAppear payload=${JSON.stringify(raw)}`);
    const settings = { ...DEFAULT_SETTINGS, ...raw };
    if (!raw.keyDownCommand && !raw.keyUpCommand) {
      await ev.action.setSettings(settings as any);
    }
    await (ev.action as KeyAction).setState(0);
    const title = settings.label || this.buildTitle(settings);
    await ev.action.setTitle(title);
  }

  override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<UpDownLogicSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    const title = settings.label || this.buildTitle(settings);
    await ev.action.setTitle(title);
  }

  override async onKeyDown(ev: KeyDownEvent<UpDownLogicSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    logger.info(`onKeyDown command="${settings.keyDownCommand}" enabled=${settings.keyDownEnabled}`);
    await (ev.action as KeyAction).setState(1);
    if (settings.keyDownEnabled && settings.keyDownCommand) {
      try {
        await runCommand(settings.keyDownCommand);
        logger.info("onKeyDown command executed OK");
      } catch (err: any) {
        logger.error(`onKeyDown: ${err.message}`);
      }
    }
  }

  override async onKeyUp(ev: KeyUpEvent<UpDownLogicSettings>): Promise<void> {
    const settings = { ...DEFAULT_SETTINGS, ...ev.payload.settings };
    logger.info(`onKeyUp command="${settings.keyUpCommand}" enabled=${settings.keyUpEnabled}`);
    await (ev.action as KeyAction).setState(0);
    if (settings.keyUpEnabled && settings.keyUpCommand) {
      try {
        await runCommand(settings.keyUpCommand);
        logger.info("onKeyUp command executed OK");
      } catch (err: any) {
        logger.error(`onKeyUp: ${err.message}`);
      }
    }
  }

  buildTitle(settings: UpDownLogicSettings): string {
    const down = settings.keyDownEnabled && settings.keyDownCommand
      ? `↓ ${settings.keyDownCommand.split(/[\\/]/).pop()}`
      : "";
    const up = settings.keyUpEnabled && settings.keyUpCommand
      ? `↑ ${settings.keyUpCommand.split(/[\\/]/).pop()}`
      : "";
    return [down, up].filter(Boolean).join("\n") || "UpDown Logic";
  }
}
