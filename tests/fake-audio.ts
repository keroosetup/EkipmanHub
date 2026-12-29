import { vi } from "vitest";

/** Tarayıcının ses parçaları yerine: bağlanan düğümleri ve açılan çıkışları sayar. */
export class FakeTrack extends EventTarget {
  readyState = "live";
  constructor(readonly kind: "audio" | "video") {
    super();
  }
  stop(): void {
    this.readyState = "ended";
  }
}
export class FakeStream {
  constructor(private tracks: FakeTrack[]) {}
  getTracks = (): FakeTrack[] => this.tracks;
  getAudioTracks = (): FakeTrack[] => this.tracks.filter((t) => t.kind === "audio");
  getVideoTracks = (): FakeTrack[] => this.tracks.filter((t) => t.kind === "video");
  removeTrack = (t: FakeTrack): void => {
    this.tracks = this.tracks.filter((x) => x !== t);
  };
}
const param = (): object => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = (extra: object = {}): object => Object.assign(new EventTarget(), { connect: (next: unknown) => next, disconnect() {} }, extra);
export const audio = {
  contexts: [] as FakeContext[],
  inputs: [] as { kind: string; label: string; deviceId: string }[],
  /** Yakalanan seste ses var mı? */
  loud: true,
  /** Ses yakalama veya mikrofon izni verilmesin. */
  deny: false,
  streams: [] as FakeStream[],
  get open(): FakeContext[] {
    return this.contexts.filter((c) => c.state !== "closed");
  },
  /** Kapatılmamış ses izleri. */
  get live(): number {
    return this.streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length;
  },
};
class FakeContext extends EventTarget {
  state = "running";
  sink = "";
  currentTime = 0;
  destination = node();
  constructor() {
    super();
    audio.contexts.push(this);
  }
  setSinkId = async (id: string): Promise<void> => {
    this.sink = id;
  };
  resume = async (): Promise<void> => undefined;
  close = async (): Promise<void> => {
    this.state = "closed";
  };
  createGain = (): object => node({ gain: param() });
  createBiquadFilter = (): object => node({ type: "", frequency: param(), Q: param(), gain: param() });
  createAnalyser = (): object => node({ fftSize: 0, getFloatTimeDomainData: (a: Float32Array) => a.fill(audio.loud ? 0.5 : 0) });
  createMediaStreamSource = (): object => node();
  createScriptProcessor = (): object => node();
}
const stream = (...kinds: ("audio" | "video")[]): FakeStream => {
  const s = new FakeStream(kinds.map((k) => new FakeTrack(k)));
  audio.streams.push(s);
  return s;
};
export function fakeAudio(): void {
  const refuse = (): never => {
    throw Object.assign(new Error("izin yok"), { name: "NotAllowedError" });
  };
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("navigator", {
    language: "tr",
    mediaDevices: Object.assign(new EventTarget(), {
      enumerateDevices: async () => audio.inputs,
      getDisplayMedia: async () => (audio.deny ? refuse() : stream("audio", "video")),
      getUserMedia: async () => (audio.deny ? refuse() : stream("audio")),
    }),
  });
}
