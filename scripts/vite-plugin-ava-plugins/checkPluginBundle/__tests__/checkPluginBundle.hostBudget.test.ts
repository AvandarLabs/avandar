import { describe, expect, it } from "vitest";
import {
  HOST_BUDGET_BYTES,
  PER_PLUGIN_BUDGET_BYTES,
} from "../checkPluginBundle";
import {
  AI_TOOL_HANDLER_MODULE,
  AI_TOOL_RUNNER_MODULE,
  checkChunks,
  makeChunk,
  makeCorrectChunks,
  PLUGIN_CODE_MODULE,
  PLUGIN_HOST_MODULE,
  RUNNER_MODULE,
  SDK_MODULE,
  VIZ_RUNTIME_MODULE,
} from "./checkPluginBundle.fixtures";

describe("checkPluginBundle host budget", () => {
  it("fails when the plugin host exceeds its budget", () => {
    const violations = checkChunks(
      [
        makeChunk({
          fileName: "index.js",
          isEntry: true,
          moduleLengths: { [PLUGIN_HOST_MODULE]: HOST_BUDGET_BYTES + 1 },
        }),
      ],
      0,
    );

    expect(violations[0]).toMatch(/plugin host adds .* bytes/);
  });

  it("counts the plugin SDK in an entry chunk toward the host budget", () => {
    const violations = checkChunks(
      [
        makeChunk({
          fileName: "index.js",
          isEntry: true,
          moduleLengths: { [SDK_MODULE]: HOST_BUDGET_BYTES + 1 },
        }),
      ],
      0,
    );

    expect(violations[0]).toMatch(/plugin host adds .* bytes/);
  });

  it("raises the host budget for each bundled plugin", () => {
    const violations = checkChunks(
      [
        makeChunk({
          fileName: "index.js",
          isEntry: true,
          moduleLengths: {
            [PLUGIN_HOST_MODULE]:
              HOST_BUDGET_BYTES + 2 * PER_PLUGIN_BUDGET_BYTES,
          },
        }),
      ],
      2,
    );

    expect(violations).toEqual([]);
  });

  it("counts host modules in a lazily loaded route chunk", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js"],
          moduleLengths: { [PLUGIN_HOST_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringMatching(
        `plugin host adds ${HOST_BUDGET_BYTES + 4_300} bytes`,
      ),
    ]);
  });

  it("leaves the lazily loaded command runner out of the host budget", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "runner.js",
          imports: ["sdk.js", "runner-only.js"],
          moduleLengths: { [RUNNER_MODULE]: HOST_BUDGET_BYTES },
        }),
        makeChunk({
          fileName: "runner-only.js",
          moduleLengths: {
            "/repo/src/lib/plugins/makePluginApi/makePluginApi.tsx":
              HOST_BUDGET_BYTES,
          },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });

  it("counts a chunk the command runner shares with a route", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "runner.js",
          imports: ["sdk.js", "explorer.js"],
          moduleLengths: { [RUNNER_MODULE]: 6_000 },
        }),
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js"],
          moduleLengths: { [PLUGIN_HOST_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringMatching(
        `plugin host adds ${HOST_BUDGET_BYTES + 4_300} bytes`,
      ),
    ]);
  });

  it("counts the command runner when the entry imports it statically", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "index.js",
          isEntry: true,
          imports: ["runner.js"],
          dynamicImports: ["layout.js", "explorer.js"],
        }),
        makeChunk({
          fileName: "runner.js",
          imports: ["sdk.js"],
          moduleLengths: { [RUNNER_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringMatching(
        `plugin host adds ${HOST_BUDGET_BYTES + 5_300} bytes`,
      ),
    ]);
  });

  it("leaves chunks only plugin code loads out of the host budget", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "code.js",
          imports: ["plugin-sdk.js"],
          moduleLengths: { [PLUGIN_CODE_MODULE]: 9_000 },
        }),
        makeChunk({
          fileName: "plugin-sdk.js",
          moduleLengths: { [SDK_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });

  it("leaves the lazily loaded plugin chart runtime out of the host budget", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js"],
          dynamicImports: ["viz-runtime.js"],
        }),
        makeChunk({
          fileName: "viz-runtime.js",
          imports: ["sdk.js", "viz-runtime-only.js"],
          moduleLengths: { [VIZ_RUNTIME_MODULE]: HOST_BUDGET_BYTES },
        }),
        makeChunk({
          fileName: "viz-runtime-only.js",
          moduleLengths: {
            "/repo/src/lib/plugins/vizs/PluginVizRuntime/PluginVizComponentView.tsx":
              HOST_BUDGET_BYTES,
          },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });

  it("counts the plugin chart runtime when a route imports it statically", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js", "viz-runtime.js"],
        }),
        makeChunk({
          fileName: "viz-runtime.js",
          imports: ["sdk.js"],
          moduleLengths: { [VIZ_RUNTIME_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringMatching(
        `plugin host adds ${HOST_BUDGET_BYTES + 5_300} bytes`,
      ),
    ]);
  });

  it("counts a chunk the plugin chart runtime shares with a route", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js", "viz-shared.js"],
          dynamicImports: ["viz-runtime.js"],
        }),
        makeChunk({
          fileName: "viz-runtime.js",
          imports: ["sdk.js", "viz-shared.js"],
          moduleLengths: { [VIZ_RUNTIME_MODULE]: 6_000 },
        }),
        makeChunk({
          fileName: "viz-shared.js",
          moduleLengths: { [PLUGIN_HOST_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringMatching(
        `plugin host adds ${HOST_BUDGET_BYTES + 4_300} bytes`,
      ),
    ]);
  });

  it("leaves the chat's lazily loaded plugin AI tool runner out of the host budget", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "layout.js",
          imports: ["index.js", "plugin-index.js"],
          dynamicImports: ["runner.js", "chat-turn.js"],
          moduleLengths: { [PLUGIN_HOST_MODULE]: 4_000 },
        }),
        makeChunk({
          fileName: "chat-turn.js",
          dynamicImports: ["ai-tool-runner.js"],
        }),
        makeChunk({
          fileName: "ai-tool-runner.js",
          imports: ["sdk.js"],
          moduleLengths: { [AI_TOOL_RUNNER_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });

  it("leaves the chat's lazily loaded plugin AI tool handler, and the API it builds, out of the host budget", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "layout.js",
          imports: ["index.js", "plugin-index.js"],
          dynamicImports: ["runner.js", "chat-turn.js"],
          moduleLengths: { [PLUGIN_HOST_MODULE]: 4_000 },
        }),
        makeChunk({
          fileName: "chat-turn.js",
          dynamicImports: ["ai-tool-handler.js"],
        }),
        makeChunk({
          fileName: "ai-tool-handler.js",
          imports: ["sdk.js", "plugin-api.js"],
          moduleLengths: { [AI_TOOL_HANDLER_MODULE]: HOST_BUDGET_BYTES },
        }),
        makeChunk({
          fileName: "plugin-api.js",
          moduleLengths: {
            "/repo/src/lib/plugins/makePluginApi/makePluginApi.tsx":
              HOST_BUDGET_BYTES,
          },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });

  it("counts the chat's plugin AI tool runner when a route imports it statically", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js", "ai-tool-runner.js"],
        }),
        makeChunk({
          fileName: "ai-tool-runner.js",
          imports: ["sdk.js"],
          moduleLengths: { [AI_TOOL_RUNNER_MODULE]: HOST_BUDGET_BYTES },
        }),
      ]),
    );

    expect(violations).toEqual([
      expect.stringMatching(
        `plugin host adds ${HOST_BUDGET_BYTES + 5_300} bytes`,
      ),
    ]);
  });

  it("leaves a chunk only the command runner and the chart runtime share out of the host budget", () => {
    const violations = checkChunks(
      makeCorrectChunks([
        makeChunk({
          fileName: "explorer.js",
          imports: ["index.js"],
          dynamicImports: ["viz-runtime.js"],
        }),
        makeChunk({
          fileName: "viz-runtime.js",
          imports: ["sdk.js", "runtime-shared.js"],
          moduleLengths: { [VIZ_RUNTIME_MODULE]: 6_000 },
        }),
        makeChunk({
          fileName: "runner.js",
          imports: ["sdk.js", "runtime-shared.js"],
          moduleLengths: { [RUNNER_MODULE]: 6_000 },
        }),
        makeChunk({
          fileName: "runtime-shared.js",
          moduleLengths: {
            "/repo/packages/web/plugin-sdk/makePluginTranslator.ts":
              HOST_BUDGET_BYTES,
          },
        }),
      ]),
    );

    expect(violations).toEqual([]);
  });
});
