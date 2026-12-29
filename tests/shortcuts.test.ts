import { refreshShortcuts } from "../electron/shortcuts";
import { expect, test } from "vitest";

test("kısayolun simgesi yalnızca bizim ve elle değiştirilmemiş kısayolda yenilenir", () => {
  const exe = "C:\\P\\EkipmanHub.exe",
    run = (d: object | null) => {
      const out: { icon?: string; appUserModelId?: string }[] = [];
      const n = refreshShortcuts(
        {
          exists: () => !!d,
          read: () => d as never,
          update: (_p, x) => {
            out.push(x);
            return true;
          },
        },
        ["m"],
        exe,
        "C:\\s.ico",
      );
      return [n, out[0]?.icon, out[0]?.appUserModelId];
    };
  expect(run({ target: exe, icon: "", appUserModelId: "a" })).toEqual([1, "C:\\s.ico", "a"]);
  expect(run({ target: exe.toLowerCase(), icon: exe })[0]).toBe(1);
  expect(run({ target: exe, icon: "C:\\benim.ico" })[0]).toBe(0);
  expect(run({ target: "C:\\baska.exe", icon: "" })[0]).toBe(0);
  expect(run(null)[0]).toBe(0);
});
