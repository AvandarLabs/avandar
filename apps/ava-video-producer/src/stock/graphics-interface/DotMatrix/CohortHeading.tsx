import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { CohortBadge } from "./CohortBadge";
import { HEADING_SIZE } from "./DotMatrix.constants";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Pick<Drawing, "accent" | "input">;

const HEADING_FIT = {
  slotId: "heading",
  fieldPath: ["heading"],
  width: 620,
  classicReference: { fontId: "arial", fontSize: 31, width: 620 },
} as const;

/** What the cohort is, and that its data is made up. */
export function CohortHeading({ accent, input }: Readonly<Props>): ReactNode {
  return (
    <>
      <Eyebrow
        fit={{
          slotId: "displayCopy.cohortMatrix",
          fieldPath: ["displayCopy", "cohortMatrix"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["dot-matrix"].cohortMatrix,
        })}
      </Eyebrow>
      <CohortBadge color={accent} />
      <Text role="title" x={64} y={118} size={HEADING_SIZE} fit={HEADING_FIT}>
        {input.heading}
      </Text>
    </>
  );
}
