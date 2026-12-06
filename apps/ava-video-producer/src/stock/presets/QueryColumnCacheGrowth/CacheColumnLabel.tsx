import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { fitTextInsideCacheGrid } from "./fitTextInsideCacheGrid";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  index: number;
  columnIndex: number;
  gridStroke: number;
  table: TextFitContainer;
};

function _getHeaderSlot(
  props: Readonly<Props>,
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
) {
  const { index, gridStroke, text, columnIndex } = props;
  return getWrappedSlotFromHint({
    item: "query-column-cache-growth",
    tokenPath: "text.graphic.data",
    role,
    text,
    ...{ x: 70 + index * 168, y: 280, width: 148, fontSize: 14, maxLines: 4 },
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: {
      slotId: `columns.${columnIndex}.label`,
      fieldPath: ["columns", columnIndex, "label"],
      bounds: {
        x: 60 + index * 168 + gridStroke,
        y: 260 + gridStroke,
        width: 168 - 2 * gridStroke,
        height: 74 - 2 * gridStroke,
      },
    },
  });
}

/** Paints a wrapped cache column heading inside the rounded grid. */
export function CacheColumnLabel(props: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const slot = fitTextInsideCacheGrid(_getHeaderSlot(props, role), props.table);
  const fitted = measureSlotForPaint({ collector, slot });
  return (
    <g>
      {fitted?.profile === "classic" ? (
        <ClassicFitText fitted={fitted} color={role.color} />
      ) : (
        fitted && (
          <GenericFitText
            fitted={fitted}
            color={role.color}
            slotId={slot.slotId}
          />
        )
      )}
    </g>
  );
}
