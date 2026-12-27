import { expect, test } from "vitest";
import { nextName } from "../src/ui/MacroPage";
test("yeni makro öncekinin adını almaz", () => { expect(nextName([])).toBe("Makro 1"); expect(nextName([{ name: "Makro 1" }, { name: "Makro 3" }])).toBe("Makro 2"); });
