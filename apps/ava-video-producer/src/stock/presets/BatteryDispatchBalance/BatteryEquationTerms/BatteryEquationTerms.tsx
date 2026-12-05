import { Text } from "../../../graphics-common/Text";
import { FitText } from "../../../primitives/FitText/FitText";
import { BatteryEquationTermLabel } from "../BatteryEquationTermLabel/BatteryEquationTermLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = {
  terms: Array<{
    label: string;
    labelField: keyof Input["copy"];
    value: number;
    valuePath: string[];
    operator: string;
  }>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the string label with authored geometry. */
export function BatteryEquationTerms({
  terms,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {terms.map(({ label, labelField, value, valuePath, operator }, index) => {
        return (
          <g key={`term.${index}`}>
            <BatteryEquationTermLabel
              label={label}
              labelField={labelField}
              index={index}
            />
            <FitText
              text={String(value)}
              fit={{ slotId: `equation.${index}.value`, fieldPath: valuePath }}
              x={32 + index * 152}
              y={530}
              width={124}
              fontSize={12}
              maxLines={3}
              breakLongWords
              normalizeWhitespace
            />
            <Text
              fit={{
                slotId: `equation.${index}.operator`,
                fieldPath: ["cycle"],
              }}
              x={164 + index * 152}
              y={539}
              role="secondary"
              fill={tokens.color.textMuted}
            >
              {operator}
            </Text>
          </g>
        );
      })}
    </>
  );
}
