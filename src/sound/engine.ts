import type { SoundEnd } from "../shared/api";
import { JACK_ID } from "../shared/audio-devices";
import { errorText, PlainError } from "../shared/errors";
import { tx } from "../shared/i18n";
import type { Device } from "../shared/types";
import { call, hasDesktop, listen, tryCall } from "../state/desktop";
import { trouble } from "../state/log";
import { saved, type AutoSettings } from "../state/storage";
import { AutoSwitch, type Match } from "./auto";
import { defaultLabel, endpointOf, isRealEndpoint, plainLabel, soundKey } from "./endpoints";
import { SoundPath } from "./graph";
import { gateOff, gateOn } from "./mic-gate";
import { gainsOf, isFlat } from "./modes";
import { useAuto, useSound } from "./store";

/** Ses modları ve mikrofon susturma, uygulamanın içinde çalışır; başka program gerekmez. */
declare global {
  interface Window {
    /** Windows tarafı ses yolu hazır olunca çağırır: sesi alıp kulaklığa verir. */
    kokpitSes?: () => Promise<boolean>;
    /** Windows tarafı "gerçekten ses geliyor mu" diye sorar. */
    kokpitDinle?: () => boolean;
  }
}
type HeadsetRef = Pick<Device, "id" | "vendorId" | "productId">;
const set = useSound.setState;
const get = useSound.getState;

let path: SoundPath | null = null;
let wantedGains: readonly number[] = [];
let sink = "";
/** Bir sorundan sonra mod kendiliğinden yeniden denenmez; kullanıcı seçince denenir. */
let paused = false;
/** Öndeki program yüzünden geçici olarak uygulanan ayar; kullanıcının kendi seçimi kayıtlı kalır. */
let forced: number[] | null = null;
let headsets: readonly Device[] = [];
const pilot = new AutoSwitch();

function dropPath(): void {
  path?.stop();
  path = null;
}
async function capture(): Promise<boolean> {
  dropPath();
  try {
    path = await SoundPath.start(sink, wantedGains, (lost, why) => {
      if (path !== lost) return;
      void halt(true, why === "output" ? tx("Kulaklığa ses verilemedi, ses modu kapandı. Modu yeniden seç.") : ENDED.lost());
    });
    return path !== null;
  } catch (e) {
    trouble("Ses yolu", errorText(e));
    return false;
  }
}
/** Mod kendiliğinden bittiyse nedeni. */
const ENDED: Record<SoundEnd, () => string> = {
  silent: () => tx("Bu bilgisayarın ses sürücüsü ses modunda sesi kesiyor. Mod kapatıldı, sesin eski haline alındı."),
  moved: () => tx("Windows'ta başka bir ses çıkışı seçildiği için ses modu durdu. Yeniden açmak için modu seç."),
  lost: () => tx("Windows ses akışını kesti. Modu yeniden seç."),
};
async function halt(restore: boolean, problem: string | null = null): Promise<void> {
  dropPath();
  if (problem) paused = true;
  set({ on: null, problem });
  await tryCall("sound:stop", undefined, restore);
}

let line: Promise<unknown> = Promise.resolve();
/** Ses işleri sırayla yapılır. */
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = line.then(job, job);
  line = next.catch(() => undefined);
  return next;
}
async function startPath(label: string): Promise<string | null> {
  if (!hasDesktop()) return tx("Ses modları yalnızca masaüstü programında çalışır.");
  try {
    return await call("sound:start", label);
  } catch (e) {
    trouble("Ses modu", errorText(e));
    return e instanceof PlainError ? e.message : tx("Ses modu başlatılamadı.");
  }
}
async function begin(device: HeadsetRef, gains: readonly number[]): Promise<string | null> {
  const output = endpointOf(device, "audiooutput", await navigator.mediaDevices.enumerateDevices());
  if (!output) return tx("Bu kulaklık şu an takılı değil.");
  if (get().on) await halt(true);
  wantedGains = gains;
  sink = output.deviceId;
  set({ busy: true, problem: null });
  const problem = await startPath(plainLabel(output.label));
  set({ busy: false, on: problem ? null : soundKey(device), problem });
  if (problem) {
    dropPath();
    paused = true;
  }
  return problem;
}
function ramp(gains: readonly number[]): void {
  wantedGains = gains;
  path?.ramp(gains);
}
const savedGains = (key: string): number[] | undefined => saved.eq.get()[key]?.gains;
const saveGains = (key: string, gains: readonly number[]): boolean => saved.eq.set({ ...saved.eq.get(), [key]: { gains: [...gains] } });
export const gainsFor = (d: HeadsetRef): number[] => savedGains(soundKey(d)) ?? gainsOf("off");

