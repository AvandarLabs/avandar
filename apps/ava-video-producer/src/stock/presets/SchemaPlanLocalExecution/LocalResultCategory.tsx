import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExecutionLiteral } from "./ExecutionLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { category: string; accent: string; container: TextFitContainer };

/** Paints the exact category beside its equality mark. */
export function LocalResultCategory({
  category,
  accent,
  container,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <MeasuredSvgText
        role="smallCaption"
        fit={{
          slotId: "result.equals",
          fieldPath: ["request", "selectedCategory"],
          container,
        }}
      >
        <text
          x={345}
          y={248}
          fill={accent}
          fontFamily={tokens.text.graphic.smallCaption.fontFamily}
          fontWeight={tokens.text.graphic.smallCaption.fontWeight}
          fontSize={tokens.text.graphic.smallCaption.fontSize}
        >
          {"="}
        </text>
      </MeasuredSvgText>
      <ExecutionLiteral
        fit={{
          slotId: "result.category",
          fieldPath: ["request", "selectedCategory"],
          container,
        }}
        value={category}
        x={360}
        y={248}
      />
    </>
  );
}
