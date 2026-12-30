import { expect } from "../fixtures/e2e.fixture";
import type { createLayoutPage } from "./createLayoutPage";
import type { Locator, Page } from "@playwright/test";

const paragraph = (options: { id: string; text?: string }) => {
  const { id, text = id } = options;
  return {
    type: "paragraph" as const,
    id,
    content: [{ type: "text" as const, text }],
  };
};

/** Opening-line test cases covering both a callout and a plain paragraph. */
export const OPENING_LINE_FIRST_BLOCKS = [
  {
    type: "container" as const,
    id: "box",
    surface: "info" as const,
    blocks: [paragraph({ id: "inside", text: "Inside" })],
  },
  paragraph({ id: "first", text: "First" }),
];

/** Fixture blocks for plain untitled box spacing tests. */
export const PLAIN_UNTITLED_BOX_BLOCKS = [
  paragraph({ id: "above" }),
  {
    type: "container" as const,
    id: "plain-box",
    surface: "none" as const,
    blocks: [paragraph({ id: "plain-inside" })],
  },
  paragraph({ id: "above-row" }),
  {
    type: "container" as const,
    id: "plain-row-box",
    surface: "none" as const,
    blocks: [
      {
        type: "row" as const,
        id: "plain-row",
        columns: [
          {
            id: "plain-one",
            width: 600,
            blocks: [paragraph({ id: "plain-left" })],
          },
          {
            id: "plain-two",
            width: 600,
            blocks: [paragraph({ id: "plain-right" })],
          },
        ],
      },
    ],
  },
];

/** Fixture blocks for titled callout spacing tests. */
export const CALLOUT_SPACING_BLOCKS = [
  {
    type: "container" as const,
    id: "box",
    title: "Note",
    surface: "info" as const,
    blocks: [paragraph({ id: "inside", text: "Inside" })],
  },
  {
    type: "row" as const,
    id: "row",
    columns: [
      {
        id: "one",
        width: 600,
        blocks: [paragraph({ id: "left", text: "Left" })],
      },
      {
        id: "two",
        width: 600,
        blocks: [paragraph({ id: "right", text: "Right" })],
      },
    ],
  },
];

type LayoutPage = ReturnType<typeof createLayoutPage>;

/** Measures vertical distance in pixels between two block tops. */
export async function getVerticalDistance(options: {
  layout: LayoutPage;
  first: string;
  second: string;
}): Promise<number> {
  const { layout, first, second } = options;
  return (
    (await layout.getBlock(second).boundingBox())!.y -
    (await layout.getBlock(first).boundingBox())!.y
  );
}

/** Selects a block as a ProseMirror node selection via click and Escape. */
export async function selectBlockNode(options: {
  page: Page;
  block: Locator;
}): Promise<void> {
  const { page, block } = options;
  await expect(async () => {
    await block.click();
    await page.keyboard.press("Escape");
    await expect(block).toHaveClass(/ProseMirror-selectednode/, {
      timeout: 500,
    });
  }).toPass();
}

const parseColor = (color: string): number[] => {
  return color.match(/[\d.]+/g)!.map(Number);
};

const blendColor = (options: { front: number[]; back: number[] }): number[] => {
  const { front, back } = options;
  const alpha = front[3] ?? 1;
  return front.slice(0, 3).map((value, index) => {
    return value * alpha + back[index]! * (1 - alpha);
  });
};

const relativeLuminance = (rgb: number[]): number => {
  return rgb.reduce((sum, value, index) => {
    const channel = value / 255;
    const linear =
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index]!;
  }, 0);
};

async function measureFocusOutline(button: Locator): Promise<{
  style: string;
  width: number;
  contrast: number;
}> {
  const computed = await button.evaluate((el) => {
    const backgrounds: string[] = [];
    let current: Element | null = el;
    while (current) {
      backgrounds.push(getComputedStyle(current).backgroundColor);
      current = current.parentElement;
    }
    const style = getComputedStyle(el);
    return {
      backgrounds,
      outlineColor: style.outlineColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
    };
  });
  const background = computed.backgrounds.reverse().reduce(
    (back, color) => {
      return blendColor({ front: parseColor(color), back });
    },
    [255, 255, 255],
  );
  const outline = blendColor({
    front: parseColor(computed.outlineColor),
    back: background,
  });
  const values = [
    relativeLuminance(outline),
    relativeLuminance(background),
  ].sort((a, b) => {
    return b - a;
  });
  return {
    style: computed.outlineStyle,
    width: computed.outlineWidth,
    contrast: (values[0]! + 0.05) / (values[1]! + 0.05),
  };
}

/** Verifies a visible WCAG AA focus outline in both light and dark schemes. */
export async function expectFocusOutlineAcrossSchemes(options: {
  page: Page;
  button: Locator;
}): Promise<void> {
  const { page, button } = options;
  const originalScheme = await page
    .locator("html")
    .getAttribute("data-mantine-color-scheme");
  try {
    for (const scheme of ["light", "dark"]) {
      await page.locator("html").evaluate((el, value) => {
        el.setAttribute("data-mantine-color-scheme", value);
      }, scheme);
      const result = await measureFocusOutline(button);
      expect(result.style).toBe("solid");
      expect(result.width).toBeGreaterThanOrEqual(2);
      expect(result.contrast).toBeGreaterThanOrEqual(3);
    }
  } finally {
    await page.locator("html").evaluate((el, value) => {
      if (value === null) {
        el.removeAttribute("data-mantine-color-scheme");
      } else {
        el.setAttribute("data-mantine-color-scheme", value);
      }
    }, originalScheme);
  }
}
