import { getCueOpacity } from "../../primitives/getCueOpacity";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OPENED_BY, ROUTE_CUE, RULE_CUE } from "./detourSchedule";
import { ExceptionCallout } from "./ExceptionBranch/ExceptionCallout";
import { ExceptionCard } from "./ExceptionBranch/ExceptionCard";
import { ExceptionTrace } from "./ExceptionBranch/ExceptionTrace";
import { ExceptionCase } from "./ExceptionCase/ExceptionCase";
import { PlacedText } from "./PlacedText";
import { useCasePosition } from "./useCasePosition";
import { useDetourLayout } from "./useDetourLayout";
import { RuleGate } from "./UsualRule/RuleGate";
import { UsualRoute } from "./UsualRule/UsualRoute";
import { UsualWords } from "./UsualRule/UsualWords";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExceptionDetour.schema";
import type { ReactNode } from "react";

/** Complete authored rule and exception content. */
export type Props = GraphicProps & { input: Input };

/** A case follows the exceptional route around an intact standard rule. */
export function ExceptionDetour({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const layout = useDetourLayout(input);
  const { card, lineWidth, path } = layout;
  const { position, travelled } = useCasePosition({ frame, path });
  const opening = { frame, fullBy: OPENED_BY, step: reveal };
  return (
    <g>
      <PlacedText
        label={layout.rule}
        opacity={getCueOpacity({ ...opening, cue: RULE_CUE })}
      />
      <g opacity={getCueOpacity({ ...opening, cue: ROUTE_CUE })}>
        <UsualRoute
          frame={frame}
          id={id}
          lineWidth={lineWidth}
          showStandardReference={input.showStandardReference}
        />
        <UsualWords input={input} />
        <RuleGate frame={frame} path={path} lineWidth={lineWidth} />
      </g>
      <ExceptionCallout frame={frame} layout={layout} />
      <ExceptionCard
        {...{ frame, accent, card }}
        outcome={input.exception.outcome}
      />
      {travelled ? (
        <ExceptionTrace travelled={travelled} lineWidth={lineWidth} />
      ) : null}
      <ExceptionCase
        {...{ frame, accent, layout, position }}
        caseLabel={input.caseLabel}
      />
    </g>
  );
}
