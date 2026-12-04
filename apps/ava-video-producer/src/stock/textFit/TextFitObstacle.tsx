import { useTextFitCollector } from "./useTextFitCollector";
import type { StockObstacleBox } from "../primitives/getBoundsClearedOfObstacles";
import type { ReactNode } from "react";

type Props = { box: StockObstacleBox };

/**
 * Tells the text-fit collector that a shape was painted at this point of the
 * paint order. Draws nothing.
 */
export function TextFitObstacle({ box }: Readonly<Props>): ReactNode {
  useTextFitCollector()?.reportObstacle(box);
  return null;
}