/** Bütün Windows seslerine uygulanır. Hepsi sıfırsa mod kapanır ve ses doğrudan kulaklığa döner. */
export const setGains = (device: HeadsetRef, gains: readonly number[]): Promise<string | null> =>
  serial(async () => {
    paused = false;
    forced = null;
    set({ auto: null });
    const key = soundKey(device);
    if (isFlat(gains)) {
      saveGains(key, gains);
      if (get().on === key) await halt(true);
      set({ problem: null });
      return null;
    }
    if (get().on === key && path) {
      ramp(gains);
      saveGains(key, gains);
      return null;
    }
    const problem = await begin(device, gains);
    if (!problem) saveGains(key, gains);
    return problem;
  });

/* ---- Programa göre mod: program kapanınca kullanıcının kendi seçimine dönülür ---- */
const wantedFor = (d: Device): number[] => forced ?? savedGains(soundKey(d)) ?? [];
function target(list: readonly MediaDeviceInfo[]): Device | undefined {
  const now = defaultLabel(list, "audiooutput");
  const isDefault = (d: Device): boolean => {
    const label = endpointOf(d, "audiooutput", list)?.label;
    return !!label && now.endsWith(label);
  };
  return (
    headsets.find((d) => soundKey(d) === get().on) ??
    headsets.find((d) => !isFlat(savedGains(soundKey(d)))) ??
    headsets.find(isDefault) ??
    headsets.find((d) => d.id !== JACK_ID) ??
    headsets[0]
  );
}
const applyAuto = (hit: Match | null): Promise<void> =>
  serial(async () => {
    const device = target(await navigator.mediaDevices.enumerateDevices());
    forced = hit ? gainsOf(hit.mode) : null;
    paused = false;
    set({ auto: hit });
    if (!device) return;
    const gains = wantedFor(device);
    if (isFlat(gains)) {
      if (get().on) await halt(true);
    } else if (get().on === soundKey(device) && path) {
      ramp(gains);
    } else {
      await begin(device, gains);
    }
  });
export function setAutoRules(change: Partial<AutoSettings>): void {
  const next = { ...useAuto.getState(), ...change };
  saved.auto.set(next);
  useAuto.setState(next);
  if (change.on === undefined) return;
  void tryCall("front:watch", undefined, next.on);
  if (next.on) return;
  pilot.reset();
  if (get().auto) void applyAuto(null);
}

/** Dil değişince sayfa yeniden yüklenir; önce ses yolu eski haline alınır, açılışta kayıtlı ayar kendiliğinden sürer. */
export const restSound = (): Promise<void> =>
  serial(async () => {
    void tryCall("front:watch", undefined, false);
    if (get().on) await halt(true);
    if (get().gate) await gateOff();
  });

/* ---- Mikrofon ---- */
export const setGate = (name: string, on: boolean): Promise<string | null> =>
  serial(async () => {
    if (!on) {
      saved.gate.set(null);
      await gateOff();
      return null;
    }
    const problem = await gateOn(name);
    if (!problem) saved.gate.set(name);
    return problem;
  });

/** Açılışta ve tak-çıkarda kayıtlı ayarı sürdürür. */
export const ensureAudio = (devices: readonly Device[], list: readonly MediaDeviceInfo[]): Promise<void> =>
  serial(async () => {
    const before = new Set(headsets.map(soundKey));
    headsets = devices.filter((d) => d.category === "audio");
    // Yeni takılan kulaklıkta yeniden denenir: çıkarken ses, cihaz listesinden önce kopmuş olabilir.
    if (headsets.some((d) => !before.has(soundKey(d)))) paused = false;
    const { on } = get();
    if (on && !headsets.some((d) => soundKey(d) === on)) {
      await halt(true);
      paused = false;
    }
    if (!headsets.length) paused = false;
    const next = forced ? target(list) : headsets.find((d) => !isFlat(savedGains(soundKey(d))));
    if (!get().on && next && !paused && !isFlat(wantedFor(next))) await begin(next, wantedFor(next));

    const mic = saved.gate.get();
    const present = !!mic && list.some((d) => d.kind === "audioinput" && isRealEndpoint(d) && plainLabel(d.label) === mic);
    if (get().gate && !present) await gateOff();
    else if (mic && present && get().gate !== mic) await gateOn(mic);
  });
export function startEngine(): void {
  window.kokpitSes = capture;
  window.kokpitDinle = () => path?.hears() ?? true;
  listen("front", (app) => {
    const hit = pilot.feed(app, Date.now(), useAuto.getState().rules);
    if (hit !== undefined) void applyAuto(hit);
  });
  if (useAuto.getState().on) void tryCall("front:watch", undefined, true);
  listen("sound:info", (flow) => set({ flow }));
  // Kullanıcı Windows'ta başka çıkış seçtiyse o seçim korunur.
  listen("sound:end", (why) => void serial(() => halt(why !== "moved", ENDED[why]())));
}
