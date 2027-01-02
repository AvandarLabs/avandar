import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import stylelint from "stylelint";
import { expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../../../../../..");
const RULE = "avandar/no-tailwind-directives";
const FIXTURES = [
  { path: "src/a.css", source: "@tailwind base;\n", codes: [RULE] },
  {
    path: "apps/ava-video-producer/a.css",
    source: "@tailwind utilities;\n",
    codes: [RULE],
  },
  {
    path: "src/nested/mixed.css",
    source: ".item {\n  @apply px-4;\n}\n",
    codes: [RULE],
  },
  {
    path: "apps/ava-video-producer/nested/valid.css",
    source: "@layer base {\n  a {\n    color: red;\n  }\n}\n",
    codes: [],
  },
  {
    path: "src/missing.css",
    source:
      "/* stylelint-disable-next-line avandar/no-tailwind-directives */\n@tailwind base;\n",
    codes: ["avandar/require-disable-reason"],
  },
  {
    path: "src/accepted.css",
    source:
      "/* stylelint-disable-next-line avandar/no-tailwind-directives -- Reset dependency */\n@tailwind base;\n",
    codes: [],
  },
  {
    path: "src/generated.gen.css",
    source: "@tailwind base;\n",
    codes: [],
    ignored: true,
  },
  {
    path: "apps/ava-video-producer/generated.gen.css",
    source: "@tailwind base;\n",
    codes: [],
    ignored: true,
  },
  {
    path: "shared/outside.css",
    source: "@tailwind base;\n",
    codes: [],
    outside: true,
  },
  { path: "root.css", source: "@tailwind base;\n", codes: [], outside: true },
];

it("uses both configured CSS globs and preserves guided sources through fixes", async () => {
  const directory = mkdtempSync(join(tmpdir(), "tailwind-root-rules-"));
  try {
    symlinkSync(join(ROOT, "node_modules"), join(directory, "node_modules"));
    const configFile = join(directory, "stylelint.config.js");
    copyFileSync(join(ROOT, "stylelint.config.js"), configFile);
    const packageFile = join(directory, "package.json");
    copyFileSync(join(ROOT, "package.json"), packageFile);
    const { scripts } = JSON.parse(readFileSync(packageFile, "utf8"));
    const files = [...scripts["lint:css"].matchAll(/"([^"]+)"/g)].map(
      (match) => {
        return match[1];
      },
    );
    expect(files).toEqual(["src/**/*.css", "apps/ava-video-producer/**/*.css"]);
    expect(scripts["lint"]).toContain(scripts["lint:css"]);
    expect(scripts["lint:css:fix"]).toBe(`${scripts["lint:css"]} --fix`);
    FIXTURES.forEach(({ path, source }) => {
      const file = join(directory, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, source);
    });

    for (const fix of [false, true, true]) {
      const result = await stylelint.lint({
        files,
        cwd: directory,
        configFile,
        fix,
      });
      const byPath = new Map(
        result.results.map((entry) => {
          return [relative(directory, entry.source!), entry];
        }),
      );
      const selectedPaths = FIXTURES.filter(({ outside }) => {
        return !outside;
      })
        .map(({ path }) => {
          return path;
        })
        .sort();
      expect([...byPath.keys()].sort()).toEqual(selectedPaths);
      FIXTURES.forEach(({ path, source, codes, ignored, outside }) => {
        const entry = byPath.get(path);
        if (outside) {
          expect(entry).toBeUndefined();
        } else {
          expect(entry?.source).toBe(join(directory, path));
          expect(Boolean(entry?.ignored)).toBe(Boolean(ignored));
          expect(
            entry?.warnings
              .map(({ rule }) => {
                return rule;
              })
              .sort(),
          ).toEqual([...codes].sort());
          expect(
            entry?.warnings.map(({ severity }) => {
              return severity;
            }),
          ).toEqual(
            codes.map(() => {
              return "error";
            }),
          );
        }
        expect(readFileSync(join(directory, path))).toEqual(
          Buffer.from(source),
        );
      });
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
