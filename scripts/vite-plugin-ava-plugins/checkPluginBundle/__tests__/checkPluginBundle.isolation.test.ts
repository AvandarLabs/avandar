import { describe, expect, it } from "vitest";
import { makeChunkSummariesFromBundle } from "../checkPluginBundle";
import {
  checkChunks,
  makeBundleFromOutputs,
  makeChunk,
  makeCorrectChunks,
  PLUGIN_CODE_MODULE,
  RUNNER_MODULE,
} from "./checkPluginBundle.fixtures";

describe("checkPluginBundle isolation", () => {
  it("passes when plugin modules load only through the plugin index", () => {
    expect(checkChunks(makeCorrectChunks())).toEqual([]);
  });

  it("fails when a plugin module is statically reachable from the entry", () => {
    const violations = checkChunks([
      makeChunk({
        fileName: "index.js",
        isEntry: true,
        imports: ["shared.js"],
      }),
      makeChunk({
        fileName: "shared.js",
        moduleLengths: { [PLUGIN_CODE_MODULE]: 9_000 },
      }),
    ]);

    expect(violations[0]).toContain("plugins/epidemiology/src/index.tsx");
  });

  it("fails when a lazy route chunk statically imports a plugin module", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js", "epi-shared.js"],
        }),
        makeChunk({
          fileName: "epi-shared.js",
          moduleLengths: {
            "/repo/plugins/epidemiology/src/fitLinearRegression.ts": 2_000,
          },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringContaining(
        "plugins/epidemiology/src/fitLinearRegression.ts is in epi-shared.js",
      ),
    ]);
  });

  it("fails when plugin code shares a chunk with a route", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({ fileName: "code.js", imports: ["sdk.js", "shared.js"] }),
        makeChunk({ fileName: "explorer.js", imports: ["shared.js"] }),
        makeChunk({
          fileName: "shared.js",
          moduleLengths: { [PLUGIN_CODE_MODULE]: 9_000 },
        }),
      ]),
    );

    expect(violations).toHaveLength(1);
  });

  it("fails when the command runner statically imports a plugin module", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "runner.js",
          imports: ["sdk.js"],
          moduleLengths: { [RUNNER_MODULE]: 6_000, [PLUGIN_CODE_MODULE]: 10 },
        }),
      ]),
    );

    expect(violations).toHaveLength(1);
  });

  it("passes when plugin code lazily loads more of its own code", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "code.js",
          imports: ["sdk.js"],
          dynamicImports: ["code-heavy.js"],
          moduleLengths: { [PLUGIN_CODE_MODULE]: 9_000 },
        }),
        makeChunk({
          fileName: "code-heavy.js",
          moduleLengths: { "/repo/plugins/epidemiology/src/heavy.ts": 50_000 },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });

  it("fails when a plugin manifest module is statically reachable", () => {
    const violations = checkChunks([
      makeChunk({
        fileName: "index.js",
        isEntry: true,
        moduleLengths: {
          "\0virtual:ava-plugin-manifest/avandar.epidemiology": 900,
        },
      }),
    ]);

    expect(violations).toHaveLength(1);
  });

  it("fails when a plugin locales module is statically reachable", () => {
    const violations = checkChunks([
      makeChunk({
        fileName: "index.js",
        isEntry: true,
        moduleLengths: {
          "\0virtual:ava-plugin-locales/avandar.epidemiology": 900,
        },
      }),
    ]);

    expect(violations).toHaveLength(1);
  });

  it("fails when a plugin content module is statically reachable", () => {
    const violations = checkChunks([
      makeChunk({
        fileName: "index.js",
        isEntry: true,
        moduleLengths: {
          "\0virtual:ava-plugin-content/avandar.mozambique": 120,
        },
      }),
    ]);

    expect(violations).toEqual([
      expect.stringContaining("virtual:ava-plugin-content/avandar.mozambique"),
    ]);
  });
});

describe("makeChunkSummariesFromBundle", () => {
  it("keeps chunks with their imports and module lengths and skips assets", () => {
    const bundle = makeBundleFromOutputs({
      "index.js": {
        type: "chunk",
        fileName: "index.js",
        isEntry: true,
        imports: ["shared.js"],
        dynamicImports: ["epidemiology.js"],
        modules: { "/repo/src/main.tsx": { renderedLength: 120 } },
      },
      "logo.svg": { type: "asset", fileName: "logo.svg" },
    });

    expect(makeChunkSummariesFromBundle(bundle)).toEqual([
      {
        fileName: "index.js",
        isEntry: true,
        imports: ["shared.js"],
        dynamicImports: ["epidemiology.js"],
        moduleLengths: { "/repo/src/main.tsx": 120 },
      },
    ]);
  });
});
