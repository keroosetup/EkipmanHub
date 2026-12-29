import { liveName } from "../shared/identify";
import { shortTitle, type Product } from "../shared/products";
import type { Device } from "../shared/types";
import type { HubState } from "./hub";
import { pickOf } from "./devices";

/** Ekranda görünen ad: kullanıcının seçtiği model, yoksa cihazdan okunan ad. */
export function shownName(d: Device, s: Pick<HubState, "sessions" | "picks">): string {
  const pick = pickOf(s, d);
  return pick ? shortTitle(pick) : liveName(d, s.sessions[d.id]?.status?.name);
}
export const photoOf = (d: Device, s: Pick<HubState, "picks">): Product | undefined => pickOf(s, d) ?? d.photo;
