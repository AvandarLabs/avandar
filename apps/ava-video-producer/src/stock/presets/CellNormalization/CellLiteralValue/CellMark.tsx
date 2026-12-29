import { CELL_ARIAL_ADVANCES } from "../cellArialAdvances";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getCleanupEditRanges } from "../getCleanupEditRanges";
import type { ReactNode } from "react";

/** What changed in a value, and the color it is marked with. */
export type CellMarkRanges = {
  ranges: ReturnType<typeof getCleanupEditRanges>;
  color: string;
};

function _getMeasuredRun(layout: StockTextLayout) {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Only a curated run carries measured glyph advances. */
  return layout.profile === "generic" ? layout.layout.lines[0]?.run : undefined;
}

function _getNativeArialAdvances(
  slot: StockTextLayout["slot"],
): number[] | undefined {
  if (slot.role.fontId !== "arial" || Number(slot.role.fontWeight) !== 400) {
    return undefined;
  }
  const widths = Array.from(slot.text, (character) => {
    return CELL_ARIAL_ADVANCES[character];
  });
  if (
    widths.some((units) => {
      return units === undefined;
    })
  ) {
    return undefined;
  }
  const advances = [0];
  widths.forEach((units) => {
    advances.push(advances[advances.length - 1] + (units ?? 0) * slot.fontSize);
  });
  return advances;
}

function _getMarkSpans({
  layout,
  ranges,
}: Readonly<{
  layout: StockTextLayout;
  ranges: CellMarkRanges["ranges"];
}>) {
  if (!ranges?.length) {
    return undefined;
  }
  const run = _getMeasuredRun(layout);
  if (run) {
    if (
      run.graphemes.length !== layout.slot.text.length ||
      run.graphemes.some(({ start, end }, index) => {
        return start !== index || end !== start + 1;
      })
    ) {
      return undefined;
    }
    return ranges.map(({ start, end }) => {
      return {
        left: run.graphemes[start].x,
        right: run.graphemes[end]?.x ?? run.advance,
      };
    });
  }
  const advances = _getNativeArialAdvances(layout.slot);
  if (!advances) {
    return undefined;
  }
  return ranges.map(({ start, end }) => {
    return { left: advances[start], right: advances[end] };
  });
}

type Props = {
  layout: StockTextLayout;
  mark: CellMarkRanges;
  x: number;
  y: number;
  fontSize: number;
  markOpacity: number;
};

/** Marks behind the glyphs that changed, or behind the whole value. */
export function CellMark({
  layout,
  mark,
  x,
  y,
  fontSize,
  markOpacity,
}: Readonly<Props>): ReactNode {
  const spans = _getMarkSpans({ layout, ranges: mark.ranges });
  return (
    <g
      data-change-mark={spans ? "range" : "cell"}
      fill={mark.color}
      opacity={markOpacity}
    >
      {(spans ?? [{ left: -6, right: 376 }]).map(({ left, right }) => {
        return (
          <rect
            key={left}
            x={x + left}
            y={y - fontSize}
            width={right - left}
            height={fontSize * 1.25}
          />
        );
      })}
    </g>
  );
}
