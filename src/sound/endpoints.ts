import { JACK_ID } from "../shared/audio-devices";
import { usbKey } from "../shared/hex";
import type { Device } from "../shared/types";

type Ref = Pick<Device, "id" | "vendorId" | "productId">;
const USB = /\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i;
/** "Mikrofon (USB Audio) (0951:16ed)" → Windows'taki ad. */
export const plainLabel = (label: string): string => label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").trim();
export const isRealEndpoint = (d: MediaDeviceInfo): boolean => d.deviceId !== "default" && d.deviceId !== "communications";
/** Windows'un şu an kullandığı ucun adı. */
export const defaultLabel = (list: readonly MediaDeviceInfo[], kind: MediaDeviceKind): string => list.find((d) => d.kind === kind && d.deviceId === "default")?.label ?? "";

/**
 * Aynı kulaklık HID listesinde "3142:0a13:seri", ses listesinde "audio:3142:0a13" kimliğiyle durur;
 * ses ayarları hep bu ortak anahtarla tutulur.
 */
export const soundKey = (d: Ref): string => (d.id === JACK_ID ? JACK_ID : `audio:${usbKey(d)}`);

/** Cihazın Windows'taki hoparlör veya mikrofon ucu. */
export function endpointOf(device: Ref, kind: "audioinput" | "audiooutput", list: readonly MediaDeviceInfo[]): MediaDeviceInfo | undefined {
  const id = `(${usbKey(device)})`;
  const isJack = (d: MediaDeviceInfo): boolean => !USB.test(d.label) && /realtek|high definition/i.test(d.label);
  const found = list.filter((d) => d.kind === kind && isRealEndpoint(d) && (device.id === JACK_ID ? isJack(d) : d.label.toLowerCase().includes(id)));
  // Oyun ve sohbet diye iki çıkışı olan kulaklıkta Windows'un şu an kullandığı seçilir.
  const now = defaultLabel(list, kind);
  return found.find((d) => d.label && now.endsWith(d.label)) ?? found.find((d) => !/\bchat\b/i.test(d.label)) ?? found[0];
}
