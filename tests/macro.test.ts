import { nextName } from "../src/tools/macro";
import { expect, test } from "vitest";

test("yeni makro öncekinin adını almaz", () => {
  expect(nextName([])).toBe("Makro 1");
  expect(nextName([{ name: "Makro 1" }, { name: "Makro 3" }])).toBe("Makro 2");
});
