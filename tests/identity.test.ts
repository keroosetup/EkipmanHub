import { audioDevices, micDevices } from "../src/shared/audio-devices";
import { BRANDS, brandIn, findBrand } from "../src/shared/brands";
import { groupDevices } from "../src/shared/enumerate";
import { headsetList } from "../src/shared/headsets";
import { candidates, liveName, settleBrand, statedBrand, trueName, vague } from "../src/shared/identify";
import { OFFERED, offers } from "../src/shared/offered";
import { type Device } from "../src/shared/types";
import { allDevices, pickFits } from "../src/state/devices";
import { expect, test } from "vitest";

import IDS from "../src/shared/data/ids.json";
import VIA from "../src/shared/data/via.json";

const table = Object.entries({ ...VIA, ...IDS } as unknown as Record<string, [string, string, string?]>);
const plug = (vendorId: number, productId: number, product: string, kind: string, manufacturer = "") =>
  groupDevices([kind === "k" ? 6 : 2, kind === "k" ? 2 : 6].map((usage, i) => ({ vendorId, productId, product, manufacturer, usagePage: 1, usage, interface: i })))[0]!;
const num = (k: string) => k.split(":").map((x) => parseInt(x, 16)) as [number, number];
/** Alıcıların gerçekten söylediği, modeli belli etmeyen adlar. */
const DULL = ["", "USB Device", "2.4G Wireless Receiver", "Wireless mouse 8k NANO dongle-M1", "NK mouse 8K NANO dongle", "Gaming Mouse", "2.4G Dongle"];

