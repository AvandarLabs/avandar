import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMN } from "./evidenceLayout.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  /** Whether it holds the word that overturned the guess. */
  isWord: boolean;
  /** Whether the import is held, so that nothing is done with the copy. */
  isWaiting: boolean;
  accent: string;
  background: string;
};

/** The card a copy lies on. A dashed edge marks a copy that only waits. */
export function EvidenceCopyCard({
  x,
  y,
  isWord,
  isWaiting,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const { color, dash } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const mark = isWaiting
    ? {
        "data-waiting-copy": "",
        strokeDasharray: dash.pending.join(" "),
        stroke: isWord ? color.highlight : quiet,
      }
    : { "data-kept-copy": "", stroke: isWord ? color.highlight : accent };
  return (
    <SteadyRect
      {...{ x, y, strokeWidth, ...mark }}
      width={COLUMN.width}
      height={COLUMN.height}
      fill={background}
    />
  );
}
