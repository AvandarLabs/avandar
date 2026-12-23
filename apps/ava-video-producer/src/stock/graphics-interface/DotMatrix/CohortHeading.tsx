import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { CohortBadge } from "./CohortBadge";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the cohort heading layer for DotMatrix. */
export function CohortHeading({
  accent,
}: Readonly<Pick<Props, "accent">>): ReactNode {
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
    </>
  );
}
