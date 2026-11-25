import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { WideStripCheckedLabel } from "./WideStripCheckedLabel";
import type { getMeasurementStripFromFrame } from "./getMeasurementStripFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getMeasurementStripFromFrame>;
  showSourceGuides: boolean;
  subjectIndex: number;
  measureIndex: number;
};

type LabelEntry = {
  slotId: string;
  x: number;
  classicWidth?: number;
};

const LABEL_REVEAL_AT = 0.92;
const LABEL_REVEAL_SPAN = 0.08;

function _getLabelGroups(
  prefix: string,
  x: number,
  progress: number,
): { primary: LabelEntry[]; revealed: LabelEntry[] } {
  return {
    primary: [
      {
        slotId: `${prefix}.subject`,
        x: x + 10,
        classicWidth: Motion.mix({ t: progress, from: 150, to: 180 }),
      },
      {
        slotId: `${prefix}.value`,
        x: x + Motion.mix({ t: progress, from: 174, to: 440 }),
        classicWidth: Motion.mix({ t: progress, from: 70, to: 190 }),
      },
    ],
    revealed: [
      {
        slotId: `${prefix}.measure`,
        x: x + Motion.mix({ t: progress, from: 10, to: 218 }),
      },
      {
        slotId: `${prefix}.unit`,
        x: x + Motion.mix({ t: progress, from: 10, to: 650 }),
      },
    ],
  };
}

/** Key copies and values keep distinct readable lanes throughout travel. */
export function MeasurementStripLabels({
  scene,
  showSourceGuides,
  subjectIndex,
  measureIndex,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, y, progress } = scene;
  const prefix = `strips.${subjectIndex}.${measureIndex}`;
  const groups = _getLabelGroups(prefix, x, progress);
  return (
    <g>
      {showSourceGuides ? (
        <g>
          <WideStripCheckedLabel slotId={`${prefix}.guide`} x={x - 30} y={y} />
        </g>
      ) : undefined}
      <g>
        {groups.primary.map((entry) => {
          return <WideStripCheckedLabel key={entry.slotId} {...entry} y={y} />;
        })}
      </g>
      <g opacity={motion.ramp(progress, LABEL_REVEAL_AT, LABEL_REVEAL_SPAN)}>
        <g>
          {groups.revealed.map((entry) => {
            return (
              <WideStripCheckedLabel key={entry.slotId} {...entry} y={y} />
            );
          })}
        </g>
      </g>
    </g>
  );
}
