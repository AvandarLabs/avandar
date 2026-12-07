import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { CohortLegendEntry } from "./CohortLegendEntry";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the cohort legend layer for DotMatrix. */
export function CohortLegend(props: Readonly<Props>): ReactNode {
  return (
    <>
      {props.input.groups.map((group, index) => {
        const x = 78 + index * 189;
        return (
          <CohortLegendEntry
            key={x}
            {...{ group, index, x }}
            isVisible={props.input.showLegend}
            accent={props.accent}
            inactive={props.color.inactive}
            dimmed={props.alpha.dimmed}
          />
        );
      })}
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
