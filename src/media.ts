// Camera, interpreter sound and the practice voice.
import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision';

export class MediaProblem extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

const nameOf = (e: unknown) => (e instanceof DOMException ? e.name : '');

export async function openCamera(): Promise<MediaStreamTrack> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MediaProblem('no_media');
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' } });
    const t = s.getVideoTracks()[0];
    t.contentHint = 'motion';
    return t;
  } catch (e) { throw new MediaProblem(nameOf(e) === 'NotAllowedError' ? 'camera_denied' : nameOf(e) === 'NotReadableError' ? 'camera_busy' : 'camera_missing'); }
}

/** Sign-Speak's signing avatar in place of a camera: recorded clips drawn to a canvas that gives the same kind of track. */
export class Avatar {
  readonly track: MediaStreamTrack;
  private clips: HTMLVideoElement[];
  private now = 0;
  private frame = 0;

  private constructor(clips: HTMLVideoElement[]) {
    this.clips = clips;
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 640; c.height = 480;
    const draw = () => { const v = this.clips[this.now], w = (v.videoWidth / v.videoHeight) * 480; g.drawImage(v, (640 - w) / 2, 0, w, 480); this.frame = requestAnimationFrame(draw); };
    draw();
    this.track = c.captureStream(30).getVideoTracks()[0];
    this.track.contentHint = 'motion';
  }
  static async load(files: string[]): Promise<Avatar> {
    try {
      return new Avatar(await Promise.all(files.map((f) => new Promise<HTMLVideoElement>((done, fail) => {
        const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: f });
        v.oncanplaythrough = () => done(v); v.onerror = () => fail(new Error('clip'));
        v.load();
      }))));
    } catch { throw new MediaProblem('avatar_missing'); }
  }
  /** Shows the first frame of a clip, hands at rest. */
  ready(i: number): void { this.now = i; this.clips[i].currentTime = 0; }
  async sign(): Promise<void> { const v = this.clips[this.now]; await new Promise<void>((done) => { v.onended = () => done(); void v.play().catch(() => done()); }); }
  stop(): void { cancelAnimationFrame(this.frame); this.clips.forEach((v) => v.pause()); }
}

/** The sample talk's voice, one file a sentence. */
export async function loadVoices(files: string[]): Promise<ArrayBuffer[]> {
  try { return await Promise.all(files.map(async (f) => { const r = await fetch(f); if (!r.ok) throw new Error('voice'); return r.arrayBuffer(); })); }
  catch { throw new MediaProblem('avatar_missing'); }
}

export async function openMicrophone(): Promise<MediaStream> {
  try { return await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { throw new MediaProblem(nameOf(e) === 'NotAllowedError' ? 'microphone_denied' : 'microphone_missing'); }
}

export const canShareTab = () => !!navigator.mediaDevices?.getDisplayMedia;
/** The sound of another browser tab. Browsers hand it over only together with the tab's picture, which is not used or sent. */
export async function openTab(): Promise<MediaStream> {
  let s: MediaStream;
  try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch { throw new MediaProblem('tab_denied'); }
  if (!s.getAudioTracks().length) { s.getTracks().forEach((t) => t.stop()); throw new MediaProblem('tab_silent'); }
  return s;
}

/** The sound going to speech recognition: a live source, or the practice voice played into the same track. */
export class Sound {
  /** Seconds between asking for a voice and its first sound. */
  static readonly LEAD = 0.2;
  private context = new AudioContext();
  private out = this.context.createMediaStreamDestination();
  private meter = this.context.createAnalyser();
  private speaker = this.context.createGain();
  private buffer = new Float32Array(1024);
  private source: MediaStream | null = null;
  readonly track: MediaStreamTrack;

  constructor(source: MediaStream | null) {
    this.source = source;
    this.meter.fftSize = 1024;
    this.speaker.gain.value = 0;
    this.speaker.connect(this.context.destination);
    if (source) this.context.createMediaStreamSource(source).connect(this.meter);
    this.track = source ? source.getAudioTracks()[0] : this.out.stream.getAudioTracks()[0];
    if (!source) this.keepRunning();
    void this.context.resume();
  }

  /** Without input the browser sends no sound at all and speech recognition stalls in mid-word, so a hiss far below hearing runs on. */
  private keepRunning() {
    const b = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * 0.0004;
    const n = this.context.createBufferSource();
    n.buffer = b; n.loop = true;
    n.connect(this.out);
    n.start();
  }

  set aloud(on: boolean) { this.speaker.gain.value = on ? 1 : 0; }

  /** Loudness from 0 to 1, for the level display. */
  level(): number {
    this.meter.getFloatTimeDomainData(this.buffer);
    let s = 0;
    for (const x of this.buffer) s += x * x;
    return Math.min(1, Math.sqrt(s / this.buffer.length) * 6);
  }

  async play(mp3: ArrayBuffer): Promise<void> {
    await this.context.resume();
    const node = this.context.createBufferSource();
    node.buffer = await this.context.decodeAudioData(mp3);
    for (const to of [this.out, this.meter, this.speaker]) node.connect(to);
    await new Promise<void>((done) => { node.onended = () => done(); node.start(this.context.currentTime + Sound.LEAD); });
  }

  stop(): void { this.source?.getTracks().forEach((t) => t.stop()); void this.context.close().catch(() => {}); }
}

export type Framing = { faces: number; height: number };
/** Measures frame rate and how large the person is, in the browser. */
export class CameraCheck {
  private frames: number[] = [];
  private detector: FaceDetector | null = null;
  private stopped = false;
  private video: HTMLVideoElement;

  constructor(video: HTMLVideoElement) {
    this.video = video;
    const step = () => { if (this.stopped) return; const t = performance.now(); this.frames.push(t); while (this.frames[0] < t - 3000) this.frames.shift(); video.requestVideoFrameCallback(step); };
    video.requestVideoFrameCallback(step);
    void FilesetResolver.forVisionTasks('/vendor')
      .then((files) => FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: '/vendor/blaze_face_short_range.tflite', delegate: 'CPU' }, runningMode: 'VIDEO' }))
      .then((d) => { if (this.stopped) d.close(); else this.detector = d; }, () => { /* the frame rate check still works */ });
  }

  /** Frames a second over the last three seconds, once there are two seconds to measure. */
  fps(): number | null {
    const f = this.frames, span = f.length > 1 ? f.at(-1)! - f[0] : 0;
    return span < 2000 ? null : ((f.length - 1) * 1000) / span;
  }

  framing(): Framing | null {
    if (!this.detector || !this.video.videoWidth) return null;
    const d = this.detector.detectForVideo(this.video, performance.now()).detections.filter((x) => (x.categories[0]?.score ?? 0) >= 0.6);
    return { faces: d.length, height: Math.max(0, ...d.map((x) => (x.boundingBox?.height ?? 0) / this.video.videoHeight)) };
  }

  stop(): void { this.stopped = true; this.detector?.close(); this.detector = null; }
}
