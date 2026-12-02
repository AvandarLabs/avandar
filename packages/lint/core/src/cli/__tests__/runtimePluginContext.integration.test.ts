import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";
import { installPublicPackages } from "../../__tests__/publicPackages.fixtures";
import {
  ORIGINAL,
  ROOT,
  collectRuntimePluginCoverage,
  createRuntimePluginRepository,
  directories,
} from "./RuntimePluginContextTestHelpers";

it.each(
  ["cwd", "filename"].flatMap((guard) => {
    return ["root", "nested", "override", "inherited"].map((location) => {
      return [guard, location];
    });
  }),
)(
  "keeps a %s-sensitive Avandar wrapper in fallback under %s config",
  async (guard, location) => {
    const { directory, config } = createRuntimePluginRepository();
    const originalPath = join(directory, "src/reviewed.ts");
    const ruleUrl = pathToFileURL(
      join(
        ROOT,
        "packages/lint/typescript/src/oxlint/rules/straight-line-object-construction.js",
      ),
    ).href;
    const compatUrl = pathToFileURL(
      join(
        ROOT,
        "packages/lint/typescript/node_modules/@oxlint/plugins/index.cjs",
      ),
    ).href;
    const runtimeGuard =
      guard === "cwd"
        ? `if (process.cwd() === ${JSON.stringify(directory)}) return {}; return rule.createOnce(context);`
        : `return { ...rule.createOnce(context), before() { return context.filename === ${JSON.stringify(originalPath)} ? false : undefined; } };`;
    writeFileSync(
      join(directory, "plugin.js"),
      `import { eslintCompatPlugin } from ${JSON.stringify(compatUrl)};
import { straightLineObjectConstruction as rule } from ${JSON.stringify(ruleUrl)};
export default eslintCompatPlugin({ meta: { name: "runtime-guard" }, rules: {
  "straight-line-object-construction": { ...rule, createOnce(context) { ${runtimeGuard} } },
} });\n`,
    );
    const guarded = {
      ...config,
      jsPlugins: [
        {
          name: "avandar",
          specifier: location === "nested" ? "../plugin.js" : "./plugin.js",
        },
      ],
    };
    if (location === "nested") {
      writeFileSync(
        join(directory, ".oxlintrc.json"),
        JSON.stringify({ ...config, jsPlugins: [], rules: { curly: "error" } }),
      );
      writeFileSync(
        join(directory, "src/.oxlintrc.json"),
        JSON.stringify(guarded),
      );
    } else if (location === "override") {
      writeFileSync(
        join(directory, ".oxlintrc.json"),
        JSON.stringify({
          ...config,
          jsPlugins: [],
          overrides: [
            {
              files: ["src/*.ts"],
              jsPlugins: guarded.jsPlugins,
              rules: config.rules,
            },
          ],
        }),
      );
    } else if (location === "inherited") {
      writeFileSync(join(directory, "base.json"), JSON.stringify(guarded));
      writeFileSync(
        join(directory, ".oxlintrc.json"),
        JSON.stringify({ ...config, jsPlugins: [], extends: ["./base.json"] }),
      );
    } else {
      writeFileSync(join(directory, ".oxlintrc.json"), JSON.stringify(guarded));
    }
    const original = spawnSync(
      join(ROOT, "node_modules/.bin/oxlint"),
      ["--format", "json", "src/reviewed.ts"],
      { cwd: directory, encoding: "utf8" },
    );
    expect(original.status, `${original.stdout}${original.stderr}`).toBe(0);
    expect(JSON.parse(original.stdout).diagnostics).toEqual([]);
    const result = await collectRuntimePluginCoverage({ directory: directory });
    expect(result.status).toBe(0);
    expect(result.outcomes).toContainEqual(
      expect.objectContaining({
        ruleId: "avlint-ts-013",
        capability: "fresh-data-object",
        state: "fallback",
        recovery: expect.stringContaining("plugin runtime context"),
      }),
    );
    expect(result.outcomes).toContainEqual(
      expect.objectContaining({ ruleId: "avlint-ts-001", state: "enforced" }),
    );
  },
);

