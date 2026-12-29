import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Pick<
  Drawing,
  "cohort" | "color" | "input" | "shapes" | "sketch" | "stroke"
>;

const COHORT_TOTAL_FIT = {
  slotId: "displayCopy.cohortTotal",
  fieldPath: ["displayCopy", "cohortTotal"],
} as const;
const COHORT_LABEL_FIT = {
  slotId: "cohortLabel",
  fieldPath: ["cohortLabel"],
  width: 148,
  classicReference: { fontId: "arial", fontSize: 15, width: 148 },
} as const;

/** What the count is out of, beside the dots and present before it starts. */
export function CohortTotal(props: Readonly<Props>): ReactNode {
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: "M705 181 V450" }}
        profile={props.sketch.shape}
        stroke={props.color.line}
        strokeWidth={props.shapes.stroke(props.stroke.hairline)}
      />
      <Text role="question" x={748} y={329} fit={COHORT_TOTAL_FIT}>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].cohortTotal,
          values: { count: props.cohort.cohortTotal },
        })}
      </Text>
      <Text role="note" x={748} y={362} fit={COHORT_LABEL_FIT}>
        {props.input.cohortLabel}
      </Text>
      <Text
        role="pill"
        x={64}
        y={553}
        fit={{
          slotId: "displayCopy.illustrativeCohort",
          fieldPath: ["displayCopy", "illustrativeCohort"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].illustrativeCohort,
          values: { count: props.cohort.cohortTotal },
        })}
      </Text>
    </>
  );
}
