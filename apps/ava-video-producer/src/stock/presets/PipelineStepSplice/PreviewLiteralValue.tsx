import { prop } from "@avandar/utils";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicPreviewValue } from "./ClassicPreviewValue";
import { GenericPreviewValue } from "./GenericPreviewValue";
import { getPreviewDisplayFromValue } from "./getPreviewDisplayFromValue";
import {
  LARGEST_MEASURED_VALUE_SIZE,
  PREVIEW_VALUE_X,
  ROOMY_PREVIEW_VALUE_SIZE,
} from "./SplicePreview/SplicePreview.constants";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  isOutput: boolean;
  y: number;
  color: string;
  container: TextFitContainer;
};

/**
 * The value as it is measured: blanks at its ends are the marks that get
 * painted, tabs and line breaks stay what they are. A curated font has neither
 * of those, so it goes on refusing a value that holds one.
 */
function _getMeasuredText(value: string): string {
  const painted = getPreviewDisplayFromValue(value).map(prop("text")).join("");
  return value.replace(/[^\t\n\r]/g, (_, index: number) => {
    return painted[index];
  });
}

/** Measures the value in the wording it is painted in. */
function useValueLayout({
  value,
  isOutput,
  y,
  container,
}: Readonly<Omit<Props, "color">>): StockTextLayout | undefined {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const collector = useTextFitCollector();
  const field = isOutput ? "outputValue" : "inputValue";
  const role = tokens.text.graphic.value;
  const fontSize =
    role.fontSize > LARGEST_MEASURED_VALUE_SIZE
      ? ROOMY_PREVIEW_VALUE_SIZE
      : role.fontSize;
  return measureSlotForPaint({
    collector,
    slot: getSingleLineSlotFromHint({
      item: collector?.item ?? "stock-graphic",
      tokenPath: "text.graphic.value",
      // A literal value keeps its own case, spacing and color.
      role: {
        ...role,
        fontSize,
        fontStyle: undefined,
        letterSpacing: undefined,
        textTransform: undefined,
        fontVariantNumeric: undefined,
        strokeWidth: undefined,
        alpha: 1,
      },
      text: _getMeasuredText(value),
      fontSize,
      x: PREVIEW_VALUE_X,
      y,
      hint: {
        slotId: `preview.${field}`,
        fieldPath: ["preview", field],
        container,
        unsupportedGeometry: tokens.sketch.box.roughness
          ? "rough-box"
          : undefined,
        classicValidation: { policy: "unbounded", allowParagraphs: true },
      },
    }),
  });
}

/**
 * Paints one supplied value on the common edge of the preview. Blanks at its
 * ends, tabs and line breaks show as quiet marks, and the accessible label
 * keeps the value as it was written.
 */
export function PreviewLiteralValue(props: Readonly<Props>): ReactNode {
  const { value, isOutput, y, color } = props;
  const fitted = useValueLayout(props);
  if (!fitted) {
    return null;
  }
  return (
    <g
      data-preview-input={isOutput ? undefined : value}
      data-preview-output={isOutput ? value : undefined}
    >
      {/* oxlint-disable-next-line video-theme/no-preset-profile-branches --
          Only a curated run carries the measured place of every glyph. */}
      {fitted.profile === "generic" ? (
        <GenericPreviewValue
          value={value}
          y={y}
          color={color}
          fitted={fitted}
        />
      ) : (
        <ClassicPreviewValue value={value} y={y} color={color} />
      )}
    </g>
  );
}
