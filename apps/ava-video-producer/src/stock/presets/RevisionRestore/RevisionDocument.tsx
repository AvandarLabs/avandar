import { isDefined, prop } from "@avandar/utils";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  RevisionCurrentLines,
  type RevisionContentLine,
} from "./RevisionCurrentLines";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  content: readonly RevisionContentLine[];
  previous: string[];
  selected: string[];
  frame: number;
  accent: string;
};
/** A page document's corner, before the theme's corner style. */
const PAGE_CORNER = 5;
/** A canvas document's corner, before the theme's corner style. */
const CANVAS_CORNER = 22;
/**
 * The current document replaces positional lines and removes change notches.
 */
export function RevisionDocument(props: Readonly<Props>): ReactNode {
  const { input, content, previous, selected, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(
    input.surface === "page" ? PAGE_CORNER : CANVAS_CORNER,
  );
  const strokeWidth = scales.stroke(tokens.stroke.default);
  return (
    <g
      data-current-content={content
        .map(prop("text"))
        .filter(isDefined)
        .join("|")}
      data-surface={input.surface}
    >
      <StockRect
        x={270}
        y={140}
        width={420}
        height={200}
        rx={radius}
        fill={tokens.color.surface}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <RevisionCurrentLines
        input={input}
        content={content}
        container={{
          left: 270,
          top: 140,
          width: 420,
          height: 200,
          radius,
          stroke: strokeWidth / 2,
        }}
        previous={previous}
        selected={selected}
        frame={frame}
      />
    </g>
  );
}
