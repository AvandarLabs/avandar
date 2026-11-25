import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReturningLearnerWorktableTextSlots } from "./getReturningLearnerWorktableTextSlots/getReturningLearnerWorktableTextSlots";
import { PortfolioCarrier } from "./PortfolioCarrier";
import { PriorWorkHeading } from "./PriorWorkHeading";
import { PriorWorkSample } from "./PriorWorkSample";
import { ReturnActivities } from "./ReturnActivities";
import { ReturningCheckedLabel } from "./ReturningCheckedLabel";
import { ReturningTeacher } from "./ReturningTeacher";
import { ReturnWorktables } from "./ReturnWorktables";
import { useReturningLearnerWorktablePresentation } from "./useReturningLearnerWorktablePresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** Carries the same portfolio through absence, return and teacher additions. */
export function ReturningLearnerWorktable(props: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const presentation = useReturningLearnerWorktablePresentation(props);
  const { input, frame, accent } = props;
  const slots = getReturningLearnerWorktableTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <PriorWorkHeading input={input} frame={frame} accent={accent} />
        <ReturnWorktables
          showPortfolioTrail={input.showPortfolioTrail}
          accent={accent}
        />
        <PortfolioCarrier
          input={input}
          portfolioOffset={presentation.portfolioOffset}
          accent={accent}
        />
        {input.priorWork.map((work, index) => {
          return (
            <PriorWorkSample
              key={work.id}
              work={work}
              index={index}
              offset={presentation.portfolioOffset}
              accent={accent}
            />
          );
        })}
        <ReturningTeacher
          teacherX={presentation.teacherX}
          handX={presentation.handX}
        />
        <ReturnActivities {...presentation} />
        <ReturningCheckedLabel slotId="caption" />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
