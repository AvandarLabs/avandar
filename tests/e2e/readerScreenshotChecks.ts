import { expect } from "./fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

type Padding = { value: string; priority: string };
type Dimensions = { width: number; height: number };

async function _extendBlockRoot(block: Locator): Promise<Padding> {
  return await block.evaluate((element) => {
    const root =
      element.closest<HTMLElement>(".ProseMirror") ??
      element.closest<HTMLElement>("article");
    if (!root) {
      throw new Error("Missing page content root for block capture");
    }
    const value = root.style.getPropertyValue("padding-bottom");
    const priority = root.style.getPropertyPriority("padding-bottom");
    root.style.setProperty(
      "padding-bottom",
      `${parseFloat(getComputedStyle(root).paddingBottom) + window.innerHeight}px`,
    );
    return { value, priority };
  });
}

async function _settleBlockScroll({
  page,
  block,
}: Readonly<{ page: Page; block: Locator }>): Promise<void> {
  await block.evaluate((element) => {
    element.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: "instant",
    });
  });
  await page.evaluate(async () => {
    return new Promise<void>((resolve) => {
      return requestAnimationFrame(() => {
        return resolve();
      });
    });
  });
  await page.mouse.move(0, 0);
}

async function _alignBlockWithPixelGrid(
  block: Locator,
): Promise<Padding & { before: { x: number; y: number }; offset: number }> {
  return await block.evaluate((element) => {
    const root =
      element.closest<HTMLElement>(".ProseMirror") ??
      element.closest<HTMLElement>("article");
    if (!root) {
      throw new Error("Missing page content root for block capture");
    }
    const rect = element.getBoundingClientRect();
    const scale = window.devicePixelRatio;
    const offset = Math.ceil(rect.y * scale) / scale - rect.y;
    const value = root.style.getPropertyValue("padding-top");
    const priority = root.style.getPropertyPriority("padding-top");
    root.style.setProperty(
      "padding-top",
      `${parseFloat(getComputedStyle(root).paddingTop) + offset}px`,
    );
    return { value, priority, before: { x: rect.x, y: rect.y }, offset };
  });
}

async function _getBlockCapture({
  page,
  block,
  size,
}: Readonly<{ page: Page; block: Locator; size: Readonly<Dimensions> }>) {
  await page.evaluate(async () => {
    return new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        return requestAnimationFrame(() => {
          return resolve();
        });
      });
    });
  });
  return await block.evaluate((element, dimensions) => {
    const rect = element.getBoundingClientRect();
    const scale = window.devicePixelRatio;
    return {
      after: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      clip: {
        x: Math.floor(rect.x * scale) / scale + window.scrollX,
        y: Math.floor(rect.y * scale) / scale + window.scrollY,
        width:
          Math.ceil(
            (dimensions.width + rect.x - Math.floor(rect.x * scale) / scale) *
              scale,
          ) / scale,
        height:
          Math.ceil(
            (dimensions.height + rect.y - Math.floor(rect.y * scale) / scale) *
              scale,
          ) / scale,
      },
    };
  }, size);
}

async function _restoreBlockPadding({
  block,
  top,
  bottom,
}: Readonly<{
  block: Locator;
  top?: Padding;
  bottom: Padding;
}>): Promise<void> {
  await block.evaluate(
    (element, saved) => {
      const root =
        element.closest<HTMLElement>(".ProseMirror") ??
        element.closest<HTMLElement>("article");
      if (!root) {
        throw new Error("Missing page content root after block capture");
      }
      [
        { name: "padding-top", style: saved.top },
        { name: "padding-bottom", style: saved.bottom },
      ].forEach(({ name, style }) => {
        if (!style) {
          return;
        }
        if (style.value) {
          root.style.setProperty(name, style.value, style.priority);
        } else {
          root.style.removeProperty(name);
        }
      });
    },
    { top, bottom },
  );
}

/** Captures an isolated block for visual comparisons. */
export async function takeBlockPicture(
  page: Page,
  block: Locator,
  size: Readonly<Dimensions>,
): Promise<{ image: Buffer; phase: object }> {
  const bottom = await _extendBlockRoot(block);
  let top: Awaited<ReturnType<typeof _alignBlockWithPixelGrid>> | undefined;
  try {
    await _settleBlockScroll({ page, block });
    top = await _alignBlockWithPixelGrid(block);
    const capture = await _getBlockCapture({ page, block, size });
    expect(Math.abs(capture.after.width - size.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(capture.after.height - size.height)).toBeLessThanOrEqual(1);
    return {
      image: await page.screenshot({ clip: capture.clip }),
      phase: { ...top, after: capture.after, clip: capture.clip },
    };
  } finally {
    await _restoreBlockPadding({ block, top, bottom });
  }
}

async function _measureTextGeometry(block: Locator): Promise<object> {
  return await block.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const textNode = walker.nextNode();
    const range = document.createRange();
    if (textNode) {
      range.selectNodeContents(textNode);
    }
    const text = textNode ? range.getBoundingClientRect() : null;
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      textRange: text
        ? {
            x: text.x - rect.x,
            y: text.y - rect.y,
            width: text.width,
            height: text.height,
          }
        : null,
    };
  });
}

