import { prop } from "@avandar/utils";
import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { useLabelStacks } from "../../../primitives/useLabelStacks/useLabelStacks";
import { SHADE_PLACES } from "../getShadeLayoutFromInput";
import { getTextFromShadeAmount } from "../getTextFromShadeAmount";
import { getShadeAmountsFromInput } from "../shadeAmountHelpers";
import { SHADE_CUES } from "../shadeCues.constants";
import { ShadeAmountRow } from "./ShadeAmountRow";
import type { getShadeLayoutFromInput } from "../getShadeLayoutFromInput";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ShadeAmount } from "./ShadeAmountRow";
import type { ReactNode } from "react";

type Layout = ReturnType<typeof getShadeLayoutFromInput>;
type Props = { input: Input; frame: number; layout: Layout };

const { step, width } = SHADE_PLACES.amounts;
/** The widest an amount of a site can be, where no sign follows it. */
const SITE_WIDTH = step - 6;

/** The amounts of every site and of the total, with the room for each row. */
function _getLines({ input, layout }: Readonly<Omit<Props, "frame">>): Array<{
  amounts: ShadeAmount[];
  width: number;
  y: number;
  bottom: number;
}> {
  const { sites, total } = getShadeAmountsFromInput(input);
  const lines = sites.map((site, index) => {
    const { top } = layout.rows[index];
    const parts = ["existing", "added", "shaded", "unshaded"] as const;
    const amounts = parts.map((part): ShadeAmount => {
      return { part, text: getTextFromShadeAmount(site[part]) };
    });
    return { amounts, width: SITE_WIDTH, y: top + 14, bottom: top + 19 };
  });
  const y = layout.bottom + 15;
  const sum: ShadeAmount[] = [
    { part: "shaded", text: getTextFromShadeAmount(total.shaded), sign: "=" },
    {
      part: "unshaded",
      text: getTextFromShadeAmount(total.unshaded),
      sign: "+",
    },
  ];
  return input.showAreaBalance
    ? [...lines, { amounts: sum, width, y, bottom: y + 21 }]
    : lines;
}

/** The amounts over the bar of each site, and those of all sites together. */
export function ShadeAmounts({
  input,
  frame,
  layout,
}: Readonly<Props>): ReactNode {
  const lines = _getLines({ input, layout });
  const rooms = useLabelStacks(
    lines.map(({ amounts, ...place }) => {
      const texts = amounts.map(prop("text"));
      return { ...place, rows: [texts] };
    }),
  );
  const { amounts: amountsCue, total: totalCue, settled } = SHADE_CUES;
  return lines.map(({ amounts, bottom }, index) => {
    const isTotal = index === input.zones.length;
    const slot = isTotal ? "total" : `zones.${index}`;
    return (
      <CueFadeIn
        key={slot}
        frame={frame}
        cue={isTotal ? totalCue : amountsCue}
        last={isTotal ? settled : totalCue - 1}
        step="press"
      >
        <ShadeAmountRow
          {...{ amounts, slot }}
          room={{ ...rooms[index][0], bottom }}
          fieldPath={isTotal ? ["zones"] : ["zones", index]}
        />
      </CueFadeIn>
    );
  });
}
