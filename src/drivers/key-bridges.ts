import { ARBITER_PRODUCTS, arbiterLayout, arbiterWireToMatrix } from "@openmouse/keyboard-protocol/arbiter";
import { AULA_HERO_68_XS_KEYS } from "@openmouse/keyboard-protocol/aula";
import type { KeyboardStatus } from "@openmouse/keyboard-protocol/drivers";
import { KEYCHRON_WORK_MODE, keychronKeyTarget } from "@openmouse/keyboard-protocol/keychron";
import { mchoseRapidTriggerStep } from "@openmouse/keyboard-protocol/mchose";
import type { KeySetting, Range, RapidTrigger } from "../shared/types";
import { fromModifier, fromWindowsKey } from "./key-layout";
import { round3, type Library } from "./library";

/*
 * Markaların tuş hassasiyeti metotları birbirinden farklıdır. Buradaki köprüler hepsini tek biçime çevirir:
 * her tuş bir HID kodu (usage) ve cihazdaki yeri (ref) ile bilinir, mesafeler mm'dir.
 */
export interface KeySlot {
  usage: number;
  ref: number;
  set: KeySetting;
}
export interface SlotWrite {
  ref: number;
  travel?: number | undefined;
  rt?: RapidTrigger | undefined;
}
export interface KeyBridge {
  /** full: aç/kapa ve ayrı basım-bırakma; single: tek mesafe, kapatılamaz; none: rapid trigger yok. */
  rt: "full" | "single" | "none";
  travel: Range;
  rtRange: Range;
  read(): Promise<KeySlot[]>;
  write(list: readonly SlotWrite[]): Promise<void>;
}
const FN = 0x5221;
const OFF: RapidTrigger = { enabled: false, press: 0.1, release: 0.1 };
function groupBy<T>(list: readonly T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return [...groups.values()];
}
type Made = (lib: Library, st: KeyboardStatus) => KeyBridge | null;

interface MchoseKey {
  actuation: number;
  keyMode: number;
  rapidTriggerPress: number;
  rapidTriggerRelease: number;
  pressPrecision: number;
  releasePrecision: number;
}
const mchose: Made = (lib, st) => {
  const layout = st.mchose?.layout;
  if (!st.mchose?.travel || !layout) return null;
  const profile = st.activeProfile ?? 0;
  const readAll = (): Promise<(MchoseKey | undefined)[]> => lib.call("readKeyTravel", profile);
  const toMm = (steps: number, precision: number): number => round3(steps * mchoseRapidTriggerStep(precision).stepMm);
  /** Tuşun ince hassasiyeti bu mesafeye yetmiyorsa 0,01 mm adımına geçilir. */
  const toSteps = (mm: number, precision: number): { steps: number; coarse: boolean } => {
    const step = mchoseRapidTriggerStep(precision);
    const n = mm / step.stepMm;
    return n > step.max + 1e-6 ? { steps: Math.round(mm * 100), coarse: true } : { steps: Math.round(n), coarse: false };
  };
  return {
    rt: "full",
    travel: { min: 0.1, max: 3.4, step: 0.01 },
    rtRange: { min: 0.02, max: 2, step: 0.01 },
    async read() {
      const all = await readAll();
      return layout.flatMap((k): KeySlot[] => {
        const x = all[k.index];
        if (!x) return [];
        const rt = { enabled: x.keyMode > 0, press: toMm(x.rapidTriggerPress, x.pressPrecision), release: toMm(x.rapidTriggerRelease, x.releasePrecision) };
        return [{ usage: k.usage === 0xff ? FN : k.usage, ref: k.index, set: { travel: round3(x.actuation * 0.01), rt } }];
      });
    },
    async write(list) {
      const now = await readAll();
      const updates = list.flatMap((w): Record<string, number | boolean>[] => {
        const key = now[w.ref];
        if (!key) return [];
        const update: Record<string, number | boolean> = { index: w.ref };
        if (w.travel != null) update.actuation = Math.round(w.travel * 100);
        if (w.rt) {
          if (w.rt.enabled !== key.keyMode > 0) update.rapidTrigger = w.rt.enabled;
          if (w.rt.enabled) {
            const press = toSteps(w.rt.press, key.pressPrecision);
            const release = toSteps(w.rt.release, key.releasePrecision);
            if (press.coarse) update.pressPrecision = 0;
            if (release.coarse) update.releasePrecision = 0;
            update.rapidTriggerPress = press.steps;
            update.rapidTriggerRelease = release.steps;
          }
        }
        return [update];
      });
      await lib.call("setKeyTravel", profile, updates);
    },
  };
};

