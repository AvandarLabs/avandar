import { FitText } from "../../primitives/FitText/FitText";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./LinkedParameterRehearsal.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  phaseField: keyof Input["phaseLabels"];
};

/** Renders the rehearsal context in authored paint order. */
export function RehearsalContext(options: Readonly<Props>): ReactNode {
  return (
    <>
      <FitText
        text={options.input.contextLabel}
        fit={{ slotId: "contextLabel", fieldPath: ["contextLabel"] }}
        x={64}
        y={48}
        width={832}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
        color={options.tokens.color.textMuted}
      />
      <FitText
        text={options.input.phaseLabels[options.phaseField]}
        fit={{
          slotId: `phaseLabels.${options.phaseField}`,
          fieldPath: ["phaseLabels", options.phaseField],
        }}
        x={64}
        y={102}
        width={832}
        fontSize={18}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
        color={options.accent}
      />
    </>
  );
}
