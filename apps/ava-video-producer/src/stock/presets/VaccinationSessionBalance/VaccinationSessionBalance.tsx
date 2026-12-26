import { useMemo } from "react";
import { DoseToken } from "./DoseToken";
import { getSessionLayoutFromInput } from "./getSessionLayoutFromInput/getSessionLayoutFromInput";
import { SessionCarrier } from "./SessionCarrier";
import { SessionFurniture } from "./SessionFurniture";
import { SessionHeadings } from "./SessionHeadings";
import { SessionRecipients } from "./SessionRecipients";
import { SessionTotals } from "./SessionTotals";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./VaccinationSessionBalance.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A session's dose units leave one carrier and settle in exactly one place
 * each: a recipient's pocket, the remaining tray or the loss tray. The
 * totals follow once every unit has landed.
 */
export function VaccinationSessionBalance({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const layout = useMemo(() => {
    return getSessionLayoutFromInput(input);
  }, [input]);
  return (
    <g>
      <SessionCarrier frame={frame} />
      <SessionFurniture layout={layout} frame={frame} />
      <SessionHeadings input={input} />
      <SessionRecipients recipients={layout.recipients} frame={frame} />
      {layout.units.map((route, index) => {
        return (
          <DoseToken
            key={route.id}
            route={route}
            index={index}
            numUnits={layout.units.length}
            frame={frame}
            accent={accent}
          />
        );
      })}
      <SessionTotals input={input} frame={frame} totalsAt={layout.totalsAt} />
    </g>
  );
}