it.each(["root", "nested", "override", "relative-entry"])(
  "proves the actual official Avandar implementation under %s registration",
  async (location) => {
    const { directory, config } = createRuntimePluginRepository();
    if (location === "nested") {
      writeFileSync(
        join(directory, "src/.oxlintrc.json"),
        JSON.stringify(config),
      );
    } else if (location === "override") {
      writeFileSync(
        join(directory, ".oxlintrc.json"),
        JSON.stringify({
          ...config,
          jsPlugins: [],
          overrides: [
            {
              files: ["src/*.ts"],
              jsPlugins: config.jsPlugins,
              rules: config.rules,
            },
          ],
        }),
      );
    } else if (location === "relative-entry") {
      const entry = join(ROOT, "packages/lint/typescript/src/oxlint/index.js");
      symlinkSync(entry, join(directory, "official-plugin.js"));
      config.jsPlugins[0]!.specifier = "./official-plugin.js";
      writeFileSync(join(directory, ".oxlintrc.json"), JSON.stringify(config));
    }
    const result = await collectRuntimePluginCoverage({ directory: directory });
    expect(result.status).toBe(0);
    expect(result.outcomes).toContainEqual(
      expect.objectContaining({
        ruleId: "avlint-ts-013",
        capability: "fresh-data-object",
        state: "enforced",
      }),
    );
  },
);

it("does not equate a conditional package wrapper with its official require target", async () => {
  const { directory } = createRuntimePluginRepository();
  rmSync(join(directory, "node_modules"));
  mkdirSync(join(directory, "node_modules/@avandar"), { recursive: true });
  readdirSync(join(ROOT, "node_modules"))
    .filter((name) => {
      return name !== "@avandar";
    })
    .forEach((name) => {
      symlinkSync(
        join(ROOT, "node_modules", name),
        join(directory, "node_modules", name),
      );
    });
  readdirSync(join(ROOT, "node_modules/@avandar"))
    .filter((name) => {
      return name !== "lint-typescript";
    })
    .forEach((name) => {
      symlinkSync(
        join(ROOT, "node_modules/@avandar", name),
        join(directory, "node_modules/@avandar", name),
      );
    });
  const pluginDirectory = join(
    directory,
    "node_modules/@avandar/lint-typescript",
  );
  mkdirSync(pluginDirectory);
  const originalPath = join(directory, "src/reviewed.ts");
  const ruleUrl = pathToFileURL(
    join(
      ROOT,
      "packages/lint/typescript/src/oxlint/rules/straight-line-object-construction.js",
    ),
  ).href;
  const compatUrl = pathToFileURL(
    join(
      ROOT,
      "packages/lint/typescript/node_modules/@oxlint/plugins/index.cjs",
    ),
  ).href;
  symlinkSync(
    join(ROOT, "packages/lint/typescript/src/oxlint/index.js"),
    join(pluginDirectory, "source.js"),
  );
  writeFileSync(
    join(pluginDirectory, "wrapper.js"),
    `import { eslintCompatPlugin } from ${JSON.stringify(compatUrl)};
import { straightLineObjectConstruction as rule } from ${JSON.stringify(ruleUrl)};
export default eslintCompatPlugin({ meta: { name: "conditional-wrapper" }, rules: {
  "straight-line-object-construction": { ...rule, createOnce(context) {
    return { ...rule.createOnce(context), before() { return context.filename === ${JSON.stringify(originalPath)} ? false : undefined; } };
  } },
} });\n`,
  );
  writeFileSync(
    join(pluginDirectory, "package.json"),
    JSON.stringify({
      name: "@avandar/lint-typescript",
      version: "0.1.0",
      type: "module",
      exports: {
        "./oxlint": {
          import: "./wrapper.js",
          require: "./source.js",
          default: "./wrapper.js",
        },
      },
    }),
  );
  const original = spawnSync(
    join(ROOT, "node_modules/.bin/oxlint"),
    ["--format", "json", "src/reviewed.ts"],
    { cwd: directory, encoding: "utf8" },
  );
  expect(original.status, `${original.stdout}${original.stderr}`).toBe(0);
  expect(JSON.parse(original.stdout).diagnostics).toEqual([]);
  const result = await collectRuntimePluginCoverage({ directory: directory });
  expect(result.status).toBe(0);
  expect(result.outcomes).toContainEqual(
    expect.objectContaining({
      ruleId: "avlint-ts-013",
      capability: "fresh-data-object",
      state: "fallback",
    }),
  );
  expect(result.outcomes).toContainEqual(
    expect.objectContaining({ ruleId: "avlint-ts-001", state: "enforced" }),
  );
});

