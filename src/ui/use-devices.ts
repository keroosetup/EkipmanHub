import type { Device } from "../shared/types";
import { allDevices } from "../state/devices";
import { useHub } from "../state/hub";

/** Takılı bütün cihazlar. Girdiler değişmedikçe aynı liste gelir, ekran boşuna çizilmez. */
export const useDevices = (): readonly Device[] => useHub(allDevices);
