import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getContentColorFromValue } from "../../theme/getContentColorFromValue/getContentColorFromValue";
import { SourceRow } from "./SourceRow";
import { SourceTravel } from "./SourceTravel";
import type { SourceMergeHeadingData } from "./SourceMerge.types";
import type { ReactNode } from "react";

type Props = SourceMergeHeadingData;

/**
 * The heading and every source of `SourceMerge`. All arrivals are painted
 * after all cards and lines, so a later source never covers an earlier one.
 */
export function SourceMergeHeading(options: Readonly<Props>): ReactNode {
  const { input, frame, accent, tokens } = options;
  const numSources = input.sources.length;
  const colors = input.sources.map(({ color }, index) => {
    return index === 1
      ? accent
      : getContentColorFromValue({ value: color, options: { tokens, accent } });
  });
  return (
    <>
      <Eyebrow
        fit={{
          slotId: "displayCopy.unifyTheInputs",
          fieldPath: ["displayCopy", "unifyTheInputs"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["source-merge"].unifyTheInputs,
        })}
      </Eyebrow>
      {input.sources.map((source, index) => {
        return (
          <SourceRow
            key={index}
            {...{ source, index, numSources, frame }}
            color={colors[index]}
          />
        );
      })}
      {colors.map((color, index) => {
        return (
          <SourceTravel
            key={index}
            {...{ index, numSources, frame, color }}
            showPackets={input.showPackets}
          />
        );
      })}
    </>
  );
}
