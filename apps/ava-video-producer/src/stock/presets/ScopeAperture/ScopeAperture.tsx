import { propEq } from "@avandar/utils";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getScopeApertureTextSlots } from "./getScopeApertureTextSlots/getScopeApertureTextSlots";
import { ScopeBoundary } from "./ScopeBoundary";
import { ScopeTopic } from "./ScopeTopic/ScopeTopic";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ScopeAperture.schema";
import type { ReactNode } from "react";

/** Complete authored scope and membership. */
export type Props = GraphicProps & { input: Input };

/** A contracting semantic boundary selects the supplied included topics. */
export function ScopeAperture({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <StockTextSlotsContext.Provider
      value={getScopeApertureTextSlots({ input, theme })}
    >
      <g>
        <ScopeBoundary input={input} frame={frame} accent={accent} id={id} />
        {input.topics.map((topic, index) => {
          return (
            <ScopeTopic
              key={topic.id}
              topic={topic}
              index={index}
              frame={frame}
              accent={accent}
              membershipIndex={
                input.topics
                  .slice(0, index)
                  .filter(propEq("included", topic.included)).length
              }
              showExcluded={input.showExcludedTopics}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
