import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { CuratedFontInstances } from "../../../src/videoTheme/videoFontRegistry/CuratedFontInstances";
import { FontOracleReference } from "../FontOracleReference";
import type {
  TextPresentationAttributes,
  TextPresentationSpan,
} from "../../../src/textMetrics/theme/getTextPresentationFromRun";

/** Test-only browser inputs contain presentation, never analytical metrics. */
export type OracleSample = {
  text: string;
  attributes: Omit<TextPresentationAttributes, "textTransform"> & {
    textTransform: "none" | "uppercase" | "lowercase" | "capitalize";
  };
  spans: TextPresentationSpan[];
  advance: number;
};
/** Native fractional ink and advances returned by Canvas and SVG. */
export type NativeMeasurement = {
  width: number;
  svgWidth: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  ascent: number;
  descent: number;
  start: number;
  end: number;
};
/** Independent browser pixel extent, relative to the alphabetic baseline. */
export type RasterBounds = Pick<
  NativeMeasurement,
  "xMin" | "xMax" | "yMin" | "yMax"
>;

/** Native observations of actual literal consumer markup. */
type LiteralMarkupMeasurement = {
  widths: number[];
  rectangles: Array<{ x: number; y: number; width: number; height: number }>;
  raster: RasterBounds;
};

type OracleWindow = typeof window & {
  measureLiteralMarkup(
    markup: string,
    css: string,
  ): Promise<LiteralMarkupMeasurement>;
  measureNative(samples: OracleSample[]): NativeMeasurement[];
  rasterize(
    sample: OracleSample,
    css: string,
    positioned: boolean,
  ): Promise<RasterBounds>;
  measurePositioned(
    sample: OracleSample,
    baseline: number,
    anchor: string,
  ): {
    html: Array<{ baseline: number; start: number; end: number }>;
    svg: {
      start: number;
      end: number;
      baseline: number;
      spans: number[];
      caret: number;
    };
    supported: boolean;
  };
  measureLiteralTabs(sample: OracleSample): {
    width: number;
    positions: number[];
  };
  measurePlacement(sample: OracleSample): {
    baseline: number;
    width: number;
    endpoints: Array<{
      anchor: string;
      start: number;
      end: number;
      baseline: number;
    }>;
  };
};

let browser: Browser | undefined;
let page: Page;
let fontCss: string;

async function _loadFonts(): Promise<void> {
  const assets = await Promise.all(
    CuratedFontInstances.all.map(async (instance) => {
      const bytes = await fs.readFile(instance.assetPath);
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        instance.assetSha256,
      );
      return {
        family: instance.font.provenance.familyName,
        weight: instance.font.weight,
        data: bytes.toString("base64"),
      };
    }),
  );
  fontCss = assets
    .map((font) => {
      return `@font-face{font-family:'${font.family}';font-weight:${font.weight};src:url(data:font/woff2;base64,${font.data})}`;
    })
    .join("\n");
  await page.evaluate(async (fonts) => {
    await Promise.all(
      fonts.map(async (font) => {
        const face = new FontFace(
          font.family,
          `url(data:font/woff2;base64,${font.data})`,
          { weight: String(font.weight) },
        );
        document.fonts.add(await face.load());
      }),
    );
    await document.fonts.ready;
  }, assets);
}

