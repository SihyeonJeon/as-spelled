// One Sign-Speak real-time session over WebRTC. The server mints and opens the call; this page only holds sealed tickets.
export type ServerEvent = { type: string; [k: string]: any };
export type Opened = { sessionSeconds: number; models: { signing: string; interim: string; speech: string } };
export class ApiProblem extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

async function post(path: string, body: unknown): Promise<Response> {
  let r: Response;
  try { r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new ApiProblem('offline'); }
  if (!r.ok) throw new ApiProblem((await r.json().catch(() => ({}))).error ?? 'service_error');
  return r;
}

/**
 * While the picture is still, Chrome sends little and lowers its estimate of the connection, so the first signs after a pause went out at
 * 9 to 14 frames a second and a smaller size. A floor and a starting rate (kbit/s) in the answer keep full frames ready.
 */
export function steadyVideo(sdp: string): string {
  const rates = 'x-google-min-bitrate=800;x-google-start-bitrate=1500';
  const at = sdp.indexOf('m=video');
  if (at < 0) return sdp;
  const next = sdp.indexOf('\nm=', at), end = next < 0 ? sdp.length : next + 1;
  const video = sdp.slice(at, end).replace(/a=rtpmap:(\d+) (?:VP8|VP9|H264|AV1)\/90000\r?\n/g, (line, id) => (sdp.slice(at, end).includes(`a=fmtp:${id} `) ? line : `${line}a=fmtp:${id} ${rates}\r\n`))
    .replace(/(a=fmtp:\d+ (?!apt=|x-google)[^\r\n]*)/g, `$1;${rates}`);
  return sdp.slice(0, at) + video + sdp.slice(end);
}

/**
 * The answer lists the service's own private addresses first. No relay will connect to them, and when one refuses over TCP or TLS, Firefox gives
 * up the whole relay and never tries the public addresses; with UDP blocked, nothing is left (27 December 2026). So they are taken out.
 */
export const publicOnly = (sdp: string): string => sdp.replace(/^a=candidate:\S+ \d+ \S+ \d+ (?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)[\d.]+ .*(?:\r?\n|$)/gm, '');

/**
 * How long the offer waits after the first relay address, in ms. The service only answers addresses that are in the offer. Firefox finds its
 * UDP ones last, up to 570 ms after the first; with a wait of 250 ms they were left out and it did not connect. The search itself ends too
 * late to wait for: after 11.6 s in Firefox, and not within 14 s in Chrome (27 December 2026).
 */
export const ADDRESS_WAIT = 1200;
/** Done when the search for addresses ends, ADDRESS_WAIT after the first one, or after 6 s without any. */
export const addressesFound = (pc: Pick<RTCPeerConnection, 'iceGatheringState' | 'addEventListener'>) => new Promise<void>((done) => {
  let first = true;
  pc.addEventListener('icecandidate', (e) => { if (first && (e as RTCPeerConnectionIceEvent).candidate?.candidate) { first = false; setTimeout(done, ADDRESS_WAIT); } });
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
  setTimeout(done, 6000);
});

export class Connection {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private call: string | null = null;
  private closed = false;
  private onEvent: (e: ServerEvent) => void;
  private onLost: () => void;

  constructor(onEvent: (e: ServerEvent) => void, onLost: () => void) {
    this.onEvent = onEvent; this.onLost = onLost;
    addEventListener('pagehide', this.leave);
  }

  async open(mode: 'sentence' | 'timed', audio: MediaStreamTrack, video: MediaStreamTrack): Promise<Opened> {
    const s = await (await post('/api/session', { mode })).json();
    // Relay only: with many candidate addresses the service refuses the call.
    const pc = (this.pc = new RTCPeerConnection({ iceServers: s.iceServers, iceTransportPolicy: 'relay' }));
    const channel = (this.channel = pc.createDataChannel('sign-speak-events'));
    channel.onmessage = (e) => { if (!this.closed) this.onEvent(JSON.parse(e.data)); };
    channel.onclose = () => this.lost();
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.lost(); };
    pc.addTrack(audio, new MediaStream([audio])); // the service reads the first section as audio, the second as video
    const sender = pc.addTrack(video, new MediaStream([video]));
    const gathered = addressesFound(pc);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered;
    if (this.closed) throw new ApiProblem('left');
    const a = await (await post('/api/call', { ticket: s.ticket, sdp: pc.localDescription!.sdp })).json();
    this.call = a.call;
    if (this.closed) { this.leave(); throw new ApiProblem('left'); }
    await pc.setRemoteDescription({ type: 'answer', sdp: steadyVideo(publicOnly(a.sdp)) });
    const p = sender.getParameters();
    p.degradationPreference = 'maintain-framerate';
    await sender.setParameters(p).catch(() => {});
    return { sessionSeconds: s.sessionSeconds, models: s.models };
  }

  /** Video frames a second this browser is sending now; null before the first measurement. */
  async sentRate(): Promise<number | null> {
    let fps: number | null = null;
    (await this.pc?.getStats().catch(() => null))?.forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'video') fps = r.framesPerSecond ?? null; });
    return fps;
  }

  /** Video frames this browser has sent so far. */
  async sentFrames(): Promise<number | null> {
    let n: number | null = null;
    (await this.pc?.getStats().catch(() => null))?.forEach((r) => { if (r.type === 'outbound-rtp' && r.kind === 'video') n = r.framesSent ?? null; });
    return n;
  }

  send(type: string): void { if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify({ type, event_id: crypto.randomUUID() })); }

  async speech(text: string): Promise<ArrayBuffer> { return (await post('/api/voice', { call: this.call, text })).arrayBuffer(); }

  private lost() { if (!this.closed) { this.close(); this.onLost(); } }

  /** Frees the session's place at once; a closed tab would otherwise keep it for about half a minute. */
  private leave = () => { if (this.call) { navigator.sendBeacon('/api/hangup', JSON.stringify({ call: this.call })); this.call = null; } };

  close(): void {
    if (this.closed) return;
    this.closed = true;
    removeEventListener('pagehide', this.leave);
    this.leave();
    this.pc?.close();
  }
}
