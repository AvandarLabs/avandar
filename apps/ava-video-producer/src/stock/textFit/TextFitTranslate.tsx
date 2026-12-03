import { useMemo } from "react";
import {
  TextFitCollectorContext,
  useTextFitCollector,
} from "./TextFitCollectorContext";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "./textFit.types";
import type { ReactNode } from "react";

function _shiftSlot(slot: TextSlot, dx: number, dy: number): TextSlot {
  return {
    ...slot,
    x: slot.x + dx,
    y: slot.y + dy,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}

function _createShiftedCollector(
  parent: TextFitCollector,
  dx: number,
  dy: number,
): TextFitCollector {
  return {
    ...parent,
    withObstacles: () => {
      return _createShiftedCollector(parent.withObstacles(), dx, dy);
    },
    report: (slot, options) => {
      return parent.report(_shiftSlot(slot, dx, dy), options);
    },
    reportObstacle: (box) => {
      parent.reportObstacle({
        xMin: box.xMin + dx,
        xMax: box.xMax + dx,
        yMin: box.yMin + dy,
        yMax: box.yMax + dy,
      });
    },
  };
}

/**
 * Mirrors an SVG `translate(x y)` group for the text-fit collector, so text
 * and shapes inside it are measured at their position on the canvas.
 */
export function TextFitTranslate({
  x,
  y,
  children,
}: Readonly<{ x: number; y: number; children: ReactNode }>): ReactNode {
  const parent = useTextFitCollector();
  const shifted = useMemo(() => {
    return parent ? _createShiftedCollector(parent, x, y) : undefined;
  }, [parent, x, y]);
  return (
    <TextFitCollectorContext.Provider value={shifted}>
      {children}
    </TextFitCollectorContext.Provider>
  );
}