async function _measureCitations(block: Locator): Promise<object> {
  return await block.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      cite: Array.from(element.querySelectorAll("cite")).map((child) => {
        const citeStyle = getComputedStyle(child);
        const citeRect = child.getBoundingClientRect();
        return {
          text: child.textContent,
          x: citeRect.x - rect.x,
          y: citeRect.y - rect.y,
          width: citeRect.width,
          height: citeRect.height,
          font: citeStyle.font,
          fontFamily: citeStyle.fontFamily,
          fontSize: citeStyle.fontSize,
          fontWeight: citeStyle.fontWeight,
          fontStyle: citeStyle.fontStyle,
          color: citeStyle.color,
        };
      }),
    };
  });
}

async function _readTextStyles(block: Locator): Promise<object> {
  return await block.evaluate((element) => {
    const style = getComputedStyle(element);
    let ancestor: Element | null = element;
    let nearestBackground = "transparent";
    while (ancestor) {
      const color = getComputedStyle(ancestor).backgroundColor;
      if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") {
        nearestBackground = color;
        break;
      }
      ancestor = ancestor.parentElement;
    }
    return {
      font: style.font,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontKerning: style.fontKerning,
      fontVariantLigatures: style.fontVariantLigatures,
      fontOpticalSizing: style.fontOpticalSizing,
      lineHeight: style.lineHeight,
      letterSpacing: style.letterSpacing,
      color: style.color,
      background: style.backgroundColor,
      nearestBackground,
      direction: style.direction,
      textAlign: style.textAlign,
      padding: style.padding,
      margin: style.margin,
    };
  });
}

/** Collects text and link geometry for failed comparisons. */
export async function getTextDiagnostics(block: Locator): Promise<object> {
  const geometry = await _measureTextGeometry(block);
  const cites = await _measureCitations(block);
  const styles = await _readTextStyles(block);
  return { ...geometry, ...cites, ...styles };
}

/** Checks that canvas picture content remains visible. */
export async function expectCanvasPicture(page: Page): Promise<void> {
  const item = page.locator('[data-tile-id="picture-item"]:visible').first();
  await expect(item.locator("img[data-page-picture]")).toBeVisible();
  const dimensions = await item.evaluate((element) => {
    const itemBox = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const picture = element
      .querySelector("img[data-page-picture]")!
      .getBoundingClientRect();
    return {
      innerWidth:
        itemBox.width -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight),
      innerHeight:
        itemBox.height -
        parseFloat(style.borderTopWidth) -
        parseFloat(style.borderBottomWidth) -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom),
      pictureWidth: picture.width,
      pictureHeight: picture.height,
    };
  });
  expect(
    Math.abs(dimensions.innerWidth - dimensions.pictureWidth),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(dimensions.innerHeight - dimensions.pictureHeight),
  ).toBeLessThanOrEqual(1);
}

/** Checks that card surfaces and text stay distinguishable. */
export async function expectDistinctSurfaces(page: Page): Promise<void> {
  const surfaces = await Promise.all(
    ["subtle", "neutral"].map(async (surface) => {
      return page
        .locator(`[data-tile-id="surface-${surface}"]:visible`)
        .first()
        .evaluate((element) => {
          const background = getComputedStyle(element).backgroundColor;
          const color = getComputedStyle(element.querySelector("p")!).color;
          const luminance = (value: string) => {
            const channels = value
              .match(/[\d.]+/g)!
              .slice(0, 3)
              .map(Number)
              .map((channel) => {
                const component = channel / 255;
                return component <= 0.04045
                  ? component / 12.92
                  : ((component + 0.055) / 1.055) ** 2.4;
              });
            return (
              channels[0]! * 0.2126 +
              channels[1]! * 0.7152 +
              channels[2]! * 0.0722
            );
          };
          const values = [luminance(background), luminance(color)].sort(
            (a, b) => {
              return b - a;
            },
          );
          return {
            background,
            contrast: (values[0]! + 0.05) / (values[1]! + 0.05),
          };
        });
    }),
  );
  expect(surfaces[0]!.background).not.toBe(surfaces[1]!.background);
  surfaces.forEach(({ contrast }) => {
    return expect(contrast).toBeGreaterThanOrEqual(4.5);
  });
}
