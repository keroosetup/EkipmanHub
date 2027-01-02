import { expect, test } from "vitest";
import { fitSize } from "../src/state/backdrop";

test("arka plan: büyük fotoğraf oranı bozulmadan küçülür, küçük fotoğraf büyütülmez", () => {
  expect(fitSize(6000, 4000)).toEqual({ width: 2560, height: 1707 });
  expect(fitSize(3000, 6000)).toEqual({ width: 1280, height: 2560 });
  expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  expect(fitSize(9000, 1)).toEqual({ width: 2560, height: 1 });
});
