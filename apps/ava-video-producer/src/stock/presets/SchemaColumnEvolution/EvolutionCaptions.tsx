import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

function _createCaptionFit(
  fieldPath: readonly string[],
  top: number,
  bottom: number,
): TextFitHint {
  return {
    slotId: fieldPath.join("."),
    fieldPath,
    bounds: {
      x: 0,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: bottom - top,
    },
  };
}

const TOP_FITS = (["before", "expanded"] as const).map((phase) => {
  return _createCaptionFit(
    ["phaseLabels", phase],
    0,
    EVOLUTION_TABLE.headerTop - EVOLUTION_TABLE.boxHalfStroke,
  );
});

function _createBottomFits(numEarlierRecords: number) {
  const {
    firstRowTop,
    rowPitch,
    rowHeight,
    boxHalfStroke,
    laterRowEntryOffset,
  } = EVOLUTION_TABLE;
  const settledRowBottom =
    firstRowTop + numEarlierRecords * rowPitch + rowHeight + boxHalfStroke;
  const laterFit = _createCaptionFit(
    ["phaseLabels", "later"],
    settledRowBottom,
    STOCK_TEXT_CANVAS.height,
  );
  const evidenceFit = _createCaptionFit(
    ["evidenceLabel"],
    settledRowBottom + laterRowEntryOffset,
    STOCK_TEXT_CANVAS.height,
  );
  return { laterFit, evidenceFit };
}

/** Optional version captions leave the evidence boundary visible. */
export function EvolutionCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { laterFit, evidenceFit } = _createBottomFits(
    input.earlierRecords.length,
  );
  return (
    <g>
      {input.showVersionLabels ? (
        <LabelSlots
          labels={[
            [input.phaseLabels.before, 80, 65, 375, 16, 3],
            [input.phaseLabels.expanded, 500, 65, 380, 16, 3],
          ]}
          fits={TOP_FITS}
        />
      ) : null}
      {input.showVersionLabels && frame >= 132 ? (
        <g opacity={motion.reveal(frame, 132)}>
          <LabelSlots
            labels={[[input.phaseLabels.later, 80, 520, 800, 16, 1]]}
            fits={[laterFit]}
          />
        </g>
      ) : null}
      <LabelSlots
        labels={[[input.evidenceLabel, 80, 550, 800, 12, 3]]}
        fits={[evidenceFit]}
      />
    </g>
  );
}
