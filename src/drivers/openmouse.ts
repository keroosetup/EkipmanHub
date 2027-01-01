import { clientSupportScore as keyboardScore, createSupportedClient as keyboardClient } from "@openmouse/keyboard-protocol/drivers";
import { clientSupportScore as mouseScore, createSupportedClient as mouseClient } from "@openmouse/protocol/drivers";
import { usbKey } from "../shared/hex";
import { isWraithW1 } from "../shared/identify";
import type { Category } from "../shared/types";
import { atkStandIn, standIn } from "./atk";
import { wrapKeyboard } from "./keyboard";
import { wrapMouse } from "./mouse";
import type { Driver, Session } from "./session";

function best(list: readonly HIDDevice[], score: (h: HIDDevice) => number): HIDDevice | null {
  const [first] = list
    .map((h) => ({ h, score: score(h) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return first?.h ?? null;
}
/** Wraith W1, aynı kimliği kullanan Incott protokolüyle doğrulanmadı; Wraith'in kendi sayfasına bırakılır. */
const wraithMouse = (h: HIDDevice): boolean => isWraithW1(h.vendorId, h.productName) || (h.vendorId === 0x093a && h.productId === 0x522c && !/incott/i.test(h.productName));

/** Aynı cihazın arayüzlerinden sürücünün en çok uyanını seçer. */
export function pickSession(interfaces: readonly HIDDevice[], category?: Category): Session | null {
  const names = new Map<HIDDevice, string>();
  const list = interfaces.map((h) => {
    const twin = atkStandIn(h);
    if (!twin) return h;
    const wrapped = standIn(h, twin.id);
    names.set(wrapped, twin.name);
    return wrapped;
  });
  // Aynı kimliği kullanan mouse ve klavye alıcıları var: kartın türü hangisiyse önce o denenir.
  const mouse = interfaces.some(wraithMouse) ? null : best(list, mouseScore);
  const keyboard = category === "mouse" && mouse ? null : best(list, keyboardScore);
  const keys = keyboard && keyboardClient(keyboard);
  if (keyboard && keys) return { kind: "keyboard", client: wrapKeyboard(keys, names.get(keyboard)) };
  const pointer = mouse && mouseClient(mouse);
  return pointer ? { kind: "mouse", client: wrapMouse(pointer) } : null;
}

/** AK820 Pro sürücüsü yalnızca numaraya bakar; aynı numaralı başka klavyeye (Huan63) yanlış komut gitmesin. */
const AK820 = new Set(["0c45:8009", "0c45:800a", "0c45:fdfd", "0c45:fefe"]);
export const openmouse: Driver = {
  id: "openmouse",
  open: async (d, hid) => {
    if (!hid.length || d.other || (AK820.has(usbKey(d)) && d.brandId !== "ajazz")) return null;
    return pickSession(hid, d.category);
  },
};
