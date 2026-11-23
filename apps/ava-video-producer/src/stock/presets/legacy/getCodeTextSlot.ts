import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicTextRole } from "../../graphics-common/graphicCommon.types";

/** Resolves fixed code-study slots for pure preflight and SVG consumers. */
export function getCodeTextSlot({
  theme,
  roleName,
  size,
  ...slot
}: Readonly<{
  theme: ResolvedVideoTheme;
  roleName: GraphicTextRole;
  size?: string;
}> &
  Omit<
    SingleLineTextSlot,
    "role" | "fontSize" | "policy" | "tokenPath"
  >): SingleLineTextSlot {
  return {
    ...slot,
    policy: "single-line",
    tokenPath: `text.graphic.${roleName}`,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[roleName],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
      size,
    }),
  };
}

/** Window title geometry, including panel and traffic-light clearance. */
export function getCodeWindowTitleSlot({
  item,
  text,
  theme,
}: Readonly<{
  item: string;
  text: string;
  theme: ResolvedVideoTheme;
}>): SingleLineTextSlot {
  return getCodeTextSlot({
    item,
    slotId: "title",
    fieldPath: ["title"],
    text,
    theme,
    roleName: "footnote",
    x: 480,
    y: 144,
    anchor: "middle",
    width: 700,
    availableBounds: _getWindowBounds(theme),
    classicReference: { fontId: "courier", fontSize: 14 },
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness ||
      theme.semantic.sketch.shape.roughness
        ? "rough-pill"
        : undefined,
  });
}

function _getWindowBounds(theme: ResolvedVideoTheme): StockTextRectangle {
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const left = Math.max(
    135 + theme.components.CodeWindow.dotRadius,
    70 + inset,
  );
  const right = 890 - inset;
  return {
    x: left,
    y: 111 + inset,
    width: right - left,
    height:
      53 -
      inset -
      (theme.components.CodeWindow.dividerWidth * theme.semantic.stroke.scale) /
        2,
  };
}
