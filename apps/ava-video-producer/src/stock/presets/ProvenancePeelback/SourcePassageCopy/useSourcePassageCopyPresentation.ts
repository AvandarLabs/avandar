import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSourceCopyBounds } from "../ProvenanceSource/getSourceCopyBounds";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitText } from "../../../primitives/FitText/FitText";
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

/** A heading on two lines ends above the locator. */
const TITLE_BOTTOM = 48;

type Presentation = {
  /** The heading and where the room under it ends. */
  title: FittedLabelProps & { bottom: number };
  /** Undefined when the input hides locators. */
  locator: LabelProps | undefined;
  excerpt: LabelProps;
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
  props: Pick<LabelProps, "y" | "fontSize" | "maxLines" | "color">;
}>): FittedLabelProps {
  const { source, index, sheet } = options;
  return _withSourceCopyFit({
    label: {
      ...props,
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
}

/** Supplies the labels SourcePassageCopy paints inside one source sheet. */
export function useSourcePassageCopyPresentation(
  options: Readonly<Options>,
): Presentation {
  const { selected, showLocators, accent } = options;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic.data;
  const title = _createSourceCopyLabel({
    options,
    role,
    field: "title",
    props: {
      y: 26,
      fontSize: 14,
      maxLines: 2,
      color: selected ? accent : tokens.color.text,
    },
  });
  const locator = _createSourceCopyLabel({
    options,
    role,
    field: "locator",
    props: {
      y: 64,
      fontSize: 12,
      maxLines: 1,
      color: tokens.color.textMuted,
    },
  });
  const excerpt = _createSourceCopyLabel({
    options,
    role,
    field: "excerpt",
    props: { y: selected ? 92 : 82, fontSize: 14, maxLines: 8 },
  });
  return {
    title: { ...title, bottom: TITLE_BOTTOM },
    locator: showLocators ? locator : undefined,
    excerpt,
  };
}
