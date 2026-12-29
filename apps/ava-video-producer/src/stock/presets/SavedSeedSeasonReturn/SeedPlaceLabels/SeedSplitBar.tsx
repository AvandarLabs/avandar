import { getAmountText } from "../SeedLabel/getAmountText";
import { RisingLabel } from "../SeedLabel/RisingLabel";
import { usePaintedWidth } from "../SeedLabel/usePaintedWidth";
import { useRisingType } from "../SeedLabel/useRisingType";
import { SEED_PLACES } from "../seedPlaces.constants";
import { SplitBarParts } from "./SplitBarParts";
import { SEED_ROWS, type SeedRows } from "./useSeedRows";
import type { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  balances: ReturnType<typeof getSeedBalancesFromInput>;
  rows: SeedRows;
};

/** The bar is as wide as the three places the kept seed ends in. */
const LEFT = SEED_PLACES.jar.left;
const WIDTH = SEED_PLACES.tray.right - LEFT;
const HEIGHT = 14;
const TOTAL_ROOM = { width: 320, maxLines: 3, height: 26 };
const NAME_LINES = { maxLines: 3, height: 26 };
/** The least distance to other rows, and between the words and the bar. */
const GAP = { rows: 4, words: 10, bar: 9 };

/**
 * The upper edge of the bar. With its words over it, it stands in the middle
 * between the names and the small print, and touches neither.
 */
function _getBarY({
  rows: { name, print },
  wordsHeight,
}: Readonly<{ rows: SeedRows; wordsHeight: number }>): number {
  const top = name.bottom + GAP.rows + wordsHeight + GAP.bar;
  const bottom = SEED_ROWS.print.baseline - print.height - GAP.rows - HEIGHT;
  return Math.min(bottom, Math.max(top, (top + bottom) / 2));
}

/**
 * All of the kept seed as one bar, cut into what is still stored, what was
 * sown and what was lost. The parts stand in the order of the places over
 * them and look like the seed there.
 */
export function SeedSplitBar({
  input: { balanceLabels, crop, showQuantities },
  balances,
  rows,
}: Readonly<Props>): ReactNode {
  const { reserve: hundredths } = balances;
  const text = getAmountText({ hundredths, unit: crop.unitLabel });
  const total = { text, room: TOTAL_ROOM };
  const { type, height } = useRisingType({ ...total, step: "md" });
  const totalWidth = usePaintedWidth({ ...total, type }) + GAP.words;
  const nameX = showQuantities ? LEFT + totalWidth : LEFT;
  const nameRoom = { ...NAME_LINES, width: LEFT + WIDTH - nameX };
  const name = { text: balanceLabels.reserved, room: nameRoom };
  const nameType = useRisingType({ ...name, step: "xs" });
  const y = _getBarY({ rows, wordsHeight: Math.max(height, nameType.height) });
  const baseline = y - GAP.bar;
  return (
    <g data-seed-split="">
      {showQuantities ? (
        <RisingLabel
          {...{ ...total, baseline, type }}
          x={LEFT}
          fit={{ slotId: "amounts.reserve", fieldPath: ["crop", "unitLabel"] }}
        />
      ) : undefined}
      <RisingLabel
        {...{ ...name, baseline }}
        x={nameX}
        type={nameType.type}
        fit={{
          slotId: "split.reserved",
          fieldPath: ["balanceLabels", "reserved"],
        }}
      />
      <SplitBarParts
        {...{ balances, y }}
        x={LEFT}
        width={WIDTH}
        height={HEIGHT}
      />
    </g>
  );
}
