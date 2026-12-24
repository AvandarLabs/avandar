import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Pill } from "../../graphics-common/Pill";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { HEADING_SIZE } from "./BarRace.constants";
import type { Props as BarRaceProps } from "./BarRace.types";
import type { ReactNode } from "react";

type Props = Pick<BarRaceProps, "input" | "accent">;

/** Renders the bar race heading layer for BarRace. */
export function BarRaceHeading(options: Readonly<Props>): ReactNode {
  return (
    <>
      <Eyebrow>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["bar-race"].rankingInMotion,
        })}
      </Eyebrow>
      <Pill
        x={748}
        y={44}
        width={148}
        text={getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["bar-race"].fictionalData,
        })}
        color={options.accent}
      />
      <Text
        role="title"
        x={64}
        y={112}
        size={HEADING_SIZE}
        fit={{
          slotId: "heading",
          fieldPath: ["heading"],
          width: 832,
          classicReference: { fontId: "arial", fontSize: 29 },
        }}
      >
        {options.input.heading}
      </Text>
    </>
  );
}
