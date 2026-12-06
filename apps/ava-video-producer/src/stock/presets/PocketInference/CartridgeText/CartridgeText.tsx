import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CartridgePlaceholder } from "./CartridgePlaceholder";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input; y: number };
/** Model identity and optional detail sit on the resident cartridge face. */
export function CartridgeText({ input, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (!input.showLabels) {
    return <CartridgePlaceholder y={y} />;
  }
  const container = {
    left: 202,
    top: y,
    width: 556,
    height: 72,
    radius: scales.corner(6),
    stroke: 0.5,
  };
  const labels = _createCartridgeLabels(input, y, tokens.color);
  return (
    <g>
      {labels.map(({ field, ...label }) => {
        return (
          <FitText
            key={label.x}
            {...label}
            fit={{
              slotId: `model.${field}`,
              fieldPath: ["model", field],
              container,
            }}
            normalizeWhitespace
            breakLongWords
          />
        );
      })}
    </g>
  );
}

function _createCartridgeLabels(
  input: Input,
  y: number,
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"],
) {
  return [
    {
      field: "label",
      text: input.model.label,
      x: 220,
      y: y + 24,
      width: 300,
      fontSize: 14 as const,
      maxLines: 2,
      color: color.text,
    },
    {
      field: "detail",
      text: input.model.detail,
      x: 544,
      y: y + 18,
      width: 198,
      fontSize: 12 as const,
      maxLines: 3,
      color: color.textMuted,
    },
  ];
}
