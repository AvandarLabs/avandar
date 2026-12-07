import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { FitText } from "../primitives/FitText/FitText";
import { createTextFitCollector } from "../textFit/createTextFitCollector/createTextFitCollector";
import type { TextLayout } from "../../textMetrics/textMetrics.types";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  TextFitReport,
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

/** Builds a curated graphic data theme source for stockTextLayout tests. */
export function createStockTextLayoutSource(
  fontId: "figtreeStudio" | "inter" | "jetbrainsMono" = "figtreeStudio",
  numeric: "normal" | "tabular-nums" = "normal",
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          lineHeights: { md: "2" },
          other: {
            video: {
              atomic: {
                fontFamily: { primary: fontId },
                fontWeight: { custom: 700 },
                letterSpacing: { custom: 0.02 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      family: "$atomic.fontFamily.primary",
                      weight: "$atomic.fontWeight.custom",
                      numeric,
                      letterSpacing: "$atomic.letterSpacing.custom",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}

/** Builds a wrapped text slot fixture with optional field overrides. */
export function createWrappedLayoutSlot(
  extra: Partial<WrappedTextSlot> = {},
): WrappedTextSlot {
  return {
    item: "fixture",
    slotId: "row.0.label",
    fieldPath: ["rows", 0, "label"],
    tokenPath: "text.graphic.data",
    role: makeResolvedVideoThemeFromSource(createStockTextLayoutSource())
      .semantic.text.graphic.data,
    text: "iiiiiiii",
    width: 40,
    fontSize: 14,
    maxLines: 1,
    x: 20,
    y: 30,
    ...extra,
  };
}

/** Builds a single-line text slot fixture for a given size and role. */
export function createSingleLineLayoutSlot(
  fontSize: number,
  role: TextSlot["role"],
): SingleLineTextSlot {
  return {
    item: "fixture",
    slotId: "heading",
    fieldPath: ["heading"],
    tokenPath: "text.graphic.data",
    role,
    text: "W i",
    width: 200,
    fontSize,
    x: 10,
    y: 40,
    policy: "single-line" as const,
  };
}

/** Renders FitText to static SVG markup under a themed VideoThemeProvider. */
export function renderFittedSlot(
  slot: WrappedTextSlot,
  source = createStockTextLayoutSource(),
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(FitText, {
        ...slot,
        fontSize: 14,
        slotContext: slot,
      }),
    }),
  );
}

/** Collects source [start, end] index ranges for graphemes matching text. */
export function getGraphemeRangesFromLayout(
  layout: Readonly<TextLayout>,
  text: string,
): number[][] {
  return layout.lines.flatMap((line) => {
    return line.run.graphemes
      .filter((grapheme) => {
        return grapheme.text === text;
      })
      .map(({ start, end }) => {
        return [start, end];
      });
  });
}

/** Reports intrinsic layouts for the supplied slots through a collector. */
export function getReportFromSlots(
  options: Readonly<{
    item: string;
    revision: string | number;
    slots: readonly TextSlot[];
  }>,
): TextFitReport {
  const collector = createTextFitCollector(options.item);
  options.slots.forEach((slot) => {
    collector.report(slot);
  });
  return collector.toReport(options.revision);
}
