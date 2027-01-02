import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runOxlintWithFixes } from "./OxlintRuleTestHelpers";
import { runProcess } from "./runProcess";
import {
  FIXTURES,
  JSX_EXTENSION,
  PRODUCT_COPY_EXCLUDES,
  PRODUCT_COPY_FILES,
  TEST_PATH_EXCLUDES,
} from "./uiGuidedRules.fixtures";
import { writeRootConfigCopy } from "./writeRootConfigCopy";
import type { OxlintJsonOutput } from "./OxlintRuleTestHelpers";

const ROOT = resolve(import.meta.dirname, "../../../../../..");

const selected = FIXTURES.filter(({ ignored }) => {
  return !ignored;
});

let directory = "";
let fixtureDirectory = "";
let listedFiles: string[] = [];
const passes: Array<{
  output: OxlintJsonOutput;
  sources: Map<string, Buffer>;
}> = [];

beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "ui-guided-rules-"));
  symlinkSync(join(ROOT, "node_modules"), join(directory, "node_modules"));
  fixtureDirectory = join(directory, "fixtures");
  mkdirSync(fixtureDirectory);
  writeRootConfigCopy({
    directory: fixtureDirectory,
    jsPluginNames: new Set(["avandar", "eslint-js"]),
    typeAware: false,
  });
  writeFileSync(
    join(fixtureDirectory, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, jsx: "preserve", noEmit: true },
      include: ["**/*"],
    }),
  );
  FIXTURES.forEach(({ path, source }) => {
    const file = join(fixtureDirectory, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  });
  const listing = await runProcess({
    command: join(ROOT, "node_modules/.bin/oxlint"),
    args: ["--config", ".oxlintrc.json", "--debug", "files", "."],
    cwd: fixtureDirectory,
  });
  expect(listing.error, listing.stderr).toBeUndefined();
  expect(listing.status, listing.stderr).toBe(0);
  listedFiles = listing.stdout.trim().split("\n").sort();
  for (const fixArgs of [[], ["--fix"], undefined]) {
    const output = await runOxlintWithFixes({
      directory: fixtureDirectory,
      fileCount: selected.length,
      fixArgs,
    });
    passes.push({
      output,
      sources: new Map(
        FIXTURES.map(({ path }) => {
          return [path, readFileSync(join(fixtureDirectory, path))];
        }),
      ),
    });
  }
}, 60_000);

afterAll(() => {
  if (directory) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("root guided UI rules", () => {
  it("selects exactly the included paths regardless of rule exclusions", () => {
    expect(listedFiles).toEqual(
      selected
        .map(({ path }) => {
          return path;
        })
        .sort(),
    );
  });

  it.each([
    {
      rule: "avandar/no-jsx-render-helper",
      files: ["**/*.{jsx,tsx}"],
    },
    {
      rule: "avandar/named-effect-callback",
      files: ["**/*.{js,jsx,ts,tsx}"],
    },
    {
      rule: "avandar/no-stateless-create-module",
      files: ["**/*.{ts,tsx}"],
      excludeFiles: ["**/*.d.ts"],
    },
    {
      rule: "avandar/translated-display-copy",
      files: PRODUCT_COPY_FILES,
      excludeFiles: PRODUCT_COPY_EXCLUDES,
    },
    {
      rule: "avandar/no-translation-function-escape",
      files: PRODUCT_COPY_FILES,
      excludeFiles: PRODUCT_COPY_EXCLUDES,
    },
    {
      rule: "avandar/static-ui-styles",
      files: ["src/**/*.{jsx,tsx}", "packages/web/*/src/**/*.{jsx,tsx}"],
      excludeFiles: TEST_PATH_EXCLUDES,
    },
  ])(
    "selects the exact override for $rule",
    ({ rule, files, excludeFiles }) => {
      const config = JSON.parse(
        readFileSync(join(fixtureDirectory, ".oxlintrc.json"), "utf8"),
      ) as {
        overrides: Array<{
          files: string[];
          excludeFiles?: string[];
          rules?: Record<string, unknown>;
        }>;
      };
      const matching = config.overrides.filter(({ rules }) => {
        return Object.hasOwn(rules ?? {}, rule);
      });
      expect(
        matching.map((entry) => {
          return {
            files: entry.files,
            excludeFiles: entry.excludeFiles,
            severity: entry.rules?.[rule],
          };
        }),
      ).toEqual([{ files, excludeFiles, severity: "error" }]);
    },
  );

  it.each(FIXTURES)(
    "reports exactly $codes in $path on all passes",
    ({ path, codes, source, ignored }) => {
      expect(listedFiles.includes(path)).toBe(!ignored);
      passes.forEach(({ output, sources }) => {
        const diagnostics = output.diagnostics.filter(({ filename }) => {
          return filename === path;
        });
        expect(
          diagnostics
            .map(({ code }) => {
              expect(code).toBeDefined();
              return code;
            })
            .sort(),
        ).toEqual([...codes].sort());
        expect(
          diagnostics
            .map(({ code, severity }) => {
              return [code, severity];
            })
            .sort(),
        ).toEqual(
          codes
            .map((code) => {
              return [code, code === JSX_EXTENSION ? "warning" : "error"];
            })
            .sort(),
        );
        expect(sources.get(path)).toEqual(Buffer.from(source));
      });
    },
  );
});
