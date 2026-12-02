import { useTextFitCollector } from "./TextFitCollectorContext";
import type { StockObstacleBox } from "../primitives/getBoundsClearedOfObstacles";
import type { ReactNode } from "react";

/**
 * Tells the text-fit collector that a shape was painted at this point of the
 * paint order. Draws nothing.
 */
export function TextFitObstacle({
  box,
}: Readonly<{ box: StockObstacleBox }>): ReactNode {
  useTextFitCollector()?.reportObstacle(box);
  return null;
}
