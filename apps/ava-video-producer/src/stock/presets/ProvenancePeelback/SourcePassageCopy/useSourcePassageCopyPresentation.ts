import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../ProvenancePeelback.schema.ts";
import type { ComponentProps } from "react";

type Options = {
  source: Input["sources"][number];
  selected: boolean;
  showLocators: boolean;
  accent: string;
  index: number;
  bounds: StockTextRectangle;
};

type LabelProps = ComponentProps<typeof FitText>;

type Presentation = {
  headings: LabelProps[];
  excerpt: LabelProps;
};

/** Supplies the labels SourcePassageCopy paints inside one source sheet. */
export function useSourcePassageCopyPresentation(
  options: Readonly<Options>,
): Presentation {
  const { source, selected, showLocators, accent, index, bounds } = options;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const createLabel = (
    field: "title" | "locator" | "excerpt",
    props: Pick<LabelProps, "y" | "fontSize" | "maxLines" | "color">,
  ): LabelProps => {
    return {
      ...props,
      text: source[field],
      x: 16,
      width: 368,
      breakLongWords: true,
      normalizeWhitespace: true,
      fit: {
        slotId: `sources.${index}.${field}`,
        fieldPath: ["sources", index, field],
        bounds,
      },
    };
  };
  const title = createLabel("title", {
    y: 26,
    fontSize: 14,
    maxLines: 2,
    color: selected ? accent : tokens.color.text,
  });
  const locator = createLabel("locator", {
    y: 64,
    fontSize: 12,
    maxLines: 1,
    color: tokens.color.textMuted,
  });
  const excerpt = createLabel("excerpt", {
    y: selected ? 92 : 82,
    fontSize: 14,
    maxLines: 8,
  });
  return { headings: showLocators ? [title, locator] : [title], excerpt };
}
