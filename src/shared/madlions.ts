import BOARDS from "./data/madlions.json";
import { hex4 } from "./hex";

/**
 * Madlions klavyeleri ATK ile aynı üretici numarasını (373b) kullanır ve çoğu kendini yalnızca "MAD68" diye tanıtır;
 * ilk sürümle V2 bu yüzden addan değil model numarasından ayrılır. Kaynak: github.com/axiren/OpenMAD.
 */
export function madName(vendorId: number, productId: number): string | null {
  const board = vendorId === 0x373b ? (BOARDS as Record<string, string>)[hex4(productId)] : undefined;
  return board ? `MADLIONS ${board}` : null;
}
