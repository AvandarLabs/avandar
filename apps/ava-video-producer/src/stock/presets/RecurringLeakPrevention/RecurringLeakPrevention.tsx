import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRecurringLeakPreventionTextSlots } from "./getRecurringLeakPreventionTextSlots/getRecurringLeakPreventionTextSlots";
import { LeakPipe } from "./LeakPipe/LeakPipe";
import { LeakRepairWorker } from "./LeakRepairWorker/LeakRepairWorker";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RecurringLeakPrevention.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const EXAMPLE_IDS = ["labels.example"] as const;
const FIXTURE_AND_WORKER_IDS = ["fixtureLabel", "workerLabel"] as const;
const REPAIR_LABEL_IDS = ["repair.label"] as const;

type LeakCaptionSlotIds = {
  observationSlotId: string;
  phaseSlotId: string;
};

/** The retest's observation and active phase caption slot identifiers. */
function _getLeakCaptionSlotIds({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): LeakCaptionSlotIds {
  const observationSlotId =
    input.retest === "stopped"
      ? "labels.stopped"
      : input.retest === "still-leaking"
        ? "labels.continued"
        : "labels.untested";
  const phaseSlotId =
    frame < 63
      ? "labels.containment"
      : frame < 107 || input.retest === "not-tested"
        ? "labels.repair"
        : "labels.test";
  return { observationSlotId, phaseSlotId };
}

/**
 * Containment, source repair and observed retest remain separate physical
 * beats.
 */
export function RecurringLeakPrevention({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getRecurringLeakPreventionTextSlots({ input, theme });
  const { observationSlotId, phaseSlotId } = _getLeakCaptionSlotIds({
    input,
    frame,
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CheckedLabels slots={slots} ids={EXAMPLE_IDS} />
        <g opacity={motion.reveal(frame, 12)}>
          <CheckedLabels slots={slots} ids={FIXTURE_AND_WORKER_IDS} />
        </g>
        <LeakPipe input={input} frame={frame} accent={accent} />
        <LeakRepairWorker input={input} frame={frame} accent={accent} />
        {input.showPhaseCaptions ? (
          <g
            data-phase-caption="true"
            opacity={motion.ramp(frame, 39, motion.scale(10))}
          >
            <CheckedLabels slots={slots} ids={[phaseSlotId]} />
          </g>
        ) : undefined}
        <g opacity={motion.reveal(frame, 63)}>
          <CheckedLabels slots={slots} ids={REPAIR_LABEL_IDS} />
        </g>
        <g opacity={motion.reveal(frame, 107)}>
          <CheckedLabels slots={slots} ids={[observationSlotId]} />
        </g>
      </g>
    </StockTextSlotsContext.Provider>
  );
}
