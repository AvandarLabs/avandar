import { getShadeAmountsFromInput } from "./getShadeAmountsFromInput";
import { getShadeLayoutFromInput } from "./getShadeLayoutFromInput";
import { ShadeAmounts } from "./ShadeAmounts/ShadeAmounts";
import { ShadeHeader } from "./ShadeHeader";
import { ShadeHeads } from "./ShadeHeads/ShadeHeads";
import { ShadeKeys } from "./ShadeKeys/ShadeKeys";
import { ShadeNames } from "./ShadeNames";
import { ShadePanel } from "./ShadePanel";
import { ShadeSite } from "./ShadeSite/ShadeSite";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

/** The authored input next to what every stock graphic gets. */
export type Props = GraphicProps & { input: Input };

/**
 * Every site is one bar for its whole area. New shade grows next to the shade
 * that was there, and then each site and all of them together say how much of
 * their ground is shaded.
 */
export function StreetShadeInstallation({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const layout = getShadeLayoutFromInput(input);
  const { total } = getShadeAmountsFromInput(input);
  return (
    <g>
      <ShadeHeader input={input} />
      <ShadePanel
        frame={frame}
        bottom={layout.bottom}
        hasTotal={input.showAreaBalance}
      />
      <ShadeHeads input={input} frame={frame} />
      {layout.rows.map((row, index) => {
        const { id } = input.zones[index];
        return <ShadeSite key={id} {...{ input, index, row, frame, accent }} />;
      })}
      <ShadeKeys input={input} frame={frame} rows={layout.rows} />
      <ShadeNames {...{ input, frame, layout }} />
      <g
        data-shaded="total"
        data-quantity={total.shaded}
        data-denominator={total.area}
      >
        <ShadeAmounts {...{ input, frame, layout }} />
      </g>
    </g>
  );
}
