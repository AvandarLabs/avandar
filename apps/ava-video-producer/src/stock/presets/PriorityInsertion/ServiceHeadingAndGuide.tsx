import { SketchedShape } from "../../primitives/SketchedShape";
import { PriorityCheckedLabel } from "./PriorityCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PriorityInsertion.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the service heading and guide in authored paint order. */
export function ServiceHeadingAndGuide(options: Readonly<Props>): ReactNode {
  return (
    <>
      <PriorityCheckedLabel slotId="serviceLabel" color={options.accent} />
      <SketchedShape
        shape={{
          kind: "path",
          d: "M80 160 l-6 10 M80 160 l6 10 M80 160 V532",
        }}
        profile={options.tokens.sketch.shape}
        stroke={options.accent}
        fill="none"
      />
    </>
  );
}
