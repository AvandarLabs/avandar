import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getStockRawSlot } from "../../primitives/stockTextSlots";
import { withContainer } from "../../textFit/getSlotFromFitHint";
import { useTextFitCollector } from "../../textFit/TextFitCollectorContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicCoordinationKey } from "./ClassicCoordinationKey";
import {
  GenericCoordinationKey,
  type CoordinationKeyDataAttribute,
} from "./GenericCoordinationKey";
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

const ITEM = "community-coordination-table";

function _getCoordinationSlot(
  props: Readonly<Props>,
  theme: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>,
  collector: ReturnType<typeof useTextFitCollector>,
) {
  const { text, x, y, fit } = props;
  const base = getStockRawSlot(theme, {
    item: collector?.item ?? ITEM,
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
    ...withContainer(base, fit.container),
    unsupportedGeometry: fit.unsupportedGeometry,
  };
}

/**
 * Renders one coordination key or token ordinal centred at its point,
 * preserving exact Classic SVG attributes on legacy themes.
 */
export function CoordinationKey(props: Readonly<Props>): ReactNode {
  const { text, x, y, fill, dataAttribute, dataValue } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const slotWithGeometry = _getCoordinationSlot(props, theme, collector);
  const measured = collector
    ? collector.report(slotWithGeometry)
    : getStockTextLayoutFromSlot(slotWithGeometry);
  if (!measured.ok) {
    if (collector) {
      return null;
    }
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericCoordinationKey
        slot={slotWithGeometry}
        x={x}
        y={y}
        fill={fill}
        dataAttribute={dataAttribute}
        dataValue={dataValue}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  const classicProps = { text, x, y, fill, dataAttribute, dataValue, data };
  return <ClassicCoordinationKey {...classicProps} />;
}
