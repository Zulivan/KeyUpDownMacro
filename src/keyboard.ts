import { spawn, ChildProcess } from "child_process";
import http from "http";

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
  num0: 0x60, num1: 0x61, num2: 0x62, num3: 0x63, num4: 0x64,
  num5: 0x65, num6: 0x66, num7: 0x67, num8: 0x68, num9: 0x69,
  numdecimal: 0x6E, numadd: 0x6B, numsubtract: 0x6D,
  nummultiply: 0x6A, numdivide: 0x6F,
};
for (let i = 0; i < 26; i++) VK[String.fromCharCode(97 + i)] = 0x41 + i;

// Persistent PowerShell process — compiled once, reused for every keypress
const PS_SETUP = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Diagnostics;
public class KS {
    [DllImport("user32.dll")]
    public static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [StructLayout(LayoutKind.Explicit, Size=40)]
    public struct INPUT {
        [FieldOffset(0)] public uint type;
        [FieldOffset(8)] public KEYBDINPUT ki;
    }
    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr extra; }
    public static void Send(ushort[] vks) {
        var inp = new INPUT[vks.Length * 2];
        for (int i = 0; i < vks.Length; i++) { inp[i].type=1; inp[i].ki.wVk=vks[i]; }
        for (int i = 0; i < vks.Length; i++) { inp[vks.Length+i].type=1; inp[vks.Length+i].ki.wVk=vks[vks.Length-1-i]; inp[vks.Length+i].ki.dwFlags=2; }
        SendInput((uint)inp.Length, inp, Marshal.SizeOf(typeof(INPUT)));
    }

    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint lpdwProcessId);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern IntPtr SetFocus(IntPtr hwnd);
    [DllImport("user32.dll")] static extern IntPtr GetFocus();

    public static string SendToProcess(string processName, ushort[] vks) {
        var procs = Process.GetProcessesByName(processName);
        if (procs.Length == 0) return "NOT_FOUND";
        IntPtr hwnd = procs[0].MainWindowHandle;
        if (hwnd == IntPtr.Zero) return "NO_WINDOW";

        uint targetThread = GetWindowThreadProcessId(hwnd, out _);
        uint currentThread = GetCurrentThreadId();
        AttachThreadInput(currentThread, targetThread, true);
        IntPtr prevFocus = GetFocus();
        try {
            SetFocus(hwnd);
            var inp = new INPUT[vks.Length * 2];
            for (int i = 0; i < vks.Length; i++) { inp[i].type=1; inp[i].ki.wVk=vks[i]; }
            for (int i = 0; i < vks.Length; i++) { inp[vks.Length+i].type=1; inp[vks.Length+i].ki.wVk=vks[vks.Length-1-i]; inp[vks.Length+i].ki.dwFlags=2; }
            SendInput((uint)inp.Length, inp, Marshal.SizeOf(typeof(INPUT)));
            System.Threading.Thread.Sleep(20);
        } finally {
            SetFocus(prevFocus);
            AttachThreadInput(currentThread, targetThread, false);
        }
        return "OK";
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
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    ps.stdout!.setEncoding("utf8");
    ps.stderr!.setEncoding("utf8");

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

    // Force UTF-8 output, then run setup script
    ps.stdin!.write(`[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n` + PS_SETUP + "\nWrite-Output 'READY'\n");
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

export interface WindowInfo { name: string; title: string; }

// OBS status store — keyed by action context ID
const obsStatusStore = new Map<string, string>();
export function setObsStatus(contextId: string, status: string) { obsStatusStore.set(contextId, status); }
export function getObsStatus(contextId: string) { return obsStatusStore.get(contextId) ?? "disconnected"; }

// OBS connect callback — set by obs-hotkey action
let obsConnectCallback: ((contextId: string, settings: Record<string, unknown>) => void) | null = null;
export function setObsConnectCallback(cb: typeof obsConnectCallback) { obsConnectCallback = cb; }

export function startWindowServer(port = 57432): void {
  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");

    if (req.url?.startsWith("/obs-status")) {
      const ctx = new URL(req.url, "http://x").searchParams.get("ctx") ?? "";
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ status: getObsStatus(ctx) }));
      return;
    }

    if (req.url?.startsWith("/obs-connect") && req.method === "POST") {
      let body = "";
      req.on("data", (d: Buffer) => { body += d.toString(); });
      req.on("end", () => {
        try {
          const { ctx, settings } = JSON.parse(body);
          obsConnectCallback?.(ctx, settings);
        } catch {}
        res.setHeader("Content-Type", "application/json");
        res.end("{}");
      });
      return;
    }

    res.setHeader("Content-Type", "application/json");
    const windows = await getOpenWindows();
    res.end(JSON.stringify(windows));
  });
  server.listen(port, "127.0.0.1");
}