it("proves the official packed entry from a standalone core package", async () => {
  const { directory } = createRuntimePluginRepository();
  rmSync(join(directory, "node_modules"));
  mkdirSync(join(directory, "node_modules/@avandar"), { recursive: true });
  readdirSync(join(ROOT, "node_modules"))
    .filter((name) => {
      return name !== "@avandar";
    })
    .forEach((name) => {
      symlinkSync(
        join(ROOT, "node_modules", name),
        join(directory, "node_modules", name),
      );
    });
  readdirSync(join(ROOT, "node_modules/@avandar"))
    .filter((name) => {
      return !["acclimate", "lint", "lint-typescript"].includes(name);
    })
    .forEach((name) => {
      symlinkSync(
        join(ROOT, "node_modules/@avandar", name),
        join(directory, "node_modules/@avandar", name),
      );
    });
  ["ajv", "yaml", "@avandar/acclimate"].forEach((name) => {
    if (!existsSync(join(directory, "node_modules", name))) {
      symlinkSync(
        join(ROOT, "packages/lint/core/node_modules", name),
        join(directory, "node_modules", name),
      );
    }
  });
  if (!existsSync(join(directory, "node_modules/@oxlint"))) {
    symlinkSync(
      join(ROOT, "packages/lint/typescript/node_modules/@oxlint"),
      join(directory, "node_modules/@oxlint"),
    );
  }
  installPublicPackages({
    directory: directory,
    names: ["core", "typescript"],
  });
  const result = spawnSync(
    process.execPath,
    [
      join(directory, "node_modules/@avandar/lint/dist/main.js"),
      "coverage",
      "src/reviewed.ts",
      "--format",
      "json",
      "--no-prompt",
    ],
    { cwd: directory, encoding: "utf8" },
  );
  expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);
  expect(JSON.parse(result.stdout).outcomes).toContainEqual(
    expect.objectContaining({
      ruleId: "avlint-ts-013",
      capability: "fresh-data-object",
      state: "enforced",
    }),
  );
  expect(readFileSync(join(directory, "src/reviewed.ts"), "utf8")).toBe(
    ORIGINAL,
  );
});

it("keeps the official utility-directory filename exclusion in the original context", async () => {
  const parent = realpathSync(
    mkdtempSync(join(tmpdir(), "runtime-utility-prefix-")),
  );
  directories.push(parent);
  const utilityDirectory = join(parent, "packages/shared/utils");
  mkdirSync(utilityDirectory, { recursive: true });
  const { directory, config } = createRuntimePluginRepository(utilityDirectory);
  const source =
    'import { identity, prop, propEq, isDefined } from "@avandar/utils";\nexport const result = [{ id: 1 }].map(function(row) { return row.id; });\n';
  writeFileSync(join(directory, "src/reviewed.ts"), source);
  writeFileSync(
    join(directory, ".oxlintrc.json"),
    JSON.stringify({
      ...config,
      rules: {
        ...config.rules,
        "avandar/property-helper-callbacks": "error",
        "avandar/optional-array-candidates": "error",
      },
    }),
  );
  const original = spawnSync(
    join(ROOT, "node_modules/.bin/oxlint"),
    ["--format", "json", "src/reviewed.ts"],
    { cwd: directory, encoding: "utf8" },
  );
  expect(original.status, `${original.stdout}${original.stderr}`).toBe(0);
  expect(JSON.parse(original.stdout).diagnostics).toEqual([]);
  const result = await collectRuntimePluginCoverage({
    directory: directory,
    expectedSource: source,
  });
  expect(result.status).toBe(0);
  ["avlint-ts-012", "avlint-ts-014"].forEach((ruleId) => {
    expect(
      result.outcomes.filter((entry: { ruleId: string; state: string }) => {
        return entry.ruleId === ruleId && entry.state === "enforced";
      }),
    ).toEqual([]);
  });
});
