import { prop } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getOutreachHouseholdRevisitsTextSlots } from "./getOutreachHouseholdRevisitsTextSlots/getOutreachHouseholdRevisitsTextSlots";
import { HouseholdMap } from "./HouseholdMap";
import { OutreachLedger } from "./OutreachLedger";
import { OutreachMapCaption } from "./OutreachMapCaption";
import { OutreachSceneHeading } from "./OutreachSceneHeading";
import { OutreachWorker } from "./OutreachWorker";
import { useOutreachHouseholdRevisitsPresentation } from "./useOutreachHouseholdRevisitsPresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";
/** Fixed household universe and an ordered authored visit sequence. */
export type Props = GraphicProps & { input: Input };
/** Visits accumulate while a successful household contact stays unique. */
export function OutreachHouseholdRevisits(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const { motion, completed } = useOutreachHouseholdRevisitsPresentation(props);
  const slots = getOutreachHouseholdRevisitsTextSlots({
    input: props.input,
    theme,
  });
  const contacted = new Set(
    completed.filter(prop("contacted")).map(prop("householdId")),
  ).size;
  const visited = new Set(completed.map(prop("householdId"))).size;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g
        opacity={motion.ramp(
          props.frame,
          12,
          motion.hero,
          motion.reveal.easing,
        )}
        data-unique-contacted={contacted}
        data-unique-visited={visited}
      >
        <OutreachSceneHeading input={props.input} />
        <OutreachMapCaption input={props.input} />
        <HouseholdMap
          input={props.input}
          completed={completed}
          accent={props.accent}
        />
        <OutreachWorker
          input={props.input}
          frame={props.frame}
          accent={props.accent}
        />
        <OutreachLedger input={props.input} completed={completed} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
