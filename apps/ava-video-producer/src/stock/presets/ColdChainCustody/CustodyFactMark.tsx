import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyShape } from "./CustodyShape";
import { useCustodyLine } from "./useCustodyLine";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Checkpoint = Input["crates"][number]["checkpoints"][number];

/** One recorded fact and what was recorded. */
export type CustodyFact =
  | { kind: "monitoring"; value: Checkpoint["state"] }
  | { kind: "acknowledgement"; value: boolean }
  | { kind: "seal"; value: Checkpoint["seal"] };

type Props = CustodyFact & { x: number; y: number; accent: string };

/** The dash of an acknowledgement box left unticked; no theme step draws it. */
const UNACKNOWLEDGED_DASH = "2 2";

/**
 * A monitoring fact as a square, triangle, or dash; a seal as a diamond, or
 * two jagged halves once broken.
 */
function _buildFactMarkPath({
  kind,
  value,
}: Readonly<{ kind: "monitoring" | "seal"; value: string }>): string {
  if (kind === "monitoring") {
    return value === "logged"
      ? "M-5 -5 h10 v10 h-10 Z"
      : value === "review"
        ? "M0 -6 l6 11 h-12 Z"
        : "M-5 0 h10";
  }
  return value === "broken"
    ? "M-4 -5 l4 4 -4 2 4 4 M4 -5 l-4 4 4 2 -4 4"
    : "M0 -6 l6 6 -6 6 -6 -6 Z";
}

/**
 * The symbol of one recorded fact. The rows and the legend draw the same one,
 * so the legend explains exactly what stands in the rows.
 */
export function CustodyFactMark({
  x,
  y,
  accent,
  kind,
  value,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const line = useCustodyLine("mark");
  if (kind === "acknowledgement") {
    return (
      <CustodyShape
        shape={{ kind: "rect", x: x - 4.5, y: y - 5, width: 9, height: 10 }}
        fill={value ? accent : "none"}
        stroke={tokens.color.text}
        strokeWidth={line}
        strokeDasharray={value ? undefined : UNACKNOWLEDGED_DASH}
      />
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <CustodyShape
        shape={{ kind: "path", d: _buildFactMarkPath({ kind, value }) }}
        fill="none"
        stroke={
          value === "logged" || value === "intact"
            ? accent
            : tokens.color.highlight
        }
        strokeWidth={line}
        strokeDasharray={
          value === "unknown" ? atomic.dash.dot.join(" ") : undefined
        }
      />
    </g>
  );
}
