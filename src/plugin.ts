import { streamDeck } from "@elgato/streamdeck";
import { KeyMacroAction } from "./actions/key-macro.js";
import { UpDownLogicAction } from "./actions/updown-logic.js";
import { warmupKeyboard } from "./keyboard.js";

streamDeck.actions.registerAction(new KeyMacroAction());
streamDeck.actions.registerAction(new UpDownLogicAction());

streamDeck.connect().catch((err) => {
  console.error("[plugin] connect() failed:", err.message);
  process.exit(1);
});

warmupKeyboard();
