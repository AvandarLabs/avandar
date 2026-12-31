import { expect, it, vi } from "vitest";
import { getRoomierSide } from "./getRoomierSide";

it.each([
  { where: "high in the window", top: 100, side: "bottom" },
  { where: "in the middle", top: 432, side: "bottom" },
  { where: "low in the window", top: 600, side: "top" },
])("finds more room $side of an element $where", ({ top, side }) => {
  vi.stubGlobal("window", { innerHeight: 900 });
  const element = {
    getBoundingClientRect: () => {
      return { top, bottom: top + 36 };
    },
  } as Element;
  expect(getRoomierSide(element)).toBe(side);
  vi.unstubAllGlobals();
});
