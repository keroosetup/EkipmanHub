/** Kullanıcıya aynen gösterilecek, dili çevrilmiş hata cümlesi. Diğer bütün hatalar ekrana ham çıkmaz, anlaşılır bir cümleye çevrilir. */
export class PlainError extends Error {
  override readonly name = "PlainError";
}
export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Süresi içinde bitmeyen iş hata sayılır; asıl iş arkada sürse de bekleyen kilitlenmez. */
export function withTimeout<T>(job: Promise<T>, ms: number, message: () => string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new PlainError(message())), ms);
    job.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
export const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
