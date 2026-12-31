import { audioDevices, micDevices } from "../src/shared/audio-devices";
import { matchProduct } from "../src/shared/products";
import { allDevices, mainDevices } from "../src/state/devices";
import { expect, test } from "vitest";

const s = { sessions: {}, showUnknown: false, picks: {}, custom: [] };
const hid = (vendorId: number, productId: number, product: string, path: string, uses: [number, number][]) =>
  uses.map(([usagePage, usage], i) => ({ vendorId, productId, product, path, usagePage, usage, interface: i }));
const usb = (v: string, p: string) => `\\\\?\\HID#VID_${v}&PID_${p}&MI_00#7&1&0&0000#{4d1e55b2}`;
const virtual = hid(0x0b05, 0x1, "UMDF Virtual hidmini device Product string", "\\\\?\\HID#HIDCLASS#1&2d", [[1, 6]]),
  pad = hid(0x045e, 0x2, "HIDI2C Device", "\\\\?\\HID#ASUE120A&Col01#5&1", [
    [1, 2],
    [0x0d, 5],
  ]);
const gear = [...hid(0x2e3c, 0xc365, "W65", usb("2E3C", "C365"), [[1, 6]]), ...hid(0x3554, 0xf58a, "VXE R1 Pro Max", usb("3554", "F58A"), [[1, 2]])];
const out = (label: string, kind = "audiooutput") => ({ kind, label, deviceId: label });
const show = (raw: typeof gear, list: ReturnType<typeof out>[], extra = {}) => {
  const a = audioDevices(list),
    audio = [...a, ...micDevices(list, a)];
  return mainDevices(allDevices({ raw, audio, showDemo: false, custom: [] }), { ...s, ...extra })
    .map((d) => d.category)
    .sort();
};
const speakers = [out("Hoparlör (Realtek(R) Audio)"), out("Mikrofon Dizisi (Realtek(R) Audio)", "audioinput")];
test("sanal aygıt, dokunmatik yüzey, dizüstünün hoparlörü ve mikrofonu görünmez", () => {
  expect(show([...virtual, ...pad, ...gear], speakers)).toEqual(["keyboard", "mouse"]);
  expect(show([...virtual, ...pad], speakers)).toEqual([]);
  expect(show([...pad, ...gear], [speakers[1]!])).toEqual(["keyboard", "mouse"]);
});
test("gerçek kulaklık ve mikrofon görünmeye devam eder", () => {
  expect(show([...pad, ...gear], [...speakers, out("Hoparlör (BLITZ) (1234:5678)")])).toEqual(["audio", "keyboard", "mouse"]);
  expect(show([...pad, ...gear], [out("Kulaklık (Realtek(R) Audio)")])).toEqual(["audio", "keyboard", "mouse"]);
  expect(show([...pad, ...gear], speakers, { picks: { "audio:jack": {} } })).toEqual(["audio", "keyboard", "mouse"]);
  expect(show(gear, speakers)).toEqual(["audio", "keyboard", "mouse"]); // masaüstünde giriş yalnızca bir şey takılıyken görünür
});
test("Bluetooth mouse ve dokunmatikli klavye elenmez", () => {
  const bt = hid(0x046d, 0xb023, "MX Master 3", "\\\\?\\HID#{00001812-0000-1000-8000-00805f9b34fb}_Dev_VID&02046d_PID&b023#8", [[1, 2]]),
    k400 = hid(0x1234, 0x9, "Keyboard K400", usb("1234", "0009"), [
      [1, 6],
      [0x0d, 5],
    ]);
  expect(show([...bt, ...k400], [])).toEqual(["keyboard", "mouse"]);
});
test("Rampage BLITZ alıcısı adı ve fotoğrafıyla tanınır, BLITZ ULTIMATE mouse'u ile karışmaz", async () => {
  const P = (title: string, type: string) => ({ title, vendor: "Rampage", type, image: "x", handle: title });
  const list = [P("BLITZ ULTIMATE - 8K Kablosuz Oyuncu Mouse", "Mouse"), P("RETSU - Kablosuz Mikrofonlu Oyuncu Kulaklığı", "Headset"), P("BLITZ - Kablosuz Mikrofonlu Oyuncu Kulaklığı", "Headset")];
  const audio = audioDevices([out("Hoparlör (BLITZ) (1234:5678)")]),
    look = (raw: typeof gear) => allDevices({ raw, audio, showDemo: false, custom: [] }).find((d) => d.category === "audio")!;
  for (const d of [look([]), look(hid(0x1234, 0x5678, "BLITZ", usb("1234", "5678"), [[0x0c, 1]]))]) {
    expect(d).toMatchObject({ name: "Rampage BLITZ", brandId: "rampage", transport: "dongle-24ghz", audioMatch: "BLITZ" });
    expect(matchProduct(list, { name: d.name, brand: "Rampage", category: "audio" })?.title).toMatch(/^BLITZ - /);
  }
  expect(audioDevices([out("Hoparlör (Blitz Pro X) (1234:5678)")])[0]!.brandId).toBeNull();
});
