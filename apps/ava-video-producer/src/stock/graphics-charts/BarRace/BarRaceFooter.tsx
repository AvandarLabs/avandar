import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  /** How far the race has come, from 0 to 1. */
  t: number;
};
type PeriodField = "periodTransition" | "periodFinal";
const PERIOD_POSITION = { x: 896, y: 580, anchor: "end" } as const;

function _createPeriodLabel(field: PeriodField) {
  const fit: TextFitHint = {
    slotId: `displayCopy.${field}`,
    fieldPath: ["displayCopy", field],
  };
  return {
    fit,
    text: getStockDisplayCopyFromDescriptor({
      descriptor: LEGACY_DISPLAY_COPY["bar-race"][field],
    }),
  };
}

function UnpaintedPeriodLabel({
  fit,
  text,
}: Readonly<ReturnType<typeof _createPeriodLabel>>): null {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.detail;
  if (VIDEO_FONT_REGISTRY[role.fontId].source === "curated") {
    const slot = getSingleLineSlotFromHint({
      ...PERIOD_POSITION,
      item: collector?.item ?? "stock-graphic",
      role,
      tokenPath: "text.graphic.detail",
      text,
      fontSize: role.fontSize,
      hint: fit,
    });
    measureSlotForPaint({ collector, slot });
  }
  return null;
}

/**
 * The note on the figures, and the period in one place throughout. Only the
 * settled second period is called that.
 */
export function BarRaceFooter({ t }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const isTransition = t < 1;
  const current = _createPeriodLabel(
    isTransition ? "periodTransition" : "periodFinal",
  );
  const witness = _createPeriodLabel(
    isTransition ? "periodFinal" : "periodTransition",
  );
  return (
    <>
      <Text role="data" x={64} y={580} fill={color.textMuted}>
        {getStockDisplayCopyFromDescriptor({
          descriptor:
            LEGACY_DISPLAY_COPY["bar-race"].illustrativeValuesFixed0100Scale,
        })}
      </Text>
      <Text role="detail" {...PERIOD_POSITION} fit={current.fit}>
        {current.text}
      </Text>
      <UnpaintedPeriodLabel {...witness} />
    </>
  );
}
