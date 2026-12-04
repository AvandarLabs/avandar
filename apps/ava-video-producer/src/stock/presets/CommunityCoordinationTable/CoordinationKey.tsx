import { getStockRawSlot } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicCoordinationKey } from "./ClassicCoordinationKey";
import {
  GenericCoordinationKey,
  type CoordinationKeyDataAttribute,
} from "./GenericCoordinationKey";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  x: number;
  y: number;
  fill: string;
  dataAttribute: CoordinationKeyDataAttribute;
  dataValue?: string;
  /** Must carry the container that encloses the key. */
  fit: TextFitHint;
};

type CoordinationSlotOptions = Pick<Props, "text" | "x" | "y" | "fit"> & {
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>;
  collector: ReturnType<typeof useTextFitCollector>;
};

function _getCoordinationSlot({
  text,
  x,
  y,
  fit,
  theme,
  collector,
}: Readonly<CoordinationSlotOptions>): SingleLineTextSlot {
  const base = getStockRawSlot(theme, {
    item: collector?.item ?? "community-coordination-table",
    slotId: fit.slotId ?? "key",
    fieldPath: fit.fieldPath ?? [],
    text,
    x,
    y,
    width: 18,
    anchor: "middle",
    nativeAttributes: true,
  });
  if (!fit.container) {
    throw new Error(`${fit.slotId}: a coordination key needs a container`);
  }
  return {
    ...withContainer({ slot: base, container: fit.container }),
    unsupportedGeometry: fit.unsupportedGeometry,
  };
}

/**
 * Renders one coordination key or token ordinal centred at its point,
 * preserving exact Classic SVG attributes on legacy themes.
 */
export function CoordinationKey({
  text,
  x,
  y,
  fill,
  dataAttribute,
  dataValue,
  fit,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const slotWithGeometry = _getCoordinationSlot({
    text,
    x,
    y,
    fit,
    theme,
    collector,
  });
  const measured = measureSlotForPaint({ collector, slot: slotWithGeometry });
  if (!measured) {
    return null;
  }
  if (measured.profile === "generic") {
    return (
      <GenericCoordinationKey
        slot={slotWithGeometry}
        x={x}
        y={y}
        fill={fill}
        dataAttribute={dataAttribute}
        dataValue={dataValue}
        style={measured.style}
        run={measured.layout.lines[0]?.run}
      />
    );
  }
  const classicProps = { text, x, y, fill, dataAttribute, dataValue, data };
  return <ClassicCoordinationKey {...classicProps} />;
}
