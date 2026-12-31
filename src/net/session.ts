import { Peer, type DataConnection } from "peerjs";
import { encodeNetMessage, parseNetMessage, peerIdFor, type NetMessage } from "./protocol";

const ICE: RTCConfiguration = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
};

export type NetStatus = "idle" | "waiting" | "connected" | "disconnected" | "error";

export class NetSession {
  code = "";
  status: NetStatus = "idle";
  detail = "";
  connected = false;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private snapConn: DataConnection | null = null;
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private onData: (msg: NetMessage) => void = () => {};
  private onChange: () => void = () => {};

  setHandlers(onData: (msg: NetMessage) => void, onChange: () => void): void {
    this.onData = onData;
    this.onChange = onChange;
  }

  async host(code: string): Promise<{ ok: boolean; detail: string }> {
    this.close();
    this.code = code;
    this.status = "waiting";
    this.detail = "Waiting for partner…";
    this.emit();
    try {
      const peer = new Peer(peerIdFor(code), { config: ICE, debug: 0 });
      this.peer = peer;
      await this.waitOpen(peer);
      peer.on("connection", (conn) => {
        if (conn.label === "snap") this.bindSnap(conn);
        else this.bindConn(conn);
      });
      peer.on("error", (err) => this.fail(err.message || "Room signal failed"));
      peer.on("disconnected", () => {
        if (!this.connected) this.fail("Signaling broker disconnected");
      });
      return { ok: true, detail: this.detail };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not open the room";
      this.fail(message);
      return { ok: false, detail: message };
    }
  }

  async join(code: string): Promise<{ ok: boolean; detail: string }> {
    this.close();
    this.code = code;
    this.status = "waiting";
    this.detail = "Joining room…";
    this.emit();
    try {
      const peer = new Peer({ config: ICE, debug: 0 });
      this.peer = peer;
      await this.waitOpen(peer);
      const conn = peer.connect(peerIdFor(code), { reliable: true });
      this.bindConn(conn);
      const snap = peer.connect(peerIdFor(code), { reliable: false, label: "snap" });
      this.bindSnap(snap);
      peer.on("error", (err) => this.fail(err.message || "Could not join"));
      return { ok: true, detail: this.detail };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not join the room";
      this.fail(message);
      return { ok: false, detail: message };
    }
  }

  send(msg: NetMessage): void {
    const raw = encodeNetMessage(msg);
    if (msg.t === "snap" && this.snapConn?.open) {
      this.snapConn.send(raw);
      return;
    }
    if (this.conn?.open) this.conn.send(raw);
    if (this.channel && this.channel.readyState === "open") this.channel.send(raw);
  }

  close(): void {
    this.connected = false;
    this.conn?.close();
    this.conn = null;
    this.snapConn?.close();
    this.snapConn = null;
    this.channel?.close();
    this.channel = null;
    this.pc?.close();
    this.pc = null;
    this.peer?.destroy();
    this.peer = null;
    if (this.status !== "idle") {
      this.status = "idle";
      this.detail = "";
      this.emit();
    }
  }

  async createOffer(): Promise<string> {
    this.dropPeerOnly();
    this.pc?.close();
    const pc = new RTCPeerConnection(ICE);
    this.pc = pc;
    const channel = pc.createDataChannel("vexbram");
    this.bindChannel(channel);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitIce(pc);
    this.status = "waiting";
    this.detail = "Offer ready. Send it to your partner.";
    this.emit();
    return JSON.stringify(pc.localDescription);
  }

  async acceptOffer(sdp: string): Promise<string> {
    this.dropPeerOnly();
    this.pc?.close();
    const pc = new RTCPeerConnection(ICE);
    this.pc = pc;
    pc.ondatachannel = (ev) => this.bindChannel(ev.channel);
    await pc.setRemoteDescription(JSON.parse(sdp) as RTCSessionDescriptionInit);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitIce(pc);
    this.status = "waiting";
    this.detail = "Answer ready. Send it back to the host.";
    this.emit();
    return JSON.stringify(pc.localDescription);
  }

  async acceptAnswer(sdp: string): Promise<void> {
    if (!this.pc) throw new Error("Create an offer first");
    await this.pc.setRemoteDescription(JSON.parse(sdp) as RTCSessionDescriptionInit);
    this.detail = "Answer applied. Waiting for the data channel…";
    this.emit();
  }

  private dropPeerOnly(): void {
    this.conn?.close();
    this.conn = null;
    this.peer?.destroy();
    this.peer = null;
  }

  private bindSnap(conn: DataConnection): void {
    this.snapConn = conn;
    conn.on("data", (data) => this.ingest(data));
  }

  private bindConn(conn: DataConnection): void {
    this.conn = conn;
    conn.on("data", (data) => this.ingest(data));
    conn.on("open", () => {
      this.markConnected("Partner connected as Bram!");
      this.send({ t: "hello", name: "Bram" });
    });
    conn.on("close", () => this.markLost());
    conn.on("error", () => this.markLost());
  }

  private bindChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onmessage = (ev) => this.ingest(ev.data);
    channel.onopen = () => this.markConnected("Partner connected as Bram!");
    channel.onclose = () => this.markLost();
  }

  private ingest(data: unknown): void {
    const raw = typeof data === "string" ? data : "";
    if (!raw) return;
    const msg = parseNetMessage(raw);
    if (msg) this.onData(msg);
  }

  private markConnected(detail: string): void {
    this.connected = true;
    this.status = "connected";
    this.detail = detail;
    this.emit();
  }

  private markLost(): void {
    if (!this.connected && this.status === "error") return;
    this.connected = false;
    this.status = "disconnected";
    this.detail = "Partner lost. The AI takes the ward.";
    this.emit();
  }

  private fail(detail: string): void {
    this.connected = false;
    this.status = "error";
    this.detail = detail;
    this.emit();
  }

  private emit(): void {
    this.onChange();
  }

  private waitOpen(peer: Peer): Promise<void> {
    if (peer.open) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Signaling broker timed out")), 8000);
      peer.once("open", () => {
        window.clearTimeout(timer);
        resolve();
      });
      peer.once("error", (err) => {
        window.clearTimeout(timer);
        reject(err instanceof Error ? err : new Error("Peer error"));
      });
    });
  }

  private waitIce(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => resolve(), 2500);
      const done = () => {
        if (pc.iceGatheringState !== "complete") return;
        window.clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", done);
        resolve();
      };
      pc.addEventListener("icegatheringstatechange", done);
    });
  }
}
