/**
 * Unit tests for the test-mode Vite barrel-import optimizer plugin.
 */
import { describe, expect, it } from "vitest";
import { VitestOptimizeBarrels } from "./VitestOptimizeBarrels";
import type {
  BarrelExportMap,
  BarrelExportTarget,
} from "./VitestOptimizeBarrels";

describe("VitestOptimizeBarrels.parseBarrelReExports", () => {
  it("maps named and aliased re-exports to direct file targets", () => {
    const source = [
      'export { propEq } from "@utils/objects/hofs/propEq/propEq.ts";',
      'export { default as IconCheck, default as IconTick } from "./icons/IconCheck.mjs";',
      'export { EditButton as EditIconButton } from "./buttons/EditButton";',
      'export type { Empty } from "@utils/types/Empty/Empty.ts";',
    ].join("\n");

    const exportMap = VitestOptimizeBarrels.parseBarrelReExports({
      barrelSource: source,
      barrelDir: "/repo/pkg/src",
      aliasPrefixes: { "@utils/": "/repo/utils/src/" },
    });

    expect(exportMap.get("propEq")).toEqual({
      exportKind: "named",
      originalName: "propEq",
      targetPath: "/repo/utils/src/objects/hofs/propEq/propEq.ts",
    });
    expect(exportMap.get("IconCheck")).toEqual({
      exportKind: "default",
      originalName: "default",
      targetPath: "/repo/pkg/src/icons/IconCheck.mjs",
    });
    expect(exportMap.get("IconTick")).toEqual({
      exportKind: "default",
      originalName: "default",
      targetPath: "/repo/pkg/src/icons/IconCheck.mjs",
    });
    expect(exportMap.get("EditIconButton")).toEqual({
      exportKind: "named",
      originalName: "EditButton",
      targetPath: "/repo/pkg/src/buttons/EditButton",
    });
    expect(exportMap.has("Empty")).toBe(false);
  });
});

describe("VitestOptimizeBarrels.rewriteBarrelImports", () => {
  const barrelRules = new Map<string, BarrelExportMap>([
    [
      "@avandar/utils",
      new Map<string, BarrelExportTarget>([
        [
          "propEq",
          {
            exportKind: "named",
            originalName: "propEq",
            targetPath: "/repo/utils/propEq.ts",
          },
        ],
        [
          "isDefined",
          {
            exportKind: "named",
            originalName: "isDefined",
            targetPath: "/repo/utils/isDefined.ts",
          },
        ],
      ]),
    ],
    [
      "@tabler/icons-react",
      new Map<string, BarrelExportTarget>([
        [
          "IconCheck",
          {
            exportKind: "default",
            originalName: "default",
            targetPath: "/repo/icons/IconCheck.mjs",
          },
        ],
      ]),
    ],
  ]);

  it("rewrites named barrel imports to direct target imports", () => {
    const code = [
      'import { propEq, isDefined as defined } from "@avandar/utils";',
      'import { IconCheck as CheckIcon } from "@tabler/icons-react";',
    ].join("\n");

    const rewritten = VitestOptimizeBarrels.rewriteBarrelImports({
      code,
      barrelRules,
    });

    expect(rewritten).toBe(
      [
        'import { propEq } from "/repo/utils/propEq.ts";',
        'import { isDefined as defined } from "/repo/utils/isDefined.ts";',
        'import CheckIcon from "/repo/icons/IconCheck.mjs";',
      ].join("\n"),
    );
  });

  it("leaves type-only imports and unknown symbols untouched", () => {
    const code = [
      'import type { UUID } from "@avandar/utils";',
      'import { type UUID as Id, propEq, unknownHelper } from "@avandar/utils";',
    ].join("\n");

    const rewritten = VitestOptimizeBarrels.rewriteBarrelImports({
      code,
      barrelRules,
    });

    expect(rewritten).toBe(
      [
        'import type { UUID } from "@avandar/utils";',
        'import { propEq } from "/repo/utils/propEq.ts";',
        'import { type UUID as Id, unknownHelper } from "@avandar/utils";',
      ].join("\n"),
    );
  });

  it("skips rewriting a package in a file that calls vi.mock on it", () => {
    const code = [
      'import { propEq } from "@avandar/utils";',
      'vi.mock("@avandar/utils", () => ({ propEq: () => true }));',
    ].join("\n");

    const rewritten = VitestOptimizeBarrels.rewriteBarrelImports({
      code,
      barrelRules,
    });

    expect(rewritten).toBeUndefined();
  });

  it("skips rewriting a package in a file that calls vi.doMock on it", () => {
    const code = [
      "import { propEq } from '@avandar/utils';",
      "vi.doMock('@avandar/utils', () => ({ propEq: () => true }));",
    ].join("\n");

    const rewritten = VitestOptimizeBarrels.rewriteBarrelImports({
      code,
      barrelRules,
    });

    expect(rewritten).toBeUndefined();
  });

  it("skips import blocks containing inline comments", () => {
    const code = [
      "import {",
      "  // keep comment safe",
      "  propEq,",
      '} from "@avandar/utils";',
    ].join("\n");

    const rewritten = VitestOptimizeBarrels.rewriteBarrelImports({
      code,
      barrelRules,
    });

    expect(rewritten).toBeUndefined();
  });

  it("ignores import syntax embedded inside string literals", () => {
    const code = 'const snippet = `import { propEq } from "@avandar/utils"`;';

    const rewritten = VitestOptimizeBarrels.rewriteBarrelImports({
      code,
      barrelRules,
    });

    expect(rewritten).toBeUndefined();
  });
});

describe("VitestOptimizeBarrels.createPlugin", () => {
  it("rewrites only AvaUiProvider from @avandar/ui and keeps other UI exports", () => {
    const plugin = VitestOptimizeBarrels.createPlugin(process.cwd());
    const transform =
      typeof plugin.transform === "function"
        ? plugin.transform
        : plugin.transform?.handler;
    expect(transform).toBeDefined();

    // Rollup's `TransformPluginContext` requires 20+ methods on `this`, which
    // this pure string transform does not read.
    const result = transform!.call(
      {} as never,
      'import { AvaUiProvider, Link } from "@avandar/ui";',
      "/repo/src/example.tsx",
    );

    expect(result).toEqual({
      code: [
        `import { AvaUiProvider } from ${JSON.stringify(`${process.cwd()}/packages/web/ui/src/UiProvider/AvaUiProvider`)};`,
        'import { Link } from "@avandar/ui";',
      ].join("\n"),
      map: null,
    });
  });
});
