/**
 * Shared fixtures for the literal data text tests: a theme source whose data
 * role is literal, a single-line slot over that role, and a server render.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { LiteralDataText } from "../primitives/LiteralDataText/LiteralDataText";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

/** A theme source whose graphic data role is literal, with the given family. */
export function literalSource(
  fontId = "figtreeStudio",
): ReturnType<typeof getScopedVideoThemeSource> {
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
                fontWeight: { literal: 700 },
                letterSpacing: { literal: 0.02 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      family: "$atomic.fontFamily.primary",
                      weight: "$atomic.fontWeight.literal",
                      letterSpacing: "$atomic.letterSpacing.literal",
                      numeric: "tabular-nums",
                      transform: "uppercase",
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

/** A single-line literal slot over the graphic data role of `source`. */
export function literalSlot(
  text: string,
  source = literalSource(),
): SingleLineTextSlot {
  const role =
    makeResolvedVideoThemeFromSource(source).semantic.text.graphic.data;
  return {
    item: "literal-test",
    slotId: "value",
    fieldPath: ["rows", 0, "value"],
    tokenPath: "text.graphic.data",
    policy: "single-line",
    displayPolicy: "literal-data",
    classicValidation: { policy: "unbounded" },
    text,
    role,
    fontSize: role.fontSize,
    x: 20,
    y: 30,
    width: 900,
    availableBounds: { x: 0, y: 0, width: 960, height: 600 },
  };
}

/** Server-renders one literal value, optionally checked against a slot. */
export function renderLiteral(
  value: string,
  slotContext?: SingleLineTextSlot,
  source = literalSource(),
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(LiteralDataText, {
        value,
        x: 20,
        y: 30,
        slotContext,
      }),
    }),
  );
}
