import { defineConfig } from "vitest/config";

/** tests: uygulamanın kendi denetimleri. parity: eski sürümle birebir aynı sonucu verip vermediği (eski kaynak bilgisayarda varsa). */
export default defineConfig({
  test: { include: [process.env.PARITY ? "parity/**/*.test.ts" : "tests/**/*.test.ts"], testTimeout: 600_000 },
  server: { fs: { strict: false } },
});
