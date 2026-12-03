import { prop } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { ShelterMotionKind } from "../ShelterUsableAreaCapacityTextGeometry";

/** Tagged axis-aligned obstacle for Shelter Usable Area Capacity. */
export type ShelterObstacle = Readonly<{
  box: StockObstacleBox;
  kind: "box" | "shape" | "static";
  motions: readonly ShelterMotionKind[];
}>;

function _createEdgesFromRect(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

function _appendShelterMotion(
  motions: readonly ShelterMotionKind[],
  motionKind: ShelterMotionKind,
): readonly ShelterMotionKind[] {
  return motions.some((existing) => {
    return existing === motionKind;
  })
    ? motions
    : [...motions, motionKind];
}

/** Shifts one shelter obstacle vertically by `+lift` with relative tagging. */
export function shiftShelterObstacleY(
  obstacle: Readonly<ShelterObstacle>,
  lift: number,
  addsRelativeEntrance: boolean,
): ShelterObstacle {
  const motions =
    addsRelativeEntrance && Math.abs(lift) > 1e-9
      ? _appendShelterMotion(obstacle.motions, "entrance")
      : !addsRelativeEntrance && obstacle.kind === "box"
        ? []
        : obstacle.motions;
  return {
    ...obstacle,
    motions,
    box: {
      xMin: obstacle.box.xMin,
      xMax: obstacle.box.xMax,
      yMin: obstacle.box.yMin + lift,
      yMax: obstacle.box.yMax + lift,
    },
  };
}

/** Shifts foreground text line bands vertically by `+lift` with motion tags. */
export function createShiftedShelterTextObstacles(
  bands: readonly StockSlotLineBox[],
  lift: number,
  motions: readonly ShelterMotionKind[],
): ShelterObstacle[] {
  return bands.map((band): ShelterObstacle => {
    return {
      box: {
        xMin: band.xMin,
        xMax: band.xMax,
        yMin: band.yMin + lift,
        yMax: band.yMax + lift,
      },
      kind: "static",
      motions,
    };
  });
}

/** Tightens `baseRect` against tagged shelter obstacle boxes. */
export function clearShelterObstacleBands(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly ShelterObstacle[],
): StockTextRectangle {
  if (bands.length === 0 || obstacles.length === 0) {
    return baseRect;
  }
  return getBoundsClearedOfObstacles({
    bands,
    initial: _createEdgesFromRect(baseRect),
    obstacles: obstacles.map(prop("box")),
  });
}

/** Checks whether `categoryRect` hits a tightened edge of `allRect`. */
export function doesShelterCategoryContribute(
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  categoryRect: Readonly<StockTextRectangle>,
): boolean {
  const baseEdges = _createEdgesFromRect(baseRect);
  const allEdges = _createEdgesFromRect(allRect);
  const categoryEdges = _createEdgesFromRect(categoryRect);
  return (
    (allEdges.left > baseEdges.left + 1e-6 &&
      Math.abs(categoryEdges.left - allEdges.left) < 1e-6) ||
    (allEdges.top > baseEdges.top + 1e-6 &&
      Math.abs(categoryEdges.top - allEdges.top) < 1e-6) ||
    (allEdges.right < baseEdges.right - 1e-6 &&
      Math.abs(categoryEdges.right - allEdges.right) < 1e-6) ||
    (allEdges.bottom < baseEdges.bottom - 1e-6 &&
      Math.abs(categoryEdges.bottom - allEdges.bottom) < 1e-6)
  );
}

/** Checks whether motion obstacles strictly tighten any edge beyond static. */
export function doesShelterMotionStrictlyTighten(
  withoutMotionRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
): boolean {
  const withoutEdges = _createEdgesFromRect(withoutMotionRect);
  const allEdges = _createEdgesFromRect(allRect);
  return (
    allEdges.left > withoutEdges.left + 1e-6 ||
    allEdges.top > withoutEdges.top + 1e-6 ||
    allEdges.right < withoutEdges.right - 1e-6 ||
    allEdges.bottom < withoutEdges.bottom - 1e-6
  );
}
