import { createHash } from "crypto";

const OP_HELLO = 0;
const OP_IDENTIFY = 1;
const OP_IDENTIFIED = 2;
const OP_REQUEST = 6;

export type ObsConnectionStatus = "disconnected" | "connecting" | "connected" | "error";

type RequestResolver = { resolve: (v: unknown) => void; reject: (e: Error) => void };

export class ObsWebSocket {
  private ws: WebSocket | null = null;
  private _status: ObsConnectionStatus = "disconnected";
  private pendingRequests = new Map<string, RequestResolver>();
  private reqCounter = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private currentHost: string;
  private currentPort: number;
  private currentPassword: string;

  onStatusChange?: (s: ObsConnectionStatus) => void;

  constructor(host: string, port: number, password: string) {
    this.currentHost = host;
    this.currentPort = port;
    this.currentPassword = password;
  }

  get status() { return this._status; }

  connect() {
    if (this.destroyed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;

    this.setStatus("connecting");
    const ws = new WebSocket(`ws://${this.currentHost}:${this.currentPort}`);
    this.ws = ws;

    ws.onmessage = (ev) => {
      try { this.handleMessage(JSON.parse(ev.data as string)); } catch { /* ignore */ }
    };
    ws.onerror = () => { this.setStatus("error"); };
    ws.onclose = () => {
      this.ws = null;
      if (!this.destroyed) {
        this.setStatus("disconnected");
        this.reconnectTimer = setTimeout(() => this.connect(), 5000);
      }
    };
  }

  // Update config and reconnect if anything changed
  reconfigure(host: string, port: number, password: string) {
    if (this.currentHost === host && this.currentPort === port && this.currentPassword === password) return;
    this.currentHost = host;
    this.currentPort = port;
    this.currentPassword = password;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    this.ws?.close();
    this.ws = null;
    this.connect();
  }

  private handleMessage(msg: { op: number; d: Record<string, unknown> }) {
    if (msg.op === OP_HELLO) {
      const auth = msg.d.authentication as { challenge: string; salt: string } | undefined;
      const identify: Record<string, unknown> = { rpcVersion: 1, eventSubscriptions: 0 };
      if (auth) identify.authentication = this.computeAuth(auth.challenge, auth.salt);
      this.ws!.send(JSON.stringify({ op: OP_IDENTIFY, d: identify }));
    } else if (msg.op === OP_IDENTIFIED) {
      this.setStatus("connected");
    } else if (msg.op === 7) {
      const d = msg.d as { requestId: string; requestStatus: { result: boolean; code: number; comment?: string } };
      const pending = this.pendingRequests.get(d.requestId);
      if (pending) {
        this.pendingRequests.delete(d.requestId);
        if (d.requestStatus.result) pending.resolve(d);
        else pending.reject(new Error(`OBS ${d.requestStatus.code}: ${d.requestStatus.comment ?? ""}`));
      }
    }
  }

  private computeAuth(challenge: string, salt: string): string {
    const secret = createHash("sha256").update(this.currentPassword + salt).digest("base64");
    return createHash("sha256").update(secret + challenge).digest("base64");
  }

  async sendRequest(requestType: string, requestData?: Record<string, unknown>): Promise<unknown> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) throw new Error("OBS WebSocket not connected");
    const requestId = `req-${++this.reqCounter}`;
    return new Promise((resolve, reject) => {
      this.pendingRequests.set(requestId, { resolve, reject });
      this.ws!.send(JSON.stringify({ op: OP_REQUEST, d: { requestType, requestId, ...(requestData ? { requestData } : {}) } }));
      setTimeout(() => { if (this.pendingRequests.delete(requestId)) reject(new Error("OBS request timed out")); }, 5000);
    });
  }

  private setStatus(s: ObsConnectionStatus) {
    if (this._status !== s) { this._status = s; this.onStatusChange?.(s); }
  }

  destroy() {
    this.destroyed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }
}
