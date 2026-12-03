/**
 * Compares the render-driven text-fit report with the declared-slot report for
 * stock presets, and checks that markup did not change.
 *
 * Run from apps/ava-video-producer:
 *   PRESETS=event-bus,bar-race MODE=golden node --import tsx \
 *     --import ./scripts/yaml/registerYaml.ts \
 *     scripts/textFit/compareRenderDriven.mts
 *   (convert the presets)
 *   PRESETS=event-bus,bar-race node --import tsx \
 *     --import ./scripts/yaml/registerYaml.ts \
 *     scripts/textFit/compareRenderDriven.mts
 *
 * MODE=golden records markup hashes and declared-slot verdicts before a
 * conversion. The default mode compares after it, against the recorded
 * verdicts, even when the declared-slot producer is absent.
 * FRAMES=0,2,4,... overrides the sampled frames.
 * Output ends with one JSON summary line.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import type {
  StockPresetId,
  StockRequest,
} from "../../src/stock/contracts/StockContract.types";

const ROOT = process.cwd();
const require = createRequire(`${ROOT}/package.json`);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const _load = (path: string) => import(`${ROOT}/src/${path}`);
const [
  { stockContracts },
  { getStockRequestTextFitReport },
  { StockGraphic },
  { VideoThemeProvider },
  { BUILT_IN_VIDEO_THEMES },
  { VideoThemeSnapshots },
  { getRenderedTextFitReport },
] = await Promise.all([
  _load("stock/registry/stockContracts"),
  _load("showcase/textFit/getStockRequestTextFitReport"),
  _load("stock/StockGraphic/StockGraphic"),
  _load("videoTheme/VideoThemeProvider/VideoThemeProvider"),
  _load(
    "videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments",
  ),
  _load("videoTheme/VideoThemeSnapshots/VideoThemeSnapshots"),
  _load("stock/textFit/getRenderedTextFitReport"),
]);

const presets = (process.env.PRESETS ?? "").split(",").filter(Boolean);
if (!presets.length) {
  throw new Error("Set PRESETS to a comma separated list of preset ids.");
}
const mode = process.env.MODE ?? "compare";
const frames = process.env.FRAMES
  ? process.env.FRAMES.split(",").map(Number)
  : undefined;
const MARKUP_FRAMES = [
  0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170,
  179,
];
const goldenDir = resolve(
  process.env.GOLDEN_DIR ?? `${ROOT}/../../.temp/render-driven`,
);
mkdirSync(goldenDir, { recursive: true });
const _buildHash = (text: string) =>
  createHash("sha1").update(text).digest("hex").slice(0, 12);
const _buildIssueSet = (
  issues: ReadonlyArray<{ slotId: string; reason: string }>,
) =>
  [...new Set(issues.map((issue) => `${issue.slotId}|${issue.reason}`))]
    .sort()
    .join(",");

const summary: Record<
  string,
  {
    cases: number;
    verdictDiffs: number;
    slotSetDiffs: number;
    markupDiffs: number;
    threw: number;
  }
> = {};
for (const preset of presets) {
  const contract = stockContracts[preset as StockPresetId];
  const row = (summary[preset] = {
    cases: 0,
    verdictDiffs: 0,
    slotSetDiffs: 0,
    markupDiffs: 0,
    threw: 0,
  });
  if (!contract) {
    console.log(`NO PRESET ${preset}`);
    continue;
  }
  const goldenFile = `${goldenDir}/${preset}.json`;
  const golden: Record<
    string,
    {
      markup: Record<number, string>;
      threw: boolean;
      ok: boolean;
      issues: string;
    }
  > =
    mode === "golden" || !existsSync(goldenFile)
      ? {}
      : JSON.parse(readFileSync(goldenFile, "utf8"));
  for (const themeId of ["classic", "figtree-studio", "inter-studio"]) {
    const snapshot = VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId,
    });
    const source = VideoThemeSnapshots.toSource({
      snapshot,
      overrideIds: [preset],
    });
    for (const fixture of [
      { id: "__default", input: contract.defaultInput },
      ...(contract.fixtures ?? []),
    ]) {
      const key = `${themeId}/${fixture.id}`;
      const request = {
        preset,
        schemaVersion: 1,
        input: fixture.input,
      } as StockRequest;
      const markup: Record<number, string> = {};
      let threw = false;
      for (const frame of MARKUP_FRAMES) {
        try {
          markup[frame] = _buildHash(
            renderToStaticMarkup(
              createElement(VideoThemeProvider, {
                source,
                element: "none",
                children: createElement(StockGraphic, {
                  preset,
                  input: fixture.input,
                  frame,
                  schemaVersion: 1,
                }),
              }),
            ),
          );
        } catch {
          threw = true;
          break;
        }
      }
      if (mode === "golden") {
        const declared = getStockRequestTextFitReport({
          request,
          theme: snapshot,
          revision: "x",
          item: preset,
          overrideIds: [preset],
        });
        golden[key] = {
          markup,
          threw,
          ok: declared.ok,
          issues: _buildIssueSet(declared.issues),
        };
        continue;
      }
      const before = golden[key];
      if (!before) {
        console.log(
          `NO GOLDEN ${preset} ${key}: run MODE=golden on the base commit first`,
        );
        continue;
      }
      row.cases++;
      const rendered = getRenderedTextFitReport({
        request,
        theme: snapshot,
        frames,
      });
      if (rendered.ok !== before.ok) {
        row.verdictDiffs++;
        console.log(
          `VERDICT ${preset} ${key}: declared ${before.ok ? "ok" : "fail"}, rendered ${rendered.ok ? "ok" : "fail"} :: ${_buildIssueSet(rendered.issues).slice(0, 160)}`,
        );
      } else if (_buildIssueSet(rendered.issues) !== before.issues) {
        row.slotSetDiffs++;
      }
      if (before && !before.threw) {
        if (threw) {
          row.threw++;
          console.log(`THREW ${preset} ${key}: drawing now throws`);
        } else if (
          !MARKUP_FRAMES.every(
            (frame) => before.markup[frame] === markup[frame],
          )
        ) {
          row.markupDiffs++;
          console.log(`MARKUP ${preset} ${key}`);
        }
      }
    }
  }
  if (mode === "golden") {
    writeFileSync(goldenFile, JSON.stringify(golden));
  }
}
console.log(JSON.stringify({ mode, summary }));
