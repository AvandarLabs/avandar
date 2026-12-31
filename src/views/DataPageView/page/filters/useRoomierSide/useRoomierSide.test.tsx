import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useRoomierSide } from "./useRoomierSide";

/** An element of the given height on the screen, this far from the top. */
function _makeTarget(top: number): { current: Element } {
  return {
    current: {
      getBoundingClientRect: () => {
        return { top, bottom: top + 36 };
      },
    } as Element,
  };
}

it.each([
  { where: "high in the window", share: 0.1, side: "bottom" },
  { where: "in the middle", share: 0.46, side: "bottom" },
  { where: "low in the window", share: 0.7, side: "top" },
])("finds more room $side of an element $where", ({ share, side }) => {
  const target = _makeTarget(window.innerHeight * share);
  const { result } = renderHook(() => {
    return useRoomierSide({ target, isOpen: true });
  });
  expect(result.current).toBe(side);
});

it("looks for room only as what is anchored to the element opens", () => {
  const target = _makeTarget(window.innerHeight * 0.7);
  const { result, rerender } = renderHook(
    (isOpen: boolean) => {
      return useRoomierSide({ target, isOpen });
    },
    { initialProps: false },
  );
  expect(result.current).toBe("bottom");
  rerender(true);
  expect(result.current).toBe("top");
});
