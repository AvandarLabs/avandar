import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LeakPipe } from "./LeakPipe/LeakPipe";
import { LeakRepairWorker } from "./LeakRepairWorker/LeakRepairWorker";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RecurringLeakPrevention.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const EXAMPLE_FITS = [
  { slotId: "labels.example", fieldPath: ["labels", "example"] },
];
const SETUP_FITS = [
  { slotId: "fixtureLabel", fieldPath: ["fixtureLabel"] },
  { slotId: "workerLabel", fieldPath: ["workerLabel"] },
];
const REPAIR_FITS = [
  { slotId: "repair.label", fieldPath: ["repair", "label"] },
];

/** The retest's observation and the caption of the current phase. */
function _getLeakLabelFits(label: keyof Input["labels"]) {
  return [{ slotId: `labels.${label}`, fieldPath: ["labels", label] }];
}

/** The retest observation and current caption are distinct input fields. */
function _getLeakCaptions({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>) {
  const observation =
    input.retest === "stopped"
      ? "stopped"
      : input.retest === "still-leaking"
        ? "continued"
        : "untested";
  const phase =
    frame < 63
      ? "containment"
      : frame < 107 || input.retest === "not-tested"
        ? "repair"
        : "test";
  return { observation, phase } as const;
}

/**
 * Containment, source repair and observed retest remain separate physical
 * beats.
 */
export function RecurringLeakPrevention(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { observation, phase } = _getLeakCaptions({ input, frame });
  return (
    <g>
      <LabelSlots
        fits={EXAMPLE_FITS}
        labels={[[input.labels.example, 60, 570, 840, 14, 2]]}
      />
      <g opacity={motion.reveal(frame, 12)}>
        <LabelSlots fits={SETUP_FITS} labels={_getSetupLabels(input)} />
      </g>
      <LeakPipe input={input} frame={frame} accent={accent} />
      <LeakRepairWorker input={input} frame={frame} accent={accent} />
      {input.showPhaseCaptions ? (
        <g
          data-phase-caption="true"
          opacity={motion.ramp(frame, 39, motion.scale(10))}
        >
          <LabelSlots
            fits={_getLeakLabelFits(phase)}
            labels={[[input.labels[phase], 330, 485, 270, 14, 3]]}
          />
        </g>
      ) : undefined}
      <g opacity={motion.reveal(frame, 63)}>
        <LabelSlots
          fits={REPAIR_FITS}
          labels={[[input.repair.label, 60, 100, 260, 16, 4]]}
        />
      </g>
      <g opacity={motion.reveal(frame, 107)}>
        <LabelSlots
          fits={_getLeakLabelFits(observation)}
          labels={[[input.labels[observation], 630, 485, 270, 16, 3]]}
        />
      </g>
    </g>
  );
}

function _getSetupLabels(
  input: Readonly<Input>,
): React.ComponentProps<typeof LabelSlots>["labels"] {
  return [
    [input.fixtureLabel, 340, 145, 320, 18, 3],
    [input.workerLabel, 60, 475, 250, 16, 4],
  ];
}
