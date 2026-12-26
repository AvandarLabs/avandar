import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useLabelStacks } from "../../primitives/useLabelStacks/useLabelStacks";
import { useQuietInk } from "../../primitives/useQuietInk";
import { getShadeAmountsFromInput } from "./getShadeAmountsFromInput";
import { SHADE_PLACES } from "./getShadeLayoutFromInput";
import { getTextFromShadeAmount } from "./getTextFromShadeAmount";
import { SHADE_CUES } from "./shadeCues.constants";
import type { getShadeLayoutFromInput } from "./getShadeLayoutFromInput";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: ReturnType<typeof getShadeLayoutFromInput>;
};

const { x, width } = SHADE_PLACES.names;

/** Labels of the total, on the same lines as its amounts. */
function _getTotalStack({
  input: { zones, copy },
  input,
  layout,
}: Readonly<Omit<Props, "frame">>) {
  const { area } = getShadeAmountsFromInput(input).total;
  const sites = zones.length === 1 ? "site" : "sites";
  const rows = [
    [`Total across ${zones.length} ${sites}`],
    [`${getTextFromShadeAmount(area)} ${copy.unit}`],
  ];
  return { rows, width, y: layout.bottom + 15, bottom: layout.bottom + 38 };
}

/** The name and the whole area of each site, and of all sites together. */
export function ShadeNames({
  input,
  frame,
  layout,
}: Readonly<Props>): ReactNode {
  const quietInk = useQuietInk();
  const stacks = [
    ...input.zones.map(({ label, areaM2 }, index) => {
      const { top, bottom } = layout.rows[index];
      const rows = [[label], [`${areaM2} ${input.copy.unit}`]];
      return { rows, width, y: top + 17, bottom: bottom - 4 };
    }),
    ...(input.showAreaBalance ? [_getTotalStack({ input, layout })] : []),
  ];
  const rooms = useLabelStacks(stacks);
  return stacks.map(({ rows }, site) => {
    const isTotal = site === input.zones.length;
    const isUnused = layout.rows[site]?.keys.length === 0;
    const color = isUnused && frame >= SHADE_CUES.sites ? quietInk : undefined;
    const slot = isTotal ? "total" : `zones.${site}`;
    const fits = [
      {
        slotId: `${slot}.label`,
        fieldPath: isTotal ? ["zones"] : ["zones", site, "label"],
      },
      { slotId: `${slot}.areaM2`, fieldPath: ["copy", "unit"] },
    ];
    const labels = fits.map((fit, row) => {
      const label = { ...rooms[site][row], text: rows[row][0], x, fit, color };
      return <LabelInRoom key={fit.slotId} {...label} />;
    });
    const { total: cue, settled: last } = SHADE_CUES;
    return (
      <CueFadeIn
        key={slot}
        {...{ frame, last }}
        cue={isTotal ? cue : 0}
        step="press"
      >
        {labels}
      </CueFadeIn>
    );
  });
}
