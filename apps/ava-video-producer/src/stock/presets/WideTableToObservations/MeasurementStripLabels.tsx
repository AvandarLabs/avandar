import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { missingMessage } from "./WideTableToObservations.controls";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { getMeasurementStripFromFrame } from "./getMeasurementStripFromFrame";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getMeasurementStripFromFrame>;
  showSourceGuides: boolean;
  subjectIndex: number;
  measureIndex: number;
};

type GetMeasureNameLabelSlotOptions = {
  x: Readonly<Props>["scene"]["x"];
  y: Readonly<Props>["scene"]["y"];
  progress: Readonly<Props>["scene"]["progress"];
  measure: Readonly<Props>["scene"]["measure"];
};

type GetMeasureLabelSlotsOptions = {
  x: Readonly<Props>["scene"]["x"];
  y: Readonly<Props>["scene"]["y"];
  progress: Readonly<Props>["scene"]["progress"];
  measure: Readonly<Props>["scene"]["measure"];
};

type GetSubjectLabelSlotOptions = {
  x: Readonly<Props>["scene"]["x"];
  y: Readonly<Props>["scene"]["y"];
  progress: Readonly<Props>["scene"]["progress"];
  subject: Readonly<Props>["scene"]["subject"];
};

/**
 * The labels fade in over the last part of the strip's travel. Both values are
 * fractions of that travel, not frames, so tempo never scales them.
 */
const LABEL_REVEAL_AT = 0.92;

const LABEL_REVEAL_SPAN = 0.08;

/** Positions the measured value or its explicit missing-data label. */
function _getMeasurementValueLabel({
  x,
  y,
  progress,
  value,
}: Readonly<{
  x: number;
  y: number;
  progress: number;
  value: Props["scene"]["value"];
}>): NonNullable<Parameters<typeof LabelSlots>[0]["labels"]>[number] {
  return [
    value === undefined ? missingMessage.message : String(value),
    x +
      Motion.mix({
        t: progress,
        from: 174,
        to: 440,
      }),
    y,
    Motion.mix({
      t: progress,
      from: 70,
      to: 190,
    }),
    12,
    4,
  ];
}

/** Samples the subject label slot for the current authored frame. */
function _getSubjectLabelSlot({
  x,
  y,
  progress,
  subject,
}: Readonly<GetSubjectLabelSlotOptions>): NonNullable<
  Parameters<typeof LabelSlots>[0]["labels"]
>[number] {
  return [
    subject.label,
    x + 10,
    y,
    Motion.mix({
      t: progress,
      from: 150,
      to: 180,
    }),
    12,
    4,
  ];
}

/** Samples the measure name label slot for the current authored frame. */
function _getMeasureNameLabelSlot({
  x,
  y,
  progress,
  measure,
}: Readonly<GetMeasureNameLabelSlotOptions>): NonNullable<
  Parameters<typeof LabelSlots>[0]["labels"]
>[number] {
  return [
    measure.label,
    x +
      Motion.mix({
        t: progress,
        from: 10,
        to: 218,
      }),
    y,
    200,
    12,
    3,
  ];
}

/** Samples the measure label slots for the current authored frame. */
function _getMeasureLabelSlots({
  x,
  y,
  progress,
  measure,
}: Readonly<GetMeasureLabelSlotsOptions>): NonNullable<
  Parameters<typeof LabelSlots>[0]["labels"]
> {
  return [
    _getMeasureNameLabelSlot({ x, y, progress, measure }),
    [
      measure.unit,
      x +
        Motion.mix({
          t: progress,
          from: 10,
          to: 650,
        }),
      y,
      186,
      12,
      2,
    ],
  ];
}

type StripCopyProps = Pick<Props, "scene" | "subjectIndex" | "measureIndex"> & {
  bounds: StockTextRectangle;
  stripId: string;
};

function _getStripValueLabels({
  scene,
  subjectIndex,
  stripId,
  bounds,
}: Readonly<StripCopyProps>): ComponentProps<typeof LabelSlots> {
  const { x, y, progress, subject, measure, value } = scene;
  const valueIndex = subject.values.findIndex(({ measureId }) => {
    return measureId === measure.id;
  });
  const valuePath = ["subjects", subjectIndex, "values", valueIndex, "value"];
  return {
    fits: [
      {
        slotId: `${stripId}.subject`,
        fieldPath: ["subjects", subjectIndex, "label"],
        bounds,
      },
      { slotId: `${stripId}.value`, fieldPath: valuePath, bounds },
    ],
    labels: [
      _getSubjectLabelSlot({ x, y, progress, subject }),
      _getMeasurementValueLabel({ x, y, progress, value }),
    ],
  };
}

function _getStripMeasureLabels({
  scene,
  measureIndex,
  stripId,
  bounds,
}: Readonly<StripCopyProps>): ComponentProps<typeof LabelSlots> {
  const { x, y, progress, measure } = scene;
  return {
    fits: [
      {
        slotId: `${stripId}.measure`,
        fieldPath: ["measures", measureIndex, "label"],
        bounds,
      },
      {
        slotId: `${stripId}.unit`,
        fieldPath: ["measures", measureIndex, "unit"],
        bounds,
      },
    ],
    labels: _getMeasureLabelSlots({ x, y, progress, measure }),
  };
}

/** Key copies and values keep their lanes as the observation card moves. */
export function MeasurementStripLabels(props: Readonly<Props>): ReactNode {
  const { scene, showSourceGuides, subjectIndex, measureIndex } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { x, y, progress } = scene;
  const bounds = {
    x: x + 0.5,
    y: y - 21.5,
    width: scene.width - 1,
    height: 75,
  };
  const stripId = `strips.${subjectIndex}.${measureIndex}`;
  const copyProps = { scene, subjectIndex, measureIndex, bounds, stripId };
  return (
    <g>
      {showSourceGuides ? (
        <LabelSlots
          fits={[
            { slotId: `${stripId}.guide`, fieldPath: ["showSourceGuides"] },
          ]}
          labels={[
            [`${subjectIndex + 1}/${measureIndex + 1}`, x - 30, y, 28, 12, 1],
          ]}
        />
      ) : undefined}
      <LabelSlots {..._getStripValueLabels(copyProps)} />
      <g opacity={motion.ramp(progress, LABEL_REVEAL_AT, LABEL_REVEAL_SPAN)}>
        <LabelSlots {..._getStripMeasureLabels(copyProps)} />
      </g>
    </g>
  );
}
