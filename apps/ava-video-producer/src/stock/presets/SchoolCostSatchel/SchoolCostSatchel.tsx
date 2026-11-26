import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSchoolCostSatchelTextSlots } from "./getSchoolCostSatchelTextSlots/getSchoolCostSatchelTextSlots";
import { SatchelCheckedLabel } from "./SatchelCheckedLabel";
import { SatchelHeading } from "./SatchelHeading";
import { SatchelSetting } from "./SatchelSetting";
import { SatchelTotal } from "./SatchelTotal";
import { SatchelWorksurface } from "./SatchelWorksurface";
import { useSchoolCostSatchelPresentation } from "./useSchoolCostSatchelPresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchoolCostSatchel.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Opens the carried satchel into exactly the authored period-normalized costs.
 */
export function SchoolCostSatchel(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getSchoolCostSatchelTextSlots({ input: props.input, theme });
  const presentation = useSchoolCostSatchelPresentation(props);

  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-total={presentation.total}>
        <SatchelHeading />
        <SatchelSetting frame={props.frame} accent={props.accent} />
        <SatchelCheckedLabel slotId="sceneLabels.learner" />
        <SatchelWorksurface props={props} presentation={presentation} />
        <SatchelTotal frame={props.frame} accent={props.accent} />
        <SatchelCheckedLabel slotId="caption" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