const arbiter: Made = (lib, st) => {
  const a = st.arbiter;
  const product = a?.travel ? ARBITER_PRODUCTS.find((p) => p.productId === a.productId && p.protocol === a.protocol && p.vendorId === a.vendorId) : undefined;
  if (!product) return null;
  const keys = arbiterLayout(product).matrix;
  return {
    rt: "single",
    travel: { min: 0.1, max: 3.8, step: 0.1 },
    rtRange: { min: 0.1, max: 2.4, step: 0.1 },
    async read() {
      const all = await lib.call<{ make: number; break: number }[]>("readTravel");
      return all.flatMap((t, i): KeySlot[] => {
        const at = arbiterWireToMatrix(product, "travel", i);
        const usage = at == null ? 0 : fromWindowsKey(keys[at]?.keyCode);
        return usage ? [{ usage, ref: i, set: { travel: t.make / 10, rt: { enabled: true, press: t.break / 10, release: t.break / 10 } } }] : [];
      });
    },
    async write(list) {
      await lib.call(
        "setKeyTravel",
        list.map((w) => ({ index: w.ref, ...(w.travel != null ? { make: Math.round(w.travel * 10) } : {}), ...(w.rt ? { break: Math.round(w.rt.press * 10) } : {}) })),
      );
    },
  };
};

const um = (mm: number): number => Math.round(mm * 1000);
const aula: Made = (lib, st) => {
  if (!st.aula || !lib.has("readKeyTravel", "setKeyTravel", "readRapidTrigger", "setRapidTrigger")) return null;
  const system = st.aula.systemMode === "macOS" ? 1 : 0;
  const ids = AULA_HERO_68_XS_KEYS.map((k) => k.keyId);
  const usageOf = (code: number): number => (code === 0x0d000000 ? FN : code > 0xffff ? fromModifier(code >>> 16) : code);
  return {
    rt: "full",
    travel: { min: 0.1, max: 3.4, step: 0.01 },
    rtRange: { min: Math.max(0.01, (st.aula.minRtUm ?? 10) / 1000), max: 2, step: 0.01 },
    async read() {
      const travels = await lib.call<{ keyId: number; travelUm: number }[]>("readKeyTravel", 0, system, ids);
      const triggers = await lib.call<{ keyId: number; enabled: boolean; pressUm: number; releaseUm: number }[]>("readRapidTrigger", 0, system, ids);
      const travel = new Map(travels.map((x) => [x.keyId, x.travelUm]));
      const trigger = new Map(triggers.map((x) => [x.keyId, x]));
      return AULA_HERO_68_XS_KEYS.flatMap((k): KeySlot[] => {
        const v = travel.get(k.keyId);
        const x = trigger.get(k.keyId);
        if (!v || !x) return [];
        return [{ usage: usageOf(k.defaultKeycode), ref: k.keyId, set: { travel: round3(v / 1000), rt: { enabled: x.enabled, press: round3(x.pressUm / 1000), release: round3(x.releaseUm / 1000) } } }];
      });
    },
    async write(list) {
      const travels = list.flatMap((w) => (w.travel != null ? [{ keyId: w.ref, travelUm: um(w.travel) }] : []));
      const triggers = list.flatMap((w) => (w.rt ? [{ keyId: w.ref, enabled: w.rt.enabled, pressUm: um(w.rt.press), releaseUm: um(w.rt.release) }] : []));
      if (travels.length) await lib.call("setKeyTravel", 0, system, travels);
      if (triggers.length) await lib.call("setRapidTrigger", 0, system, triggers);
    },
  };
};

