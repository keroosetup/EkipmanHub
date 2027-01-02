import { sameText } from "../shared/fingerprint";
import type { Device } from "../shared/types";
import { demo } from "./demo";
import { openmouse } from "./openmouse";
import { rampage } from "./rampage";
import type { Driver, Session } from "./session";

/** Deneme sırası: özel sürücüler, sonra ortak protokol ailesi. */
export const DRIVERS: readonly Driver[] = [demo, rampage, openmouse];

async function interfacesOf(device: Device): Promise<HIDDevice[]> {
  if (device.demo || typeof navigator === "undefined" || !navigator.hid) return [];
  const all = (await navigator.hid.getDevices()).filter((h) => h.vendorId === device.vendorId && h.productId === device.productId);
  // Aynı numaralı başka marka da takılıysa ayar yalnızca adı tutana gider. Adı tutan yoksa ada bakılmaz.
  const own = all.filter((h) => sameText(h.productName, device.told));
  return own.length ? all.filter((h) => !h.productName || own.includes(h)) : all;
}
/** Cihazın sürücüsü; yoksa null (genel cihaz ekranı gösterilir). */
export async function resolveDriver(device: Device, drivers: readonly Driver[] = DRIVERS): Promise<Session | null> {
  const hid = await interfacesOf(device);
  for (const driver of drivers) {
    const session = await driver.open(device, hid);
    if (session) return session;
  }
  return null;
}
