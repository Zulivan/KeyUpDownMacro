import { streamDeck } from "@elgato/streamdeck";
import { KeyMacroAction } from "./actions/key-macro.js";
import { UpDownLogicAction } from "./actions/updown-logic.js";
import { ObsHotkeyAction, ObsHotkeySettings } from "./actions/obs-hotkey.js";
import { warmupKeyboard, startWindowServer, setObsConnectCallback } from "./keyboard.js";

const obsAction = new ObsHotkeyAction();
streamDeck.actions.registerAction(new KeyMacroAction());
streamDeck.actions.registerAction(new UpDownLogicAction());
streamDeck.actions.registerAction(obsAction);

setObsConnectCallback((contextId, settings) => {
  obsAction.connectFromHttp(contextId, settings as ObsHotkeySettings);
});

streamDeck.connect()
  .then(() => obsAction.initAllFromRegistry())
  .catch((err) => {
    console.error("[plugin] connect() failed:", err.message);
    process.exit(1);
  });

warmupKeyboard();
startWindowServer();
