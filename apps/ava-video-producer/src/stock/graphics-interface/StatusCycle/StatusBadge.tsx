import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getPillTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import { Pill } from "../../graphics-common/Pill";
import { PillShape } from "../../graphics-common/PillShape";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { getStrokeInsetFromPaint } from "../../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

const BOX = { x: 748, y: 44, width: 148 } as const;
const LABEL = {
  slotId: "displayCopy.exampleState",
  fieldPath: ["displayCopy", "exampleState"],
} as const;

type BadgeFit = { isCurated: boolean; x: number; y: number; fits: boolean };

function useBadgeFit({
  text,
  color,
}: Readonly<{ text: string; color: string }>): BadgeFit {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const pill = GraphicThemeHooks.useGraphicProps({ name: "Pill", props: {} });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const collector = useTextFitCollector();
  const slot = getPillTextSlot({
    theme,
    text,
    color,
    ...BOX,
    identity: {
      ...LABEL,
      item: "status-cycle",
      tokenPath: "text.graphic.pill",
    },
  });
  const isCurated = VIDEO_FONT_REGISTRY[slot.role.fontId].source === "curated";
  if (!isCurated) {
    return { isCurated, x: slot.x, y: slot.y, fits: true };
  }
  const rounded = withContainer({
    slot: { ...slot, width: STOCK_TEXT_CANVAS.width, height: undefined },
    container: {
      left: BOX.x,
      top: BOX.y,
      width: BOX.width,
      height: pill.height,
      radius: shapes.corner(Math.min(pill.radius, pill.height / 2)),
      stroke: getStrokeInsetFromPaint({
        inset: 0.5,
        opacity: pill.strokeAlpha,
        color,
      }),
    },
  });
  const fits =
    measureSlotForPaint({
      collector,
      slot: { ...rounded, height: slot.height },
    }) !== undefined;
  return { isCurated, x: slot.x, y: slot.y, fits };
}

/** Paints the badge within its rounded pill outline. */
export function StatusBadge({ color }: Readonly<{ color: string }>): ReactNode {
  const text = getStockDisplayCopyFromDescriptor({
    descriptor: LEGACY_DISPLAY_COPY["status-cycle"].exampleState,
  });
  const { isCurated, x, y, fits } = useBadgeFit({ text, color });
  if (!isCurated) {
    return <Pill {...BOX} {...{ color, text }} fit={LABEL} />;
  }
  return (
    <g>
      <PillShape {...BOX} color={color} />
      {fits ? (
        <Text
          role="pill"
          {...{ x, y }}
          anchor="middle"
          fit={{ ...LABEL, skip: true }}
          fill={color}
        >
          {text}
        </Text>
      ) : null}
    </g>
  );
}
