import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import {
  getBatteryTextLayout,
  type BatteryTextPlace,
} from "../batteryCopy/getBatteryTextLayout";
import { getFontSizeFromPlaces } from "../batteryCopy/getFontSizeFromPlaces";
import { EquationAmounts } from "./EquationAmounts";
import { StoredQualifiers } from "./StoredQualifiers";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryTerm } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { EquationColumn } from "./equationColumn.types";
import type { ReactNode } from "react";

type Props = {
  terms: readonly BatteryTerm[];
  /** Amounts are written down only once the cycle is over. */
  isSettled: boolean;
  copy: Input["copy"];
};

const COLUMN = { x: 32, pitch: 152, width: 124 } as const;
const CAPTION_LINE = { y: 455, maxLines: 4, top: 443, bottom: 506 } as const;
/** From the last line of the longest caption to the amounts. */
const AMOUNT_DROP = 28;
/** The least room between the captions and the amounts. */
const AMOUNT_GAP = 2;

/**
 * The account of the cycle. Its captions wait in place from the start, and
 * all amounts appear together once the battery is at rest. Loss terms stay
 * when their channels are hidden or empty.
 */
export function BatteryEquation({
  terms,
  isSettled,
  copy,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const columns = terms.map((term, index): EquationColumn => {
    const x = COLUMN.x + index * COLUMN.pitch;
    return { term, x, width: COLUMN.width };
  });
  const places = columns.map(({ term, x, width }): BatteryTextPlace => {
    return { ...CAPTION_LINE, text: copy[term.labelField], x, width };
  });
  const getPlaces = () => {
    return places;
  };
  const fontSize = getFontSizeFromPlaces({ getPlaces, role });
  const captions = places.map((place) => {
    return getBatteryTextLayout({ box: { ...place, fontSize }, role });
  });
  const line = {
    y: Math.max(...captions.map(prop("lastBaseline"))) + AMOUNT_DROP,
    top: Math.max(...captions.map(prop("lowest"))) + AMOUNT_GAP,
  };
  return (
    <g data-energy-equation="true">
      <StoredQualifiers columns={columns} />
      {columns.map(({ term: { labelField } }, index) => {
        const slotId = `equation.${index}.label`;
        return (
          <BatteryText
            key={slotId}
            box={{ ...places[index], fontSize }}
            fit={{ slotId, fieldPath: ["copy", labelField] }}
          />
        );
      })}
      {isSettled ? <EquationAmounts {...{ columns, line }} /> : undefined}
    </g>
  );
}
