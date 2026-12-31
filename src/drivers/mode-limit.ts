import { modelKey } from "../shared/fingerprint";
import { pairKey } from "../shared/hex";
import { saved } from "../state/storage";

/**
 * Klavyenin gerçekte kaç ışık modu olduğu. VIA bunu söylemez; ortak listedeki 44 modun çoğu birçok klavyede yoktur.
 * Deneyerek bulunan sınır bu bilgisayarda saklanır.
 */
export interface ModeLimit {
  get(): number | undefined;
  set(n: number): void;
}
/** Gerçek klavyede denenenler. XVX M67: 18 ve üstü 17'ye düşüyor. */
const TRIED: Record<string, number> = { M67: 17 };
export function modeLimit(device: { vendorId: number; productId: number; productName?: string } | undefined): ModeLimit {
  const id = device ? modelKey(device) : "";
  const limits = saved.modeLimits.get();
  // Eski sürüm sınırı yalnızca numarayla tutuyordu.
  let own = limits[id] ?? (device ? limits[pairKey(device)] : undefined) ?? TRIED[device?.productName?.trim() ?? ""];
  return {
    get: () => own,
    set(n) {
      own = n;
      saved.modeLimits.set({ ...saved.modeLimits.get(), [id]: n });
    },
  };
}
