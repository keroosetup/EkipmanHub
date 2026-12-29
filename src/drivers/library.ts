import type { Light } from "../shared/types";

/**
 * OpenMouse sürücüleri (AGPL-3.0) aynı adlı isteğe bağlı metotları paylaşır, ama her marka bunların başka bir bölümünü taşır.
 * Bu tür, "metot varsa çağır" kuralını tek yerde toplar.
 */
export class Library {
  constructor(readonly raw: object) {}
  has(...methods: readonly string[]): boolean {
    return methods.every((m) => typeof (this.raw as Record<string, unknown>)[m] === "function");
  }
  /** Metodu çağırır; yoksa hata verir. */
  async call<T = unknown>(method: string, ...args: readonly unknown[]): Promise<T> {
    const fn = (this.raw as Record<string, unknown>)[method];
    if (typeof fn !== "function") throw new Error(`Unsupported: ${method}`);
    return (await (fn as (...a: readonly unknown[]) => unknown).apply(this.raw, [...args])) as T;
  }
  /** Beklemeyen küçük okuma ("desteklenen hızlar" gibi); metot yoksa veya hata verirse undefined. */
  now<T>(method: string): T | undefined {
    const fn = (this.raw as Record<string, unknown>)[method];
    if (typeof fn !== "function") return undefined;
    try {
      return (fn as () => T).call(this.raw);
    } catch {
      return undefined;
    }
  }
  /** Tek değer yazan metot; yoksa undefined döner ki ekran o ayarı hiç göstermesin. */
  writer<T>(...methods: readonly string[]): ((value: T) => Promise<unknown>) | undefined {
    const method = methods.find((m) => this.has(m));
    return method ? (value) => this.call(method, value) : undefined;
  }
  get device(): HIDDevice | undefined {
    return (this.raw as { device?: HIDDevice }).device;
  }
}

export type Brightness = Pick<Light, "brightness">;
export const percentOf = (value: number, max: number): number => Math.round((value / max) * 100);
/** mm değerlerinde kayan nokta kırıntısı kalmasın. */
export const round3 = (n: number): number => Math.round(n * 1000) / 1000;
