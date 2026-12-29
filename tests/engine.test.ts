import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Device } from "../src/shared/types";
import { audio, fakeAudio } from "./fake-audio";
import { fakeDesktop, wait } from "./fake-desktop";

/* Ses motoru: modların açılması, kapanması, kulaklığın çıkarılması, programa göre mod ve gürültü engelleme. */
vi.mock("../src/vendor/rnnoise.js", () => ({
  default: () => ({ ready: Promise.resolve({ _rnnoise_create: () => 1, _rnnoise_destroy() {}, _malloc: () => 0, HEAPF32: new Float32Array(4096), _rnnoise_process_frame: () => 0 }) }),
}));
fakeAudio();
const capture = (): Promise<boolean> | undefined => (window as unknown as { kokpitSes?: () => Promise<boolean> }).kokpitSes?.();
/** Gerçek Windows tarafı gibi: yolu açar, sonra ekrandan sesi yakalamasını ister. */
const desktop = fakeDesktop({ "sound:start": async () => ((await capture()) ? null : "Windows ses akışı alınamadı.") });
const { ensureAudio, gainsFor, restSound, setAutoRules, setGains, setGate, startEngine } = await import("../src/sound/engine");
const { useSound, useAuto } = await import("../src/sound/store");
const { gainsOf } = await import("../src/sound/modes");
const { audioDevices } = await import("../src/shared/audio-devices");
startEngine();

const HEADSET = { kind: "audiooutput", label: "Kulaklık (HyperX Cloud II) (0951:16a4)", deviceId: "h" };
const SPEAKER = { kind: "audiooutput", label: "Hoparlör (Realtek(R) Audio)", deviceId: "r" };
const MIC = { kind: "audioinput", label: "Mikrofon (Yeti) (b58e:9e84)", deviceId: "m" };
const NAME = "Mikrofon (Yeti)";
const names = (): string[] => desktop.calls.map(([c]) => c).filter((c) => c.startsWith("sound") || c.startsWith("gate") || c === "front:watch");
async function devices(...list: (typeof HEADSET)[]): Promise<Device[]> {
  audio.inputs = list;
  const found = audioDevices(list as never);
  await ensureAudio(found, list as never);
  return found;
}
const headset = async (): Promise<Device> => (await devices(HEADSET, SPEAKER, MIC))[0]!;
beforeEach(async () => {
  Object.assign(audio, { loud: true, deny: false });
  setAutoRules({ on: false, rules: [] });
  await restSound();
  await setGate(NAME, false);
  const all = await headset();
  await setGains(all, gainsOf("off"));
  desktop.calls.length = 0;
});
afterEach(() => vi.useRealTimers());