const aulaMagnetic: Made = (lib, st) => {
  if (!st.aulaHfd || !lib.has("readMagneticRt", "setMagneticRt", "readKeyMatrix")) return null;
  interface Cell {
    slot: number;
    kind: string;
    hidUsage?: number;
    modMask?: number;
  }
  interface Row {
    slot: number;
    axisType: number;
    actuationMm: number;
    rapidTriggerEnabled: boolean;
    pressRtMm: number;
    releaseRtMm: number;
  }
  let map: Map<number, number> | null = null;
  return {
    rt: "full",
    travel: { min: 0.1, max: 3.8, step: 0.01 },
    rtRange: { min: 0.02, max: 2, step: 0.01 },
    async read() {
      const usages = (map ??= new Map((await lib.call<Cell[]>("readKeyMatrix")).flatMap((b): [number, number][] => (b.kind === "keyboard" ? [[b.slot, b.hidUsage || fromModifier(b.modMask ?? 0)]] : []))));
      return (await lib.call<Row[]>("readMagneticRt")).flatMap((x): KeySlot[] => {
        const usage = usages.get(x.slot);
        if (!x.axisType || !usage || !(x.actuationMm > 0)) return [];
        const rt = x.rapidTriggerEnabled ? { enabled: true, press: round3(x.pressRtMm), release: round3(x.releaseRtMm) } : OFF;
        return [{ usage, ref: x.slot, set: { travel: round3(x.actuationMm), rt } }];
      });
    },
    async write(list) {
      await lib.call(
        "setMagneticRt",
        list.map((w) => ({
          slot: w.ref,
          ...(w.travel != null ? { actuationMm: w.travel } : {}),
          ...(w.rt ? { rapidTriggerEnabled: w.rt.enabled, ...(w.rt.enabled ? { pressRtMm: w.rt.press, releaseRtMm: w.rt.release } : {}) } : {}),
        })),
      );
    },
  };
};

interface MapCell {
  kind: number;
  usage: number;
  modifier: number;
}
const cellUsage = (k: MapCell): number => (k.kind === 0 ? k.usage || fromModifier(k.modifier) : 0);
/** Attack Shark K85: rapid trigger'ı açan bitin anlamı doğrulanmadığı için yalnızca tetiklenme yazılır. */
const attackShark: Made = (lib) => {
  if (!lib.has("readTravelMm", "writeTravelMm", "readKeymap")) return null;
  return {
    rt: "none",
    travel: { min: 0.1, max: 4, step: 0.1 },
    rtRange: { min: 0.1, max: 2, step: 0.1 },
    async read() {
      const map = await lib.call<MapCell[]>("readKeymap");
      const travels = await lib.call<number[]>("readTravelMm");
      return map.flatMap((k, i): KeySlot[] => {
        const usage = cellUsage(k);
        const travel = travels[i];
        return usage && travel !== undefined ? [{ usage, ref: i, set: { travel: round3(travel), rt: OFF } }] : [];
      });
    },
    async write(list) {
      for (const w of list) if (w.travel != null) await lib.call("writeTravelMm", w.ref, w.travel);
    },
  };
};
const actuationSlots: Made = (lib, st) => {
  if (!lib.has("readActuationTravel", "writeActuationSlot", "readKeymap") || !st.ui?.settingsReady) return null;
  const UNIT = 0.005;
  return {
    rt: "none",
    travel: { min: 0.1, max: 3.3, step: 0.05 },
    rtRange: { min: 0.1, max: 2, step: 0.1 },
    async read() {
      const map = await lib.call<MapCell[]>("readKeymap");
      const travels = await lib.call<number[]>("readActuationTravel");
      return map.flatMap((k, i): KeySlot[] => {
        const usage = cellUsage(k);
        const travel = travels[i];
        return usage && travel ? [{ usage, ref: i, set: { travel: round3(travel * UNIT), rt: OFF } }] : [];
      });
    },
    async write(list) {
      for (const w of list) if (w.travel != null) await lib.call("writeActuationSlot", w.ref, Math.round(w.travel / UNIT));
    },
  };
};

