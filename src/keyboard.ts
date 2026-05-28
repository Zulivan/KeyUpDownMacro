import { spawn, ChildProcess } from "child_process";

// Virtual key codes
const VK: Record<string, number> = {
  shift: 0x10, ctrl: 0x11, control: 0x11, alt: 0x12,
  enter: 0x0D, return: 0x0D, esc: 0x1B, escape: 0x1B,
  tab: 0x09, space: 0x20, backspace: 0x08, bs: 0x08,
  delete: 0x2E, del: 0x2E, insert: 0x2D, ins: 0x2D,
  home: 0x24, end: 0x23, pageup: 0x21, pgup: 0x21,
  pagedown: 0x22, pgdn: 0x22,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27,
  f1: 0x70, f2: 0x71, f3: 0x72, f4: 0x73,
  f5: 0x74, f6: 0x75, f7: 0x76, f8: 0x77,
  f9: 0x78, f10: 0x79, f11: 0x7A, f12: 0x7B,
  f13: 0x7C, f14: 0x7D, f15: 0x7E, f16: 0x7F,
  f17: 0x80, f18: 0x81, f19: 0x82, f20: 0x83,
  "0": 0x30, "1": 0x31, "2": 0x32, "3": 0x33, "4": 0x34,
  "5": 0x35, "6": 0x36, "7": 0x37, "8": 0x38, "9": 0x39,
};
for (let i = 0; i < 26; i++) VK[String.fromCharCode(97 + i)] = 0x41 + i;

// Persistent PowerShell process — compiled once, reused for every keypress
const PS_SETUP = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class KS {
    [DllImport("user32.dll")]
    public static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [StructLayout(LayoutKind.Sequential)]
    public struct INPUT { public uint type; public KEYBDINPUT ki; public long _p; }
    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr extra; }
    public static void Send(ushort[] vks) {
        var inp = new INPUT[vks.Length * 2];
        for (int i = 0; i < vks.Length; i++) { inp[i].type=1; inp[i].ki.wVk=vks[i]; }
        for (int i = 0; i < vks.Length; i++) { inp[vks.Length+i].type=1; inp[vks.Length+i].ki.wVk=vks[vks.Length-1-i]; inp[vks.Length+i].ki.dwFlags=2; }
        SendInput((uint)inp.Length, inp, System.Runtime.InteropServices.Marshal.SizeOf(typeof(INPUT)));
    }
}
"@
`;

let ps: ChildProcess | null = null;
let ready = false;
let initPromise: Promise<void> | null = null;

function initPs(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = new Promise<void>((resolve, reject) => {
    ps = spawn("powershell.exe", ["-NonInteractive", "-NoProfile", "-Command", "-"], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let buf = "";
    ps.stdout!.on("data", (chunk: Buffer) => {
      buf += chunk.toString();
      if (buf.includes("READY")) {
        ready = true;
        resolve();
      }
    });

    ps.stderr!.on("data", (chunk: Buffer) => {
      // stderr from powershell — can be ignored unless debugging
      void chunk;
    });

    ps.on("error", reject);

    ps.on("exit", () => {
      ps = null;
      ready = false;
      initPromise = null;
    });

    // Send setup script, then signal ready
    ps.stdin!.write(PS_SETUP + "\nWrite-Output 'READY'\n");
  });

  return initPromise;
}

// Call at plugin startup to pre-warm the process
export function warmupKeyboard(): void {
  initPs().catch(() => {}); // fire and forget
}

function parseShortcut(shortcut: string): number[] | null {
  const parts = shortcut.split("+").map(p => p.trim().toLowerCase());
  const codes: number[] = [];
  for (const part of parts) {
    const vk = VK[part];
    if (vk === undefined) return null;
    codes.push(vk);
  }
  return codes.length > 0 ? codes : null;
}

export async function sendShortcut(shortcut: string): Promise<void> {
  if (!shortcut?.trim()) return;

  const codes = parseShortcut(shortcut);
  if (!codes) throw new Error(`Cannot parse shortcut: "${shortcut}"`);

  await initPs();

  if (!ps || !ready) throw new Error("PowerShell process not ready");

  const codesStr = codes.map(c => `0x${c.toString(16).padStart(2, "0")}`).join(", ");
  ps.stdin!.write(`[KS]::Send(@(${codesStr}))\n`);
  // SendInput is near-instant — no need to await a response
}
