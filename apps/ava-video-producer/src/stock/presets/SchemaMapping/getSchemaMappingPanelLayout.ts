import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  PANEL_WIDTH,
  PANEL_TOP,
  TITLE_INSET,
  TITLE_Y,
  DIVIDER_Y,
} from "../../graphics-data/SchemaMapping/SchemaMapping.constants";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Left and right schema panel origins in the stock viewBox. */
export function getSchemaMappingPanelPosition({
  index,
  theme,
}: GetSchemaMappingPanelPositionOptions): number {
  return index === 0
    ? theme.semantic.layout.graphic.margin
    : 960 - theme.semantic.layout.graphic.margin - PANEL_WIDTH;
}
/** Schema panel title and exact divider clearance for the effective role. */
export function getSchemaMappingPanelLayout({
  title,
  index,
  theme,
}: GetSchemaMappingPanelLayoutOptions): Readonly<{
  x: number;
  title: SingleLineTextSlot;
}> {
  const x = getSchemaMappingPanelPosition({ index, theme });
  const inset =
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  const dividerInset =
    (theme.components.SchemaMapping.dividerWidth *
      theme.semantic.stroke.scale) /
    2;
  const field = index === 0 ? "sourceLabel" : "targetLabel";
  return {
    x,
    title: {
      item: "schema-mapping",
      slotId: field,
      fieldPath: [field],
      tokenPath: "text.graphic.panelTitle",
      text: title,
      ..._getStyle(theme, "panelTitle"),
      policy: "single-line",
      x: x + TITLE_INSET,
      y: TITLE_Y,
      width: 246,
      availableBounds: {
        x: Math.max(x + TITLE_INSET, x + inset),
        y: PANEL_TOP + inset,
        width:
          Math.min(x + TITLE_INSET + 246, x + PANEL_WIDTH - inset) -
          Math.max(x + TITLE_INSET, x + inset),
        height: DIVIDER_Y - dividerInset - PANEL_TOP - inset,
      },
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-pill"
        : undefined,
      classicReference: { fontId: "arial", fontSize: 23 },
    },
  };
}

type GetSchemaMappingPanelPositionOptions = Readonly<{
  index: number;
  theme: ResolvedVideoTheme;
}>;

type GetSchemaMappingPanelLayoutOptions = Readonly<{
  title: string;
  index: number;
  theme: ResolvedVideoTheme;
}>;

function _getStyle(theme: ResolvedVideoTheme, role: "panelTitle") {
  return getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic[role],
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
}