interface KeychronKey {
  mode: number;
  advanceMode?: number;
  distance: number;
  advancePress: number;
  advanceRelease: number;
}
interface KeychronProfile {
  global: KeychronKey;
  keys: KeychronKey[][];
}
const keychron: Made = (lib, st) => {
  if (!st.keychron || !lib.has("readProfile", "setTravel", "saveProfile", "readKeymap")) return null;
  const { unit, travel, cols } = st.keychron;
  const steps = (mm: number): number => Math.round(mm / unit);
  const step = unit < 0.01 ? 0.01 : unit;
  let map: number[][] | null = null;
  const readProfile = (): Promise<KeychronProfile> => lib.call("readProfile");
  /** Kendi ayarı olmayan tuş, klavyenin genel ayarını kullanır. */
  const settingOf = (own: KeychronKey, p: KeychronProfile): KeySetting => {
    const s = own.mode === KEYCHRON_WORK_MODE.global ? p.global : own;
    return { travel: s.distance * unit, rt: { enabled: s.mode === KEYCHRON_WORK_MODE.quickTrigger, press: s.advancePress * unit, release: s.advanceRelease * unit } };
  };
  return {
    rt: "full",
    travel: { min: travel?.min ?? 0.2, max: travel?.max ?? 3.5, step },
    rtRange: { min: Math.max(unit, 0.01), max: 2, step },
    async read() {
      const codes = (map ??= await lib.call<number[][]>("readKeymap", 0));
      const p = await readProfile();
      return codes.flatMap((row, r) =>
        row.flatMap((code, k): KeySlot[] => {
          const own = p.keys[r]?.[k];
          if (!own || own.advanceMode || code < 4 || code > 0xe7) return [];
          const s = settingOf(own, p);
          return [{ usage: code, ref: r * cols + k, set: { travel: round3(s.travel), rt: { enabled: s.rt.enabled, press: round3(s.rt.press), release: round3(s.rt.release) } } }];
        }),
      );
    },
    async write(list) {
      const p = await readProfile();
      const full = list.flatMap((w) => {
        const own = p.keys[Math.floor(w.ref / cols)]?.[w.ref % cols];
        if (!own) return [];
        const now = settingOf(own, p);
        return [{ ref: w.ref, travel: w.travel ?? now.travel, rt: w.rt ?? now.rt }];
      });
      for (const group of groupBy(full, (w) => JSON.stringify([w.travel, w.rt]))) {
        const [first] = group;
        if (!first) continue;
        await lib.call("setTravel", {
          workMode: first.rt.enabled ? KEYCHRON_WORK_MODE.quickTrigger : KEYCHRON_WORK_MODE.static,
          press: steps(first.travel),
          sensitivePress: steps(first.rt.press),
          sensitiveRelease: steps(first.rt.release),
          ...keychronKeyTarget(group.map((w) => ({ row: Math.floor(w.ref / cols), col: w.ref % cols }))),
        });
      }
      await lib.call("saveProfile");
    },
  };
};

const steelseries: Made = (lib, st) => {
  if (!st.steelseries?.profile || !lib.has("readAnalogProfile", "setActuation")) return null;
  return {
    rt: "none",
    travel: { min: 0.1, max: 4, step: 0.1 },
    rtRange: { min: 0.1, max: 2, step: 0.1 },
    async read() {
      const now = await lib.call<KeyboardStatus>("readStatus");
      return (now.steelseries?.profile?.keys ?? []).flatMap((k): KeySlot[] => (k.tenthsMm ? [{ usage: k.usage, ref: k.usage, set: { travel: k.tenthsMm / 10, rt: OFF } }] : []));
    },
    async write(list) {
      const travels = list.flatMap((w) => (w.travel != null ? [{ ref: w.ref, travel: w.travel }] : []));
      for (const group of groupBy(travels, (w) => String(w.travel))) {
        const [first] = group;
        if (first) await lib.call("setActuation", group.map((w) => w.ref), Math.round(first.travel * 10));
      }
      // setActuation yalnızca o an çalışır; klavyenin belleğine yazılmazsa çıkarılıp takılınca eski hassasiyet geri gelir.
      if (travels.length && lib.has("saveProfile")) await lib.call("saveProfile");
    },
  };
};

const BRIDGES: readonly Made[] = [mchose, arbiter, aula, aulaMagnetic, attackShark, actuationSlots, keychron, steelseries];
/** Klavyenin kendi durumundan ve metotlarından uyan köprüyü kurar; tuş hassasiyeti ayarlanamıyorsa null. */
export function keyBridge(lib: Library, st: KeyboardStatus): KeyBridge | null {
  for (const make of BRIDGES) {
    const bridge = make(lib, st);
    if (bridge) return bridge;
  }
  return null;
}
