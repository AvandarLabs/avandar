import { ArgumentConclusion } from "./ArgumentConclusion";
import { ArgumentConnective } from "./ArgumentConnective";
import { PremiseCard } from "./PremiseCard";
import { PremiseHeading } from "./PremiseHeading";
import { PremiseRail } from "./PremiseRail";
import { RequiredBrackets } from "./RequiredBrackets";
import { useArgumentLayout } from "./useArgumentLayout";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ArgumentBridge.schema";
import type { ReactNode } from "react";

/** Complete authored reasons and conclusion. */
export type Props = GraphicProps & {
  input: Input;
};

/**
 * Authored reasons join into one rail, which carries the connective and then
 * the conclusion. A suggestion is dashed and has no posts.
 */
export function ArgumentBridge({
  frame,
  accent,
  input,
  id,
}: Readonly<Props>): ReactNode {
  const { premises, relationship, showIndividualSupports, conclusion } = input;
  const layout = useArgumentLayout(input);
  const isSuggested = relationship === "suggests";
  const line = { frame, id, accent, isSuggested };
  return (
    <g data-relationship={relationship}>
      {premises.map((premise, index) => {
        return (
          <PremiseCard
            key={premise.id}
            frame={frame}
            id={id}
            accent={accent}
            premise={premise}
            index={index}
            numPremises={premises.length}
            layout={layout}
            hasPost={showIndividualSupports && !isSuggested}
          />
        );
      })}
      <PremiseHeading frame={frame} label={layout.heading} />
      <PremiseRail {...line} y={layout.railY} width={layout.railWidth} />
      {relationship === "requires" ? (
        <RequiredBrackets
          frame={frame}
          accent={accent}
          railY={layout.railY}
          width={layout.lineWidth}
        />
      ) : null}
      <ArgumentConnective {...line} layout={layout} />
      <ArgumentConclusion {...line} text={conclusion} layout={layout} />
    </g>
  );
}
