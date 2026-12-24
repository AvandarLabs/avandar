import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClinicShape } from "../ClinicShape";
import { useClinicLine } from "../useClinicLine";
import { LedgerTotal, type TotalName } from "./LedgerTotal";
import type { ReactNode } from "react";

/** One total, or one part of a total with the mark it has in the roster. */
type LedgerEntry = {
  name: TotalName;
  label: string;
  value: string;
};

type Props = {
  counts: "people" | "slots";
  /** The first baseline of the total. */
  y: number;
  total: LedgerEntry;
  /** What the total is made of. */
  parts: ReadonlyArray<
    LedgerEntry & { renderMark: (place: { x: number; y: number }) => ReactNode }
  >;
};

/** From one figure's baseline to the next. Three lines of words fit. */
const PITCH = 44.5;
/** The line from a total down to its parts, and where their marks stand. */
const TREE = { x: 55, right: 62, markX: 74, fall: 7 };
/** From a figure's baseline up to its middle. */
const FIGURE_RISE = 6;

/** A total with its parts under it, each joined to it by a line. */
export function LedgerGroup({
  counts,
  y,
  total,
  parts,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const line = useClinicLine("tree");
  const rows = parts.map((part, index) => {
    const baseline = y + (index + 1) * PITCH;
    return { ...part, baseline, middle: baseline - FIGURE_RISE };
  });
  const branches = rows.map(({ middle }) => {
    return `V${middle} H${TREE.right} M${TREE.x} ${middle}`;
  });
  return (
    <g>
      <LedgerTotal {...{ ...total, counts, y }} isPart={false} />
      <g data-ledger-tree={counts}>
        <ClinicShape
          shape={{
            kind: "path",
            d: `M${TREE.x} ${y + TREE.fall} ${branches.join(" ")}`,
          }}
          stroke={color.inactive}
          strokeWidth={line}
        />
      </g>
      {rows.map(({ name, label, value, baseline, middle, renderMark }) => {
        return (
          <g key={name}>
            <g data-ledger-mark={name}>
              {renderMark({ x: TREE.markX, y: middle })}
            </g>
            <LedgerTotal
              {...{ name, label, value, counts }}
              y={baseline}
              isPart
            />
          </g>
        );
      })}
    </g>
  );
}
