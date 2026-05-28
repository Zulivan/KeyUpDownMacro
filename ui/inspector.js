/// <reference path="./streamdeck.d.ts" />

(function () {
  "use strict";

  // ── Stream Deck WebSocket bridge ──────────────────────────────────────────
  let ws = null;
  let actionContext = null;
  let currentSettings = {};

  const params = new URLSearchParams(location.search);
  const port = params.get("port");
  const uuid = params.get("pluginUUID");
  const registerEvent = params.get("registerEvent");
  actionContext = params.get("actionInfo")
    ? JSON.parse(params.get("actionInfo")).context
    : null;

  function connect() {
    ws = new WebSocket(`ws://127.0.0.1:${port}`);

    ws.onopen = () => {
      ws.send(JSON.stringify({ event: registerEvent, uuid }));
      ws.send(JSON.stringify({ event: "getSettings", context: actionContext }));
    };

    ws.onmessage = (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.event === "didReceiveSettings") {
        currentSettings = msg.payload.settings || {};
        applySettings(currentSettings);
      }
    };
  }

  function saveSettings() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({
      event: "setSettings",
      context: actionContext,
      payload: currentSettings,
    }));
  }

  // ── Apply settings to UI ──────────────────────────────────────────────────
  function applySettings(s) {
    setInputValue("keyDownShortcut", s.keyDownShortcut || "");
    setInputValue("keyUpShortcut", s.keyUpShortcut || "");
    setInputValue("label", s.label || "");
    document.getElementById("keyDownEnabled").checked = s.keyDownEnabled !== false;
    document.getElementById("keyUpEnabled").checked = s.keyUpEnabled !== false;
  }

  function setInputValue(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = value;
    // Toggle clear button visibility
    const clearBtn = el.parentElement?.querySelector(".clear-btn");
    if (clearBtn) clearBtn.style.display = value ? "block" : "none";
  }

  // ── Shortcut recorder logic ───────────────────────────────────────────────
  const KEY_MAP = {
    Control: "Ctrl", Shift: "Shift", Alt: "Alt",
    Meta: "Win",
    Enter: "Enter", Escape: "Esc", Tab: "Tab", Backspace: "Backspace",
    Delete: "Delete", Insert: "Insert", Home: "Home", End: "End",
    PageUp: "PageUp", PageDown: "PageDown",
    ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right",
    " ": "Space",
  };

  const MODIFIERS = new Set(["Control", "Shift", "Alt", "Meta"]);

  let activeRecorder = null;

  function startRecording(inputEl) {
    if (activeRecorder && activeRecorder !== inputEl) stopRecording(activeRecorder);
    activeRecorder = inputEl;
    inputEl.classList.add("recording");
    inputEl.placeholder = "Press your shortcut now…";
  }

  function stopRecording(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove("recording");
    inputEl.placeholder = "Click here then press your shortcut";
    if (activeRecorder === inputEl) activeRecorder = null;
  }

  function buildShortcut(e) {
    const parts = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.shiftKey) parts.push("Shift");
    if (e.altKey) parts.push("Alt");

    const key = e.key;
    if (!MODIFIERS.has(key)) {
      const mapped = KEY_MAP[key];
      if (mapped) {
        parts.push(mapped);
      } else if (key.startsWith("F") && !isNaN(parseInt(key.slice(1)))) {
        parts.push(key); // F1-F24
      } else if (key.length === 1) {
        parts.push(key.toUpperCase());
      }
    }

    return parts.length > 1 || (parts.length === 1 && !MODIFIERS.has(e.key))
      ? parts.join("+")
      : null;
  }

  // ── Wire up shortcut recorders ────────────────────────────────────────────
  ["keyDownShortcut", "keyUpShortcut"].forEach((id) => {
    const input = document.getElementById(id);
    if (!input) return;

    input.addEventListener("focus", () => startRecording(input));
    input.addEventListener("blur", () => stopRecording(input));

    input.addEventListener("keydown", (e) => {
      if (activeRecorder !== input) return;
      e.preventDefault();
      e.stopPropagation();

      const shortcut = buildShortcut(e);
      if (shortcut) {
        input.value = shortcut;
        currentSettings[id] = shortcut;

        // show clear btn
        const clearBtn = input.parentElement?.querySelector(".clear-btn");
        if (clearBtn) clearBtn.style.display = "block";

        saveSettings();
        stopRecording(input);
        input.blur();
      }
    });
  });

  // ── Clear buttons ─────────────────────────────────────────────────────────
  document.querySelectorAll(".clear-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const input = document.getElementById(targetId);
      if (!input) return;
      input.value = "";
      btn.style.display = "none";
      currentSettings[targetId] = "";
      saveSettings();
    });
  });

  // ── Toggles ───────────────────────────────────────────────────────────────
  ["keyDownEnabled", "keyUpEnabled"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", () => {
      currentSettings[id] = el.checked;
      saveSettings();
    });
  });

  // ── Label ─────────────────────────────────────────────────────────────────
  const labelInput = document.getElementById("label");
  if (labelInput) {
    let debounceTimer;
    labelInput.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        currentSettings.label = labelInput.value.trim();
        saveSettings();
      }, 400);
    });
  }

  // ── Init ──────────────────────────────────────────────────────────────────
  connect();
})();
