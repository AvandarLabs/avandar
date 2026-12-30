import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SketchedShape } from "../../primitives/SketchedShape";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./FeedbackRefinement.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  label: Array<
    | Readonly<ParentProps>["input"]["roleLabels"]["author"]
    | Readonly<ParentProps>["input"]["roleLabels"]["reviewer"]
  >[number];
  index: number;
};

/** A station's name over its bracket. */
const NAME = {
  y: 140,
  bottom: 169,
  width: 300,
  fontSize: 16,
  maxLines: 2,
} as const;

/** Renders the review role bracket in authored paint order. */
export function ReviewRoleBracket(options: Readonly<Props>): ReactNode {
  const role = options.index === 0 ? "author" : "reviewer";
  return (
    <g key={options.index}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${100 + 460 * options.index} 188 V174 H${400 + 460 * options.index} V188`,
        }}
        profile={options.tokens.sketch.shape}
        fill="none"
        stroke={options.tokens.color.line}
      />
      <LabelInRoom
        fit={{ slotId: `roleLabels.${role}`, fieldPath: ["roleLabels", role] }}
        text={options.label}
        x={250 + 460 * options.index}
        {...NAME}
        anchor="middle"
      />
    </g>
  );
}