test("mod açılır, sesi kulaklığa verir, kapatınca her şey bırakılır", async () => {
  const d = await headset();
  expect(await setGains(d, gainsOf("game"))).toBeNull();
  expect(useSound.getState()).toMatchObject({ on: "audio:0951:16a4", busy: false, problem: null });
  expect(desktop.calls.find(([c]) => c === "sound:start")).toEqual(["sound:start", "Kulaklık (HyperX Cloud II)"]);
  expect(audio.open.map((c) => c.sink)).toEqual(["h"]);
  expect(gainsFor(d)).toEqual(gainsOf("game"));
  await setGains(d, gainsOf("off"));
  expect(useSound.getState().on).toBeNull();
  expect([audio.open.length, audio.live]).toEqual([0, 0]);
  expect(names().at(-1)).toBe("sound:stop");
});
test("mod açıkken başka moda geçmek sesi kesmez", async () => {
  const d = await headset();
  await setGains(d, gainsOf("game"));
  await setGains(d, gainsOf("music"));
  expect(names()).toEqual(["sound:start"]);
  expect(audio.open).toHaveLength(1);
  expect(gainsFor(d)).toEqual(gainsOf("music"));
});
test("kulaklık çıkarılınca mod kapanır, takılınca kendiliğinden sürer", async () => {
  await setGains(await headset(), gainsOf("film"));
  await devices(SPEAKER);
  expect(useSound.getState().on).toBeNull();
  expect(audio.live).toBe(0);
  await headset();
  expect(useSound.getState().on).toBe("audio:0951:16a4");
  expect(audio.open).toHaveLength(1);
});
test("mod başlayamazsa nedeni yazılır, kendiliğinden tekrar tekrar denenmez", async () => {
  audio.deny = true;
  const d = await headset();
  expect(await setGains(d, gainsOf("game"))).toBe("Windows ses akışı alınamadı.");
  expect(useSound.getState()).toMatchObject({ on: null, busy: false, problem: "Windows ses akışı alınamadı." });
  expect(gainsFor(d)).toEqual(gainsOf("off"));
  audio.deny = false;
  await headset();
  expect(names().filter((c) => c === "sound:start")).toHaveLength(1);
  expect(await setGains(d, gainsOf("game"))).toBeNull();
});
test("Windows sesi keserse veya başka çıkış seçilirse mod kapanır ve nedeni yazar", async () => {
  const d = await headset();
  await setGains(d, gainsOf("game"));
  desktop.emit("sound:end", "silent");
  await wait(20);
  expect(useSound.getState().problem).toContain("ses sürücüsü");
  expect(desktop.calls.filter(([c]) => c === "sound:stop").at(-1)).toEqual(["sound:stop", true]);
  await setGains(d, gainsOf("game"));
  desktop.emit("sound:end", "moved");
  await wait(20);
  expect(useSound.getState().problem).toContain("başka bir ses çıkışı");
  expect(desktop.calls.filter(([c]) => c === "sound:stop").at(-1)).toEqual(["sound:stop", false]);
  expect(audio.live).toBe(0);
  await setGains(d, gainsOf("game"));
  desktop.emit("sound:end", "lost");
  await wait(20);
  expect(useSound.getState().problem).toContain("ses akışını kesti");
  expect(desktop.calls.filter(([c]) => c === "sound:stop").at(-1)).toEqual(["sound:stop", true]);
});
test("kulaklık çıkarken önce ses kopsa da geri takılınca mod kendiliğinden sürer", async () => {
  await setGains(await headset(), gainsOf("film"));
  audio.open[0]?.dispatchEvent(new Event("error"));
  await wait(20);
  expect(useSound.getState().on).toBeNull();
  // Kulaklık hâlâ takılıyken kendiliğinden tekrar denenmez.
  await headset();
  expect(useSound.getState().on).toBeNull();
  await devices(SPEAKER);
  await headset();
  expect(useSound.getState()).toMatchObject({ on: "audio:0951:16a4", problem: null });
});
test("kulaklığa ses verilemezse ses başka çıkışa kaymaz, mod kapanır", async () => {
  await setGains(await headset(), gainsOf("game"));
  audio.open[0]?.dispatchEvent(new Event("error"));
  await wait(20);
  expect(useSound.getState()).toMatchObject({ on: null });
  expect(useSound.getState().problem).toContain("Kulaklığa ses verilemedi");
  await setGains(await headset(), gainsOf("game"));
  audio.streams.at(-1)?.getAudioTracks()[0]?.dispatchEvent(new Event("ended"));
  await wait(20);
  expect(useSound.getState().problem).toContain("ses akışını kesti");
});
test("programa göre mod: oyun açılınca gelir, çıkınca kullanıcının seçimine döner", async () => {
  const d = await headset();
  await setGains(d, gainsOf("music"));
  setAutoRules({ on: true });
  expect(desktop.calls).toContainEqual(["front:watch", true]);
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const front = async (app: string, seconds: number): Promise<void> => {
    desktop.emit("front", app);
    now += seconds * 1000;
    desktop.emit("front", app);
    await wait(20);
  };
  await front("cs2", 3);
  expect(useSound.getState().auto).toMatchObject({ mode: "game" });
  // Kullanıcının kendi seçimi kayıtlı kalır.
  expect(gainsFor(d)).toEqual(gainsOf("music"));
  await front("notepad", 13);
  expect(useSound.getState().auto).toBeNull();
  await front("cs2", 3);
  setAutoRules({ on: false });
  await wait(20);
  expect(useSound.getState()).toMatchObject({ auto: null, on: "audio:0951:16a4" });
  expect(useAuto.getState().on).toBe(false);
  clock.mockRestore();
});
test("mod kapalıyken programa göre açılan mod, programdan çıkınca tamamen kapanır", async () => {
  await headset();
  setAutoRules({ on: true });
  let now = Date.now();
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  desktop.emit("front", "cs2");
  now += 3000;
  desktop.emit("front", "cs2");
  await wait(20);
  expect(useSound.getState().on).toBe("audio:0951:16a4");
  desktop.emit("front", "notepad");
  now += 13_000;
  desktop.emit("front", "notepad");
  await wait(20);
  expect(useSound.getState().on).toBeNull();
  expect(audio.live).toBe(0);
  clock.mockRestore();
});
test("gürültü engelleme açılır, mikrofon çıkıp takılınca sürer, kapatınca bırakılır", async () => {
  expect(await setGate(NAME, true)).toBeNull();
  expect(useSound.getState()).toMatchObject({ gate: NAME, gateBusy: false });
  expect(desktop.calls).toContainEqual(["gate", NAME]);
  await devices(HEADSET, SPEAKER);
  expect(useSound.getState().gate).toBeNull();
  expect(audio.live).toBe(0);
  await headset();
  expect(useSound.getState().gate).toBe(NAME);
  await setGate(NAME, false);
  expect(useSound.getState().gate).toBeNull();
  expect(audio.live).toBe(0);
  await headset();
  expect(useSound.getState().gate).toBeNull();
});
test("gürültü engelleme açılamazsa nedeni anlaşılır yazılır ve mikrofon serbest kalır", async () => {
  audio.deny = true;
  expect(await setGate(NAME, true)).toContain("Windows mikrofon izni vermiyor");
  audio.deny = false;
  desktop.answers.gate = () => false;
  expect(await setGate(NAME, true)).toContain("düzeyini değiştirmeye izin vermedi");
  desktop.answers.gate = () => true;
  expect(await setGate("Yok", true)).toContain("takılı değil");
  expect(audio.live).toBe(0);
  expect(useSound.getState()).toMatchObject({ gate: null, gateBusy: false });
});
test("dil değişmeden önce ses eski haline döner", async () => {
  await setGains(await headset(), gainsOf("game"));
  await setGate(NAME, true);
  await restSound();
  expect(useSound.getState()).toMatchObject({ on: null, gate: null });
  expect(audio.live).toBe(0);
});