export async function getOpenWindows(): Promise<WindowInfo[]> {
  // Use the persistent PS process — write JSON to stdout and read it back via a sentinel
  await initPs();
  if (!ps || !ready) return [];

  return new Promise((resolve) => {
    const sentinel = `WNDLIST_${Date.now()}`;
    let buf = "";

    const onData = (chunk: Buffer) => {
      buf += chunk.toString();
      const idx = buf.indexOf(sentinel);
      if (idx !== -1) {
        ps!.stdout!.off("data", onData);
        const jsonLine = buf.substring(0, idx).trim().split("\n").pop() ?? "";
        try {
          const raw = JSON.parse(jsonLine);
          const arr: Array<{ Name: string; MainWindowTitle: string }> = Array.isArray(raw) ? raw : [raw];
          const seen = new Set<string>();
          const result: WindowInfo[] = [];
          for (const p of arr) {
            if (p.Name && !seen.has(p.Name)) {
              seen.add(p.Name);
              result.push({ name: p.Name, title: p.MainWindowTitle ?? "" });
            }
          }
          result.sort((a, b) => a.name.localeCompare(b.name));
          resolve(result);
        } catch { resolve([]); }
      }
    };

    ps!.stdout!.on("data", onData);
    ps!.stdin!.write(
      `Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -ne '' } | Select-Object Name,MainWindowTitle | ConvertTo-Json -Compress\n` +
      `Write-Output '${sentinel}'\n`
    );

    setTimeout(() => { ps!.stdout!.off("data", onData); resolve([]); }, 6000);
  });
}

export async function sendShortcutToWindow(shortcut: string, processName: string): Promise<void> {
  if (!shortcut?.trim()) return;

  const codes = parseShortcut(shortcut);
  if (!codes) throw new Error(`Cannot parse shortcut: "${shortcut}"`);

  await initPs();
  if (!ps || !ready) throw new Error("PowerShell process not ready");

  const name = processName.replace(/\.exe$/i, "");
  const codesStr = codes.map(c => `0x${c.toString(16).padStart(2, "0")}`).join(", ");
  const sentinel = `WNDRESULT_${Date.now()}`;

  return new Promise((resolve) => {
    let buf = "";
    const onData = (chunk: Buffer) => {
      buf += chunk.toString();
      const idx = buf.indexOf(sentinel);
      if (idx !== -1) {
        ps!.stdout!.off("data", onData);
        const result = buf.substring(0, idx).trim().split("\n").pop()?.trim() ?? "";
        if (result === "NOT_FOUND") throw new Error(`Process "${name}" not found`);
        if (result === "NO_WINDOW") throw new Error(`Process "${name}" has no window`);
        resolve();
      }
    };
    ps!.stdout!.on("data", onData);
    ps!.stdin!.write(`$r = [KS]::SendToProcess("${name}", @(${codesStr})); Write-Output "WND:$r"; Write-Output '${sentinel}'\n`);
    setTimeout(() => { ps!.stdout!.off("data", onData); resolve(); }, 3000);
  });
}

export async function sendShortcut(shortcut: string): Promise<void> {
  if (!shortcut?.trim()) return;

  const codes = parseShortcut(shortcut);
  if (!codes) throw new Error(`Cannot parse shortcut: "${shortcut}"`);

  await initPs();

  if (!ps || !ready) throw new Error("PowerShell process not ready");

  const codesStr = codes.map(c => `0x${c.toString(16).padStart(2, "0")}`).join(", ");
  ps.stdin!.write(`[KS]::Send(@(${codesStr}))\n`);
}
