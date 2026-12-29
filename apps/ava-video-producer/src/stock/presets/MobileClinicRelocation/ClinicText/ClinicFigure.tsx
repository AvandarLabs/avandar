import { PaintedSvgText } from "../../../graphics-common/PaintedSvgText/PaintedSvgText";
import { getTypeStyleWithOpenLines } from "../../../primitives/LabelInRoom/getTypeStyleWithOpenLines";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { GraphicTextRole } from "../../../graphics-common/graphicCommon.types";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  role: GraphicTextRole;
  /** The largest size there is room for. A theme may ask for less. */
  largest: number;
  x: number;
  /** The baseline, by the size the figure ends up with. */
  getY: (fontSize: number) => number;
  anchor: "start" | "middle" | "end";
  /** The color of its role by default. */
  color?: string;
  fit: TextFitHint & { slotId: string };
};

/**
 * One figure in the font of its text role. Its line is as open as its letters
 * need, whatever line height the theme gives the role. Only the family, the
 * weight and the size of the role apply to a figure, in every font.
 */
export function ClinicFigure({
  text,
  role: roleName,
  largest,
  x,
  getY,
  anchor,
  color,
  fit,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic[roleName];
  const collector = useTextFitCollector();
  const { fontFamily, fontWeight } = role;
  const fontSize = Math.min(role.fontSize, largest);
  const place = { x, y: getY(fontSize) };
  const fill = color ?? role.color;
  const fitted = measureSlotForPaint({
    collector,
    slot: getSingleLineSlotFromHint({
      ...{ ...place, text, fontSize, anchor },
      item: collector?.item ?? "stock-graphic",
      tokenPath: `text.graphic.${roleName}`,
      role: {
        ...getTypeStyleWithOpenLines(role),
        fontStyle: undefined,
        letterSpacing: undefined,
        textTransform: undefined,
        fontVariantNumeric: undefined,
        strokeWidth: undefined,
        alpha: 1,
      },
      hint: fit,
    }),
  });
  return (
    <PaintedSvgText fitted={fitted} fill={fill}>
      <text
        {...{ ...place, fill, fontFamily, fontWeight, fontSize }}
        textAnchor={anchor}
      >
        {text}
      </text>
    </PaintedSvgText>
  );
}
