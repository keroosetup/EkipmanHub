/** Dışarıdan gelen (kayıt, dosya, internet) verinin denetimi: biçimi uymayan parça yok sayılır, uygulama düşmez. */
export type Parser<T> = (raw: unknown) => T | undefined;
export type Dict = Record<string, unknown>;
export const isDict = (x: unknown): x is Dict => typeof x === "object" && x !== null && !Array.isArray(x);

export const asText: Parser<string> = (x) => (typeof x === "string" ? x : undefined);
export const asNumber: Parser<number> = (x) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
export const asFlag: Parser<boolean> = (x) => (typeof x === "boolean" ? x : undefined);
export const oneOf =
  <T extends string>(...values: readonly T[]): Parser<T> =>
  (x) =>
    values.find((v) => v === x);
/** Bozuk öğeler atılır, sağlamlar kalır. */
export const listOf =
  <T>(item: Parser<T>): Parser<T[]> =>
  (x) =>
    Array.isArray(x)
      ? x.flatMap((v: unknown) => {
          const good = item(v);
          return good === undefined ? [] : [good];
        })
      : undefined;
export const mapOf =
  <T>(item: Parser<T>): Parser<Record<string, T>> =>
  (x) => {
    if (!isDict(x)) return undefined;
    const out: Record<string, T> = {};
    for (const [key, value] of Object.entries(x)) {
      const good = item(value);
      if (good !== undefined) out[key] = good;
    }
    return out;
  };
export function parseJson(text: string | null | undefined): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
