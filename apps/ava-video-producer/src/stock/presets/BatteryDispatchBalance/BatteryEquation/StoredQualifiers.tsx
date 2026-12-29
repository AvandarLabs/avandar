import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryTextGroup } from "../batteryCopy/BatteryTextGroup";
import { DISPLAY_COPY } from "../batteryCopy/displayCopy.constants";
import type { EquationColumn } from "./equationColumn.types";
import type { ReactNode } from "react";

type Props = { columns: readonly EquationColumn[] };

const LINE = { y: 437, maxLines: 1, top: 420, bottom: 442 } as const;

/** Says which stored amount is from before and which from after the cycle. */
export function StoredQualifiers({ columns }: Readonly<Props>): ReactNode {
  return (
    <BatteryTextGroup
      themeSize={GraphicThemeHooks.useGraphicFontSize("xs")}
      texts={columns.flatMap(({ term: { qualifier }, x, width }) => {
        if (!qualifier) {
          return [];
        }
        const text = DISPLAY_COPY[qualifier].message;
        return [
          {
            place: { ...LINE, text, x, width },
            fit: {
              slotId: `displayCopy.${qualifier}`,
              fieldPath: ["displayCopy", qualifier],
            },
          },
        ];
      })}
    />
  );
}
