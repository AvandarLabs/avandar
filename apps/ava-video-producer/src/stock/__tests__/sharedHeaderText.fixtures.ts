import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getPillTextSlot } from "../graphics-common/getSharedGraphicTextSlots";
import { Pill } from "../graphics-common/Pill";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Curated font identifiers used by shared header text integration tests. */
export type SharedHeaderFontId = "figtreeStudio" | "inter" | "jetbrainsMono";

/** Mutable shallow copy of ResolvedVideoTheme for header geometry tests. */
export type MutableSharedHeaderTheme = Omit<
  ResolvedVideoTheme,
  "semantic" | "components"
> & {
  semantic: Omit<ResolvedVideoTheme["semantic"], "text"> & {
    text: Omit<ResolvedVideoTheme["semantic"]["text"], "graphic"> & {
      graphic: {
        -readonly [
          Key in keyof ResolvedVideoTheme["semantic"]["text"]["graphic"]
        ]: ResolvedVideoTheme["semantic"]["text"]["graphic"][Key];
      };
    };
  };
  components: Omit<ResolvedVideoTheme["components"], "Pill"> & {
    Pill: {
      -readonly [
        Key in keyof ResolvedVideoTheme["components"]["Pill"]
      ]: ResolvedVideoTheme["components"]["Pill"][Key];
    };
  };
};

/** Builds a scoped theme source with curated pill, eyebrow, and caption. */
export function createSharedHeaderSource(
  fontId: SharedHeaderFontId = "figtreeStudio",
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: DEFAULT_VIDEO_THEME_SOURCE,
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: { fontFamily: { pillTest: fontId } },
              semantic: {
                text: {
                  graphic: {
                    pill: {
                      family: "$atomic.fontFamily.pillTest",
                      lineHeight: 1.5,
                    },
                    eyebrow: {
                      family: "$atomic.fontFamily.pillTest",
                      lineHeight: 1.5,
                    },
                    caption: {
                      family: "$atomic.fontFamily.pillTest",
                      lineHeight: 1.5,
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

/** Resolves a mutable shallow copy of the curated shared header video theme. */
export function createSharedHeaderTheme(
  fontId?: SharedHeaderFontId,
): MutableSharedHeaderTheme {
  const theme = makeResolvedVideoThemeFromSource(
    createSharedHeaderSource(fontId),
  );
  return {
    ...theme,
    semantic: {
      ...theme.semantic,
      text: {
        ...theme.semantic.text,
        graphic: { ...theme.semantic.text.graphic },
      },
    },
    components: { ...theme.components, Pill: { ...theme.components.Pill } },
  };
}

/**
 * Builds a standard shared Pill text slot at (100, 45) with width 150, outlined
 * in the opaque colour `renderSharedPill` draws.
 */
export function createSharedPillSlot(
  theme: ResolvedVideoTheme,
  text: string,
  alignment?: "cap" | "ink",
): SingleLineTextSlot {
  return getPillTextSlot({
    theme,
    x: 100,
    y: 45,
    width: 150,
    text,
    alignment,
    color: "red",
  });
}

type RenderSharedPillProps = {
  x: number;
  y: number;
  width: number;
  text: string;
  slotContext?: SingleLineTextSlot;
};

/** Renders the shared Pill primitive under a VideoThemeProvider. */
export function renderSharedPill(
  source: ReturnType<typeof createSharedHeaderSource>,
  props: Readonly<RenderSharedPillProps>,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(Pill, { ...props, color: "red" }),
    }),
  );
}
