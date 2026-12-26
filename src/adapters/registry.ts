import type { KeyboardClient, MouseClient, Peripheral } from "../core/types";
import { createDemoKeyboard, createDemoMouse, DEMO_KEYBOARD, DEMO_MOUSE } from "./demo";
import { openmouse } from "./openmouse";
import { rampage } from "./rampage";

export type Session = { kind: "mouse"; client: MouseClient } | { kind: "keyboard"; client: KeyboardClient };

/**
 * Marka sürücüsü. Yeni bir marka eklemek için bu arayüzü uygulayan bir modül yazıp
 * DRIVERS listesine koymak yeterli; çekirdek ve ekranlar değişmez.
 */
export interface DriverModule {
  id: string;
  /** Katalogda "ayarlanabilir" gösterilecek marka kimlikleri. */
  brandIds: readonly string[];
  /** Çözümleme sırası: birebir VID/PID → ortak protokol ailesi. */
  level: "exact" | "family";
  open(device: Peripheral, hid: readonly HIDDevice[]): Promise<Session | null>;
}

const demo: DriverModule = {
  id: "demo", brandIds: [], level: "exact",
  open: async (d) => d.id === DEMO_MOUSE.id ? { kind: "mouse", client: createDemoMouse() } : d.id === DEMO_KEYBOARD.id ? { kind: "keyboard", client: createDemoKeyboard() } : null,
};

export const DRIVERS: DriverModule[] = [demo, rampage, openmouse];
export const brandHasDriver = (id: string): boolean => DRIVERS.some((d) => d.brandIds.includes(id));

/** Fallback zinciri: birebir eşleşme → protokol ailesi → null (genel cihaz ekranı). */
export async function resolveDriver(device: Peripheral, drivers: readonly DriverModule[] = DRIVERS): Promise<Session | null> {
  let hid: HIDDevice[] = [];
  if (!device.demo && typeof navigator !== "undefined" && navigator.hid) {
    hid = (await navigator.hid.getDevices()).filter((h) => h.vendorId === device.vendorId && h.productId === device.productId);
  }
  for (const level of ["exact", "family"] as const) {
    for (const driver of drivers.filter((d) => d.level === level)) {
      const session = await driver.open(device, hid);
      if (session) return session;
    }
  }
  return null;
}
