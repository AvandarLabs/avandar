import { propEq } from "@avandar/utils";
import { ScopeBoundary } from "./ScopeBoundary";
import { ScopeTopic } from "./ScopeTopic/ScopeTopic";
import { useScopeAperturePose } from "./useScopeAperturePose";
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
}: Readonly<Props>): ReactNode {
  const { contraction, aperture, settledAperture } =
    useScopeAperturePose(frame);
  return (
    <g>
      <ScopeBoundary {...{ input, frame, accent, aperture, settledAperture }} />
      {input.topics.map((topic, index) => {
        return (
          <ScopeTopic
            key={topic.id}
            {...{ topic, index, frame, accent }}
            contraction={contraction}
            aperture={topic.included ? aperture : undefined}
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
  );
}
