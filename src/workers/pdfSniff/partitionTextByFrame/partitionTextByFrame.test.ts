import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { clipToRegion } from "../clipToRegion/clipToRegion";
import { extractPageGeometry } from "../extractPageGeometry/extractPageGeometry";
import { findPlotFrame } from "../findPlotFrame/findPlotFrame";
import { loadPdfDocument } from "../loadPdfDocument/loadPdfDocument";
import { partitionTextByFrame } from "./partitionTextByFrame";
import type { PlotFrame } from "../findPlotFrame/findPlotFrame";
import type {
  BBox,
  PageGeometry,
  RegionGeometry,
  TextItem,
} from "../pdfSniff.types";
import { prop } from "@avandar/utils";

const OCHA =
  "public/test-data/pdf/gate/ocha-sudan-cholera-update-2025-07-03.pdf";
const OCHA_TREND: BBox = [30, 55, 570, 215];

const FRAME: PlotFrame = {
  left: 72,
  right: 547.9,
  top: 187.8,
  bottom: 93.5,
  gridlines: [93.5, 187.8],
};

type ItemOptions = {
  text: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
};

function item({ text, x, y, width, height = 6 }: ItemOptions): TextItem {
  return {
    text,
    x,
    y,
    width: width ?? text.length * 5,
    height,
    fontName: "f1",
    unmappedCharRatio: 0,
  };
}

function region(textItems: readonly TextItem[]): RegionGeometry {
  return {
    pageIndex: 0,
    bbox: [30, 55, 570, 215],
    textItems,
    rules: [],
    marks: [],
  };
}

function textsOf({
  partition,
  role,
}: {
  partition: ReturnType<typeof partitionTextByFrame>;
  role: keyof ReturnType<typeof partitionTextByFrame>;
}): string[] {
  return partition[role].map(prop("text"));
}

async function pageOf({
  path,
  pageNumber,
}: {
  path: string;
  pageNumber: number;
}): Promise<PageGeometry> {
  const bytes = await readFile(path);
  const doc = await loadPdfDocument(new Uint8Array(bytes));
  const page = await doc.getPage(pageNumber);
  const geometry = await extractPageGeometry({
    page,
    pageIndex: pageNumber - 1,
  });
  await doc.destroy();
  return geometry;
}

describe("partitionTextByFrame", () => {
  it("calls text above the frame the title", () => {
    const partition = partitionTextByFrame(
      region([
        item({
          text: "Cholera cases trend",
          x: 36,
          y: 198.1,
          width: 79.5,
          height: 10,
        }),
      ]),
      FRAME,
    );

    expect(textsOf({ partition, role: "title" })).toEqual([
      "Cholera cases trend",
    ]);
  });

  it("calls numeric text left of the frame a y-tick", () => {
    const partition = partitionTextByFrame(
      region([
        item({ text: "10,000", x: 42, y: 180.5, width: 15.2 }),
        item({ text: "0", x: 54.4, y: 91.8, width: 2.8 }),
      ]),
      FRAME,
    );

    expect(textsOf({ partition, role: "yTicks" })).toEqual(["10,000", "0"]);
  });

  it("calls numeric text below the frame an x-tick", () => {
    const partition = partitionTextByFrame(
      region([
        item({ text: "1", x: 70.7, y: 80.3, width: 2.8 }),
        item({ text: "2", x: 89.7, y: 80.3, width: 2.8 }),
      ]),
      FRAME,
    );

    expect(textsOf({ partition, role: "xTicks" })).toEqual(["1", "2"]);
  });

  it("calls non-numeric text below the x-ticks a group label", () => {
    const partition = partitionTextByFrame(
      region([
        item({ text: "1", x: 70.7, y: 80.3, width: 2.8 }),
        item({ text: "2", x: 89.7, y: 80.3, width: 2.8 }),
        item({ text: "January", x: 97.5, y: 64.9, width: 25.4, height: 8 }),
        item({ text: "February", x: 182, y: 64.9, width: 27.8, height: 8 }),
      ]),
      FRAME,
    );

    expect(textsOf({ partition, role: "xGroupLabels" })).toEqual([
      "January",
      "February",
    ]);
  });

  it("calls text inside the frame a data label", () => {
    const partition = partitionTextByFrame(
      region([item({ text: "3M", x: 200, y: 140, width: 12 })]),
      FRAME,
    );

    expect(textsOf({ partition, role: "dataLabels" })).toEqual(["3M"]);
  });

  it("does not treat an axis caption as a data label", () => {
    const partition = partitionTextByFrame(
      region([item({ text: "Week", x: 45.2, y: 80.3, width: 11.9 })]),
      FRAME,
    );

    expect(textsOf({ partition, role: "dataLabels" })).toEqual([]);
    expect(textsOf({ partition, role: "other" })).toEqual(["Week"]);
  });

  it("assigns OCHA trend-chart scaffolding to axis roles, not data", async () => {
    const clipped = clipToRegion({
      page: await pageOf({ path: OCHA, pageNumber: 1 }),
      bbox: OCHA_TREND,
    });
    const frame = findPlotFrame(clipped);
    expect(frame).toBeDefined();
    const partition = partitionTextByFrame(clipped, frame!);

    expect(textsOf({ partition, role: "title" })).toEqual([
      "Cholera cases trend",
    ]);
    expect(textsOf({ partition, role: "yTicks" })).toEqual([
      "10,000",
      "8,000",
      "6,000",
      "4,000",
      "2,000",
      "0",
    ]);
    expect(textsOf({ partition, role: "xTicks" })).toEqual(
      Array.from({ length: 26 }, (_unused, index) => {
        return String(index + 1);
      }),
    );
    expect(textsOf({ partition, role: "xGroupLabels" })).toEqual([
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
    ]);
    expect(textsOf({ partition, role: "dataLabels" })).toEqual([]);
  });
});