/** Independent native browser oracle used by font admission tests. */
export const FontOracle = {
  /** Observes actual consumer markup, including non-glyph underline paint. */
  literal: async (
    markup: string,
    destination?: string,
  ): Promise<LiteralMarkupMeasurement> => {
    const result = await page.evaluate(
      ({ body, css }) => {
        return (window as OracleWindow).measureLiteralMarkup(body, css);
      },
      { body: markup, css: fontCss },
    );
    if (destination) {
      await page.screenshot({ path: destination });
    }
    return result;
  },
  /** Launches pinned Chromium offline and loads every curated font. */
  start: async (): Promise<void> => {
    const executablePath = await FontOracleReference.requireExecutable(
      process.cwd(),
    );
    try {
      browser = await chromium.launch({
        executablePath,
        headless: true,
        args: [
          "--font-render-hinting=none",
          "--use-gl=angle",
          "--headless=old",
          "--force-color-profile=srgb",
          "--force-device-scale-factor=1",
        ],
      });
      assert.equal(browser.version(), "149.0.7790.0");
      page = await browser.newPage({ deviceScaleFactor: 1 });
      page.setDefaultTimeout(45000);
      await page.route("**/*", (route) => {
        return route.abort();
      });
      await page.setContent(
        await fs.readFile(
          new URL("./fontOracle.html", import.meta.url),
          "utf8",
        ),
      );
      await _loadFonts();
    } catch (error) {
      await browser?.close();
      throw error;
    }
  },
  /** Returns the sample's text as Chromium shows it after its transform. */
  transform: async (sample: OracleSample): Promise<string> => {
    return page.evaluate((input) => {
      const element = document.createElement("div");
      element.lang = "en";
      element.style.textTransform = input.attributes.textTransform;
      element.style.whiteSpace = "pre";
      element.textContent = input.text;
      document.body.append(element);
      const display = element.innerText;
      element.remove();
      return display;
    }, sample);
  },
  /** Closes the browser that `start` launched. */
  close: async (): Promise<void> => {
    await browser?.close();
  },
  /** Measures each sample's native browser layout in one page round trip. */
  measure: async (samples: OracleSample[]): Promise<NativeMeasurement[]> => {
    return page.evaluate((input) => {
      return (window as OracleWindow).measureNative(input);
    }, samples);
  },
  /** Measures where Chromium places a sample's literal tab stops. */
  tabs: async (
    sample: OracleSample,
  ): Promise<ReturnType<OracleWindow["measureLiteralTabs"]>> => {
    return page.evaluate((input) => {
      return (window as OracleWindow).measureLiteralTabs(input);
    }, sample);
  },
  /** Measures where a sample's line lands for each text anchor. */
  placement: async (
    sample: OracleSample,
  ): Promise<ReturnType<OracleWindow["measurePlacement"]>> => {
    return page.evaluate((input) => {
      return (window as OracleWindow).measurePlacement(input);
    }, sample);
  },
  /** Measures a sample placed at a baseline and anchor in both HTML and SVG. */
  positioned: async (
    sample: OracleSample,
    baseline: number,
    anchor: string,
  ): Promise<ReturnType<OracleWindow["measurePositioned"]>> => {
    return page.evaluate(
      ({ input, y, alignment }) => {
        return (window as OracleWindow).measurePositioned(input, y, alignment);
      },
      { input: sample, y: baseline, alignment: anchor },
    );
  },
  /** Returns a sample's painted pixel extent, as glyphs or positioned spans. */
  raster: async (
    sample: OracleSample,
    positioned: boolean,
  ): Promise<RasterBounds> => {
    return page.evaluate(
      ({ input, css, useSpans }) => {
        return (window as OracleWindow).rasterize(input, css, useSpans);
      },
      { input: sample, css: fontCss, useSpans: positioned },
    );
  },
  /** Screenshots every sample in a labelled grid for visual review. */
  capture: async (
    samples: OracleSample[],
    destination: string,
  ): Promise<void> => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.evaluate((input) => {
      const host = document.querySelector<HTMLElement>("#samples")!;
      host.replaceChildren();
      Object.assign(host.style, {
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "22px",
        padding: "24px",
        width: "1000px",
      });
      input.forEach((sample) => {
        const row = document.createElement("section");
        const label = document.createElement("div");
        label.textContent = `${sample.attributes.fontFamily} ${sample.attributes.fontWeight}`;
        Object.assign(label.style, {
          font: "14px sans-serif",
          marginBottom: "8px",
        });
        const text = document.createElement("div");
        Object.entries(sample.attributes).forEach(([key, value]) => {
          text.style.setProperty(
            key.replace(/[A-Z]/g, (letter) => {
              return `-${letter.toLowerCase()}`;
            }),
            typeof value === "number" &&
              ["fontSize", "letterSpacing"].includes(key)
              ? `${value}px`
              : String(value),
          );
        });
        text.textContent = sample.text;
        row.append(label, text);
        host.append(row);
      });
    }, samples);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await page.screenshot({ path: destination });
  },
  /** Lists the platform fonts Chromium actually used to render one sample. */
  fonts: async (
    index: number,
  ): Promise<
    Array<{
      familyName: string;
      postScriptName: string;
      isCustomFont: boolean;
      glyphCount: number;
    }>
  > => {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send("DOM.enable");
      await session.send("CSS.enable");
      const { root } = await session.send("DOM.getDocument");
      const { nodeId } = await session.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector: `#sample-${index}`,
      });
      const result = await session.send("CSS.getPlatformFontsForNode", {
        nodeId,
      });
      return result.fonts;
    } finally {
      await session.detach();
    }
  },
};