test("listedeki her cihaz, adını söylemese de kendi markasıyla ve kendi adıyla tanınır", () => {
  const ids = new Set(BRANDS.map((b) => b.id)),
    bad: string[] = [];
  let n = 0;
  for (const [k, [brand, kind, name]] of table)
    for (const dull of DULL) {
      const [v, p] = num(k),
        d = plug(v, p, dull, kind || "m");
      n++;
      if (["093a:522c", "2e3c:c365"].includes(k)) continue;
      if (!brand) {
        if (d.brandId || (candidates(d, d.category) && !d.maybe)) bad.push(`${k} tahmin edildi: ${d.brandId} ${d.name}`);
        continue;
      }
      if (!ids.has(brand)) bad.push(`${k} katalogda yok: ${brand}`);
      if (d.brandId !== brand && d.brandId !== "fgg-madlions") bad.push(`${k} "${dull}": ${brand} yerine ${d.brandId}`);
      const said = brandIn(d.name)?.id;
      if (said !== d.brandId) bad.push(`${k} "${dull}": adında başka marka: ${d.name} (${d.brandId})`);
      if (d.brandId === brand && name && !d.name.toLowerCase().includes(name.toLowerCase())) bad.push(`${k} "${dull}": model adı kayboldu: ${d.name} / ${name}`);
    }
  expect(bad).toEqual([]);
  expect(n).toBeGreaterThan(9000);
});
test("cihaz markasını söylüyorsa hangi numarada olursa olsun o marka görünür", () => {
  const bad: string[] = [];
  for (const b of BRANDS.filter((x) => x.categories.some((c) => c === "mouse" || c === "keyboard")))
    for (const part of b.name.split(" / "))
      for (const [v, p] of [
        [0x9999, 1],
        [0x3554, 0xf58a],
        [0x1915, 0x0815],
        [0x258a, 0x0036],
        [0x373b, 0x1271],
        [0x373b, 0x9999],
        [0x373e, 0x6a],
        [0x1d57, 0xfa60],
        [0x3151, 0x402d],
        [0x093a, 0x522c],
        [0x2e3c, 0xc365],
        [0x25a7, 0xfa0c],
        [0xa8a4, 0x2157],
      ] as const) {
        const d = plug(v, p, `${part} X75 Ultra`, b.categories.includes("mouse") ? "m" : "k");
        if (d.brandId !== b.id) bad.push(`${v.toString(16)}:${p.toString(16)} "${part} X75 Ultra" → ${d.brandId}`);
        if (!d.name.startsWith(part)) bad.push(`${part}: adı değişti → ${d.name}`);
      }
  expect(bad).toEqual([]);
});
test("numarası tek markaya ait olan cihazda başka marka adı geçse de marka değişmez", () => {
  const f = (vendorId: number, name: string, manufacturer = "", listed?: string) => findBrand({ vendorId, name, manufacturer }, listed)?.id;
  expect([
    f(0x1038, "Rival 100 Dell China Edition"),
    f(0x1038, "Rival 300 HP OMEN Edition"),
    f(0x1038, "Rival 100 Dota 2 Edition (Lenovo)"),
    f(0x1b1c, "DARK CORE RGB PRO"),
    f(0x046d, "Yeti Stereo Microphone", "Blue"),
    f(0x046d, "ASTRO A20"),
    f(0x03f0, "HyperX Pulsefire Haste 2"),
    f(0x03f0, "HP USB Optical Mouse"),
    f(0x03f0, "USB Mouse"),
  ]).toEqual(["steelseries", "steelseries", "steelseries", "corsair", "blue", "astro", "hyperx", "hp-omen", "hp-omen"]);
  expect([
    f(1, "JBL Quantum 810 Wireless"),
    f(1, "EDIFIER HECATE G2 II"),
    f(1, "HECATE G30"),
    f(1, "Edifier W800BT"),
    f(1, "Everest Max", "Mountain"),
    f(1, "Everest SM-770"),
    f(1, "Dark Project KD87A"),
    f(1, "EPOMAKER x AULA F75"),
    f(1, "AULA F75", "Epomaker"),
    f(1, "Philips Evnia SPK9418"),
    f(0x320f, "USB Keyboard"),
    f(0x373b, "USB Device"),
    f(0x373e, "2.4G Receiver"),
  ]).toEqual(["jbl", "edifier-hecate", "edifier-hecate", "edifier", "mountain", "everest", undefined, "epomaker", "aula", "philips-evnia", undefined, undefined, undefined]);
});
test("ortak alıcıda marka tahmin edilmez; mouse bağlanınca kendi markası ve modeli yazılır", () => {
  const d = plug(0x373b, 0x1291, "Wireless mouse 8k NANO dongle-M1", "m");
  expect(d).toMatchObject({ brandId: null, name: "ATK / VXE / VGN mouse" });
  const live = (v: number, p: number, product: string, status: string) => {
    const x = settleBrand(plug(v, p, product, "m"), status);
    return [x.brandId, liveName(x, status)];
  };
  expect(live(0x373b, 0x1291, "Wireless mouse 8k NANO dongle-M1", "VXE R1 NK")).toEqual(["vxe", "VXE R1 NK"]);
  expect(live(0x373b, 0x1291, "", "ATK A9 Plus 2.0 NK")).toEqual(["atk", "ATK A9 Plus 2.0 NK"]);
  expect(live(0x373b, 0x1291, "", "ATK Wireless mouse 8k NANO dongle-M1")).toEqual([null, "ATK / VXE / VGN mouse"]);
  expect(live(0x373b, 0x1155, "ATK ZERO", "VXE R1 NK")).toEqual(["atk", "ATK ZERO"]);
  expect(live(0x373b, 0x1155, "NK mouse dongle", "VXE R1 NK")).toEqual(["vxe", "VXE R1 NK"]);
  expect(live(0x3554, 0xf502, "2.4G Receiver", "ATK Dragonfly F1 PRO")).toEqual(["vgn", "VGN Dragonfly F1 PRO"]);
  expect(live(0x373b, 0x103f, "", "ATK MAD R")).toEqual(["vxe", "VXE MAD R"]);
  expect(live(0x1d57, 0xfa60, "2.4G Wireless Device", "Attack Shark R1")).toEqual(["attack-shark", "Attack Shark R1"]);
  expect(live(0x1d57, 0xfa60, "2.4G Wireless Device", "Delux M600 Pro (Wireless)")).toEqual(["delux", "Delux M600 Pro (Wireless)"]);
  expect(live(0x1d57, 0xfa60, "2.4G Wireless Device", "Attack Shark mouse")).toEqual([null, "Attack Shark / Delux / VortexSeries mouse"]);
  expect(live(0xa8a4, 0x2157, "AJAZZ AJ139 V2 MC", "K-snake AJAZZ AJ139 V2 MC")).toEqual(["ajazz", "AJAZZ AJ139 V2 MC"]);
  expect(live(0x3151, 0x402d, "", "GearHub V5 mouse")).toEqual([null, "Attack Shark / AJAZZ / Angry Miao mouse"]);
  expect(trueName("ATK VXE R1 NK")).toBe("VXE R1 NK");
  expect(statedBrand("ATK mouse")).toBeNull();
  expect(["VXE Mouse 1K Dongle", "2.4G Receiver", "ATK Mouse 8K Dongle"].every(vague)).toBe(true);
  expect(["ATK X1", "VXE R1", "VXE R1 Pro", "Beast X", "MAD68", "W60 HE", "AULA F75", "X2H Mini", "Razer Viper V3 Pro", "ATK ZERO"].some(vague)).toBe(false);
});
test("bağlanınca karttaki marka değişir, başka markanın seçilmiş modeli geçerli sayılmaz", () => {
  const raw = [{ vendorId: 0x373b, productId: 0x1291, product: "Wireless mouse 8k dongle", usagePage: 1, usage: 2, interface: 0 }],
    id = groupDevices(raw)[0]!.id;
  const session = { kind: "mouse", client: {}, status: { name: "VXE R1 NK" }, keys: {}, loading: false, error: null, outcomes: {}, original: null };
  const [d] = allDevices({ raw, audio: [], showDemo: false, custom: [], sessions: { [id]: session } as never }) as [Device];
  expect(d).toMatchObject({ brandId: "vxe" });
  expect(d.maybe).toBeUndefined();
  const p = (title: string, vendor: string) => ({ title, vendor, type: "Mouse", image: "x", handle: title });
  expect(pickFits(d, p("VXE R1 Pro Max", "VXE"))).toBe(true);
  expect(pickFits(d, p("ATK VXE MAD R Series", "ATK"))).toBe(true);
  expect(pickFits(d, p("ATK A9 Ultimate", "ATK"))).toBe(false);
  expect(pickFits(d, p("Lamzu Maya X", "Lamzu"))).toBe(false);
  const open = plug(0x373b, 0x1291, "", "m");
  expect(pickFits(open, p("ATK A9 Ultimate", "ATK"))).toBe(true);
  expect(pickFits(open, p("Lamzu Maya X", "Lamzu"))).toBe(false);
});
test("kulaklık ve mikrofonlarda da ad ile marka birbirini tutar", () => {
  const bad: string[] = [],
    h4 = (n: number) => n.toString(16).padStart(4, "0");
  for (const { vendorId: v, productId: p, name } of headsetList())
    for (const label of ["USB Audio", "Wireless Headset", name]) {
      const d = audioDevices([{ kind: "audiooutput", label: `Kulaklık (${label}) (${h4(v)}:${h4(p)})`, deviceId: "x" }])[0]!,
        own = BRANDS.find((b) => b.id === d.brandId);
      if (d.name !== name || !own || !own.name.split(" / ").some((n) => name.toLowerCase().includes(n.toLowerCase().replace(" g", "").replace("turtle beach", "roccat"))))
        bad.push(`${h4(v)}:${h4(p)} ${name} → ${d.name} (${d.brandId})`);
    }
  expect(bad).toEqual([]);
  const a = (label: string) => {
    const x = audioDevices([{ kind: "audiooutput", label, deviceId: "x" }])[0];
    return x && [x.brandId, x.name];
  };
  expect(a("Speakers (JBL Quantum 400) (0ecb:2055)")).toEqual(["jbl", "JBL Quantum 400"]);
  expect(a("Kulaklık (HP Headset) (03f0:1234)")).toEqual(["hp-omen", "HP Headset"]);
  expect(a("Kulaklık (USB Audio) (0d8c:0012)")).toEqual([null, "USB Audio"]);
  expect(micDevices([{ kind: "audioinput", label: "Mikrofon (Yeti Stereo Microphone) (046d:0ab7)", deviceId: "m" }], [])[0]).toMatchObject({ brandId: "blue" });
});
test("yalnızca kendi Windows programıyla ayarlanan marka ve modeller listede yok ama takılınca tanınır", async () => {
  const ids = new Set(OFFERED.map((b) => b.id)),
    p = (title: string, type: string) => ({ title, vendor: "x", type, image: "x", handle: title });
  for (const id of ["cherry", "coolkiller", "wobkey", "das-keyboard", "hhkb", "realforce", "newmen"]) expect([id, ids.has(id)]).toEqual([id, false]);
  for (const id of ["wraith", "atk", "vxe", "vgn", "wlmouse", "fgg-madlions", "rampage", "hawk", "xrades", "attack-shark", "aula"]) expect([id, ids.has(id)]).toEqual([id, true]);
  expect(OFFERED.find((b) => b.id === "cougar")?.categories).toEqual(["audio"]);
  expect(plug(0x9999, 1, "Cherry MX Board 3.0", "k")).toMatchObject({ brandId: "cherry" });
  expect(offers("attack-shark", p("Attack Shark R1", "Mouse"))).toBe(false);
  expect(offers("attack-shark", p("Attack Shark X11 Ultra", "Mouse"))).toBe(true);
  expect(offers("furycube", p("FURYCUBE G9 Pro", "Mouse"))).toBe(true);
  expect(offers("msi", p("MSI Immerse GH50", "Headset"))).toBe(true);
  if (process.env.YAZ)
    (await import("node:fs")).writeFileSync(
      process.env.YAZ,
      `KALAN ${OFFERED.length}\nGIDEN ` +
        BRANDS.filter((b) => !ids.has(b.id))
          .map((b) => b.name)
          .join(", ") +
        "\nDARALAN " +
        OFFERED.filter((b) => b.categories.length < BRANDS.find((x) => x.id === b.id)!.categories.length)
          .map((b) => `${b.name}(${b.categories})`)
          .join(", "),
    );
});
