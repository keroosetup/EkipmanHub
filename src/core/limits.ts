/** Klavyenin gerçekte kaç ışık modu olduğu. VIA bunu söylemez; ortak listedeki 44 modun çoğu birçok klavyede yoktur. */
const KEY = "uph.modlar";
/** Gerçek klavyede denenenler. XVX M67: 18 ve üstü 17'ye düşüyor (27.12.2026). */
const TRIED: Record<string, number> = { M67: 17 };
const load = (): Record<string, number> => { try { return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number> | null) ?? {}; } catch { return {}; } };
export const modeLimit = (d: { vendorId: number; productId: number; productName?: string } | undefined): { get(): number | undefined; set(n: number): void } => {
  const id = d ? `${d.vendorId}:${d.productId}` : ""; let own = load()[id] ?? TRIED[d?.productName?.trim() ?? ""];
  return { get: () => own, set: (n) => { own = n; try { localStorage.setItem(KEY, JSON.stringify({ ...load(), [id]: n })); } catch { /* bu açılışta geçerli olur */ } } };
};
