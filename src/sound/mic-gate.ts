import { errorText, PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import { call, tryCall } from "../state/desktop";
import { trouble } from "../state/log";
import { isRealEndpoint, plainLabel } from "./endpoints";
import { useSound } from "./store";
import { noPermission } from "./mic-test";
import { CUT, FRAME, TalkGate } from "./talk-gate";

/* Mikrofon: konuşma yokken kısılır. Konuşmayı RNNoise tanır; ses hiçbir yere kaydedilmez ve gönderilmez. */
const SAMPLE_RATE = 48000;
const BLOCK = 512;
const PCM = 32768;
let stop: (() => void) | null = null;

export async function gateOff(): Promise<void> {
  stop?.();
  stop = null;
  useSound.setState({ gate: null, talking: true });
  await tryCall("gate", false, null);
}

async function listen(input: MediaStream): Promise<() => void> {
  const make = (await import("../vendor/rnnoise.js")).default;
  const noise = await make().ready;
  const state = noise._rnnoise_create();
  const buffer = noise._malloc(FRAME * 4);
  const frame = new Float32Array(FRAME);
  const gate = new TalkGate();
  let filled = 0;
  /** Mikrofon kısıkken konuşma yine duyulsun diye ses inceleme için geri yükseltilir. */
  let boost = 1;
  let ended = false;

  const decide = (): void => {
    noise.HEAPF32.set(frame, buffer >> 2);
    if (!gate.feed(noise._rnnoise_process_frame(state, buffer, buffer))) return;
    const { open } = gate;
    useSound.setState({ talking: open });
    if (open) boost = 1;
    void tryCall("gate:cut", null, open ? 0 : CUT).then((db) => {
      if (!gate.open) boost = 10 ** ((db ?? 0) / 20);
    });
  };
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE, sinkId: { type: "none" } } as unknown as AudioContextOptions);
  try {
    const node = ctx.createScriptProcessor(BLOCK, 1, 1);
    node.addEventListener("audioprocess", (e) => {
      if (ended) return;
      for (const sample of e.inputBuffer.getChannelData(0)) {
        frame[filled++] = sample * PCM * boost;
        if (filled < FRAME) continue;
        filled = 0;
        decide();
      }
    });
    ctx.createMediaStreamSource(input).connect(node);
    node.connect(ctx.destination);
    await ctx.resume();
  } catch (e) {
    void ctx.close();
    throw e;
  }
  return () => {
    ended = true;
    for (const track of input.getTracks()) track.stop();
    void ctx.close();
    noise._rnnoise_destroy(state);
  };
}
async function open(name: string): Promise<void> {
  const list = await navigator.mediaDevices.enumerateDevices();
  const id = list.find((d) => d.kind === "audioinput" && isRealEndpoint(d) && plainLabel(d.label) === name)?.deviceId;
  if (!id) throw new PlainError(tx("Bu mikrofon şu an takılı değil."));
  const input = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, noiseSuppression: false, echoCancellation: false, autoGainControl: false } });
  try {
    if (!(await call("gate", name))) throw new PlainError(tx("Windows bu mikrofonun düzeyini değiştirmeye izin vermedi."));
    stop = await listen(input);
  } catch (e) {
    for (const track of input.getTracks()) track.stop();
    throw e;
  }
}
/** Başladıysa null, başlayamadıysa kullanıcıya gösterilecek neden. */
export async function gateOn(name: string): Promise<string | null> {
  if (useSound.getState().gate) await gateOff();
  useSound.setState({ gateBusy: true });
  try {
    await open(name);
    useSound.setState({ gate: name, talking: true });
    return null;
  } catch (e) {
    await tryCall("gate", false, null);
    if (e instanceof PlainError) return e.message;
    trouble("Mikrofon", errorText(e));
    if (e instanceof Error && e.name === "NotAllowedError") return noPermission();
    return tx("Gürültü engelleme başlatılamadı.");
  } finally {
    useSound.setState({ gateBusy: false });
  }
}
