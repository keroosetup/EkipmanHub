import { findBrand } from "./brands";
import { audioFingerprint } from "./fingerprint";
import { headsetName, headsetVendor } from "./headsets";
import { tx } from "./i18n";
import type { Device } from "./types";

/** Tarayıcının ses aygıtı listesindeki bir satır. */
export interface MediaRow {
  kind: string;
  label: string;
  deviceId: string;
}
/** Windows'ta Chromium, USB ses aygıtlarının adına "(046d:0a66)" biçiminde kimlik ekler. */
const USB_ID = /\(([0-9a-f]{4}):([0-9a-f]{4})\)\s*$/i;
function readLabel(label: string): { vendorId: number; productId: number; key: string; text: string } | null {
  const hit = USB_ID.exec(label);
  if (!hit?.[1] || !hit[2]) return null;
  return { vendorId: parseInt(hit[1], 16), productId: parseInt(hit[2], 16), key: `${hit[1]}:${hit[2]}`.toLowerCase(), text: label.replace(hit[0], "").trim() };
}
/** "Kulaklık (2- INZONE H5)" → "INZONE H5" */
const innerName = (label: string): string => (/\((.+)\)\s*$/.exec(label)?.[1] ?? label).replace(/^\d+- ?/, "");
const real = (d: MediaRow): boolean => d.deviceId !== "default" && d.deviceId !== "communications";

const NOT_HEADSET =
  /ses kart|\bevo ?x\b|sound ?(card|blaster)|\bdac\b|\bamp\b|interface|mixer|scarlett|audient|\bevo ?(4|8|16)\b|\bvolt\b|goxlr|wave ?(xlr|3)|\bmic\b|microphone|mikrofon|speaker bar|monit|display/i;
/** Dinleme çıkışı olan masa mikrofonları: Windows'ta hoparlör gibi de görünürler ama kulaklık değildirler. */
const DESK_MIC = /\bgk[ -]?(50|60)( ?pro)?\b|quadcast|solocast|duocast|\byeti\b|snowball|seiren|\bnt-?usb|\bat2020|\bmv7|\bmv88|ampligame ?a\d/i;
/** Alıcısı markasını söylemeyen kulaklıklar: Windows'taki tam ad → model. Rampage BLITZ gerçek cihazda görüldü. */
const RECEIVER_NAMES: Record<string, string> = { blitz: "Rampage BLITZ" };
/** 3,5 mm girişe takılan kulaklık kendini tanıtmaz: hepsi tek kartta gösterilir, modeli kullanıcı seçer. */
export const JACK_ID = "audio:jack";
const JACK = /realtek|high definition|hoparl|speaker|kulakl|headphone/i;
const NOT_JACK = /hdmi|displayport|nvidia|amd|intel.*(display|ekran)|virtual|cable|steam|voicemeeter|monit/i;

export function audioDevices(rows: readonly MediaRow[]): Device[] {
  const found = new Map<string, Device>();
  const names = new Map<string, string[]>();
  const outputs = rows.filter((d) => d.kind === "audiooutput" && real(d));
  for (const row of outputs) {
    const usb = readLabel(row.label);
    if (!usb) continue;
    const raw = innerName(usb.text).replace(/\s+(chat|game)$/i, "");
    const receiver = RECEIVER_NAMES[raw.trim().toLowerCase()];
    const known = headsetName(usb.vendorId, usb.productId) ?? receiver;
    // Ses kartı, DAC, mikrofon ve arayüzler kulaklık değildir.
    if (/\bevo ?x\b/i.test(row.label) || (!known && (NOT_HEADSET.test(raw) || DESK_MIC.test(raw)))) continue;
    const maker = headsetVendor(usb.vendorId);
    const name = known ?? (maker && !raw.toLowerCase().includes(maker.toLowerCase()) ? `${maker} ${raw}` : raw);
    // Oyun ve sohbet diye iki çıkışı olan kulaklık tek cihazdır; kimliği çıkışların sırasına bağlı değildir.
    const [first = raw] = [raw, ...(names.get(usb.key) ?? [])].sort();
    names.set(usb.key, [first]);
    found.set(`audio:${usb.key}`, {
      id: audioFingerprint("audio", usb, first),
      vendorId: usb.vendorId,
      productId: usb.productId,
      name,
      manufacturer: "",
      serial: "",
      category: "audio",
      transport: receiver ? "dongle-24ghz" : "usb",
      audioMatch: raw,
      brandId: findBrand({ vendorId: usb.vendorId, name, manufacturer: "" })?.id ?? null,
      interfaces: [],
    });
  }
  const jack = outputs.filter((d) => !USB_ID.test(d.label) && JACK.test(d.label) && !NOT_JACK.test(d.label));
  if (jack.length) {
    const certain = jack.some((d) => /kulakl|headphone|headset/i.test(d.label) && !/hoparl|speaker/i.test(d.label));
    found.set(JACK_ID, {
      id: JACK_ID,
      vendorId: 0,
      productId: 1,
      name: tx("3,5 mm kulaklık"),
      manufacturer: "",
      serial: "",
      category: "audio",
      transport: "usb",
      brandId: null,
      interfaces: [],
      ...(certain ? {} : { loose: true }),
    });
  }
  return [...found.values()];
}

const NOT_MIC = /virtual|cable|voicemeeter|steam streaming|stereo ?mix|stereo kar|\bevo ?x\b|loopback|wave link|broadcast|webcam|camera|kamera|droidcam|\bobs\b/i;
/** Kendi kartı olacak mikrofonlar. Kulaklığın üstündeki mikrofon ayrı kart olmaz, kulaklığın sayfasında ayarlanır. */
export function micDevices(rows: readonly MediaRow[], headsets: readonly Device[]): Device[] {
  const found = new Map<string, Device>();
  for (const row of rows) {
    if (row.kind !== "audioinput" || !row.label || !real(row) || NOT_MIC.test(row.label)) continue;
    const usb = readLabel(row.label);
    const onHeadset = usb ? headsets.some((h) => h.vendorId === usb.vendorId && h.productId === usb.productId) : headsets.some((h) => h.id === JACK_ID);
    if (onHeadset) continue;
    const label = usb ? usb.text : row.label.trim();
    const raw = innerName(label);
    const id = usb ? audioFingerprint("mic", usb, raw) : "mic:jack";
    if (found.has(id)) continue;
    found.set(id, {
      id,
      vendorId: usb?.vendorId ?? 0,
      productId: usb?.productId ?? 2,
      name: usb ? raw : tx("Bilgisayarın mikrofonu"),
      manufacturer: "",
      serial: "",
      category: "mic",
      transport: "usb",
      audioMatch: label,
      brandId: usb ? (findBrand({ vendorId: usb.vendorId, name: raw, manufacturer: "" })?.id ?? null) : null,
      interfaces: [],
      ...(usb || /kulakl|headset/i.test(row.label) ? {} : { loose: true }),
    });
  }
  return [...found.values()];
}
