import type { Device, KeyboardClient, MouseClient } from "../shared/types";

export type Session = { kind: "mouse"; client: MouseClient } | { kind: "keyboard"; client: KeyboardClient };
/**
 * Marka sürücüsü. Yeni bir marka eklemek için bu arayüzü uygulayan bir modül yazıp registry.ts'teki
 * listeye koymak yeterli; çekirdek ve ekranlar değişmez.
 */
export interface Driver {
  id: string;
  open(device: Device, hid: readonly HIDDevice[]): Promise<Session | null>;
}
