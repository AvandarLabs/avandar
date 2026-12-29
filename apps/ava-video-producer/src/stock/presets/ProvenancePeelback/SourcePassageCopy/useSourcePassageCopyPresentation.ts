import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSourceCopyBounds } from "../ProvenanceSource/getSourceCopyBounds";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { LabelRoom } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../ProvenancePeelback.schema";
import type { SourceCopySheet } from "../ProvenanceSource/getSourceCopyBounds";
import type { ComponentProps } from "react";

type Options = {
  source: Input["sources"][number];
  selected: boolean;
  showLocators: boolean;
  accent: string;
  index: number;
  sheet: SourceCopySheet;
};

type LabelProps = ComponentProps<typeof FitText>;
type FittedLabelProps = LabelProps & { fit: TextFitHint };

/** The room each part of the copy has: it ends above the part under it. */
const ROOMS = {
  title: { y: 26, fontSize: 14, maxLines: 2, bottom: 48 },
  locator: { y: 64, fontSize: 12, maxLines: 1, bottom: 68 },
  excerpt: { fontSize: 14, maxLines: 8 },
} as const;
/** Sheet left bare under its excerpt. */
const SHEET_PADDING = 8;

type RoomyLabelProps = FittedLabelProps &
  Pick<LabelRoom, "bottom" | "maxLines">;

type Presentation = {
  title: RoomyLabelProps;
  /** Undefined when the input hides locators. */
  locator: RoomyLabelProps | undefined;
  excerpt: RoomyLabelProps;
};

function _withSourceCopyFit({
  label,
  sheet,
  role,
}: Readonly<{
  label: FittedLabelProps;
  sheet: SourceCopySheet;
  role: ResolvedTypeStyle;
}>): FittedLabelProps {
  const wrapping = { breakLongWords: true, normalizeWhitespace: true };
  const slot = getWrappedSlotFromHint({
    ...label,
    ...wrapping,
    item: "provenance-peelback",
    role,
    tokenPath: "text.graphic.data",
    hint: label.fit,
  });
  return {
    ...label,
    ...wrapping,
    fit: { ...label.fit, bounds: getSourceCopyBounds(sheet, slot) },
  };
}

function _createSourceCopyLabel({
  options,
  role,
  field,
  props,
}: Readonly<{
  options: Readonly<Options>;
  role: ResolvedTypeStyle;
  field: "title" | "locator" | "excerpt";
  props: Pick<LabelProps, "y" | "color"> &
    Pick<LabelRoom, "bottom" | "fontSize" | "maxLines">;
}>): RoomyLabelProps {
  const { source, index, sheet } = options;
  const { bottom, maxLines, ...label } = props;
  const fitted = _withSourceCopyFit({
    label: {
      ...label,
      maxLines,
      text: source[field],
      x: 16,
      width: 368,
      fit: {
        slotId: `sources.${index}.${field}`,
        fieldPath: ["sources", index, field],
      },
    },
    sheet,
    role,
  });
  return { ...fitted, bottom, maxLines };
}

/** Supplies the labels SourcePassageCopy paints inside one source sheet. */
export function useSourcePassageCopyPresentation(
  options: Readonly<Options>,
): Presentation {
  const { selected, showLocators, accent, sheet } = options;
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const role = text.graphic.data;
  const title = _createSourceCopyLabel({
    options,
    role,
    field: "title",
    props: { ...ROOMS.title, color: selected ? accent : color.text },
  });
  const locator = _createSourceCopyLabel({
    options,
    role,
    field: "locator",
    props: { ...ROOMS.locator, color: color.textMuted },
  });
  const excerpt = _createSourceCopyLabel({
    options,
    role,
    field: "excerpt",
    props: {
      ...ROOMS.excerpt,
      y: selected ? 92 : 82,
      bottom: sheet.height - SHEET_PADDING,
    },
  });
  return { title, locator: showLocators ? locator : undefined, excerpt };
}
