import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { runCli } from "../cli/cliHelpers";
import type { CoverageReport } from "../cli/coverageHelpers";

const ROOT: string = resolve(import.meta.dirname, "../../../../..");
const RULE: string = "avandar/no-tailwind-directives";
const SOURCE: string = ".reviewed { color: red; }\n";
const directories: string[] = [];

afterEach(() => {
  directories.splice(0).forEach((directory) => {
    rmSync(directory, { recursive: true, force: true });
  });
});

function _createRepository(): string {
  const directory = mkdtempSync(join(tmpdir(), "css-coverage-"));
  directories.push(directory);
  symlinkSync(join(ROOT, "node_modules"), join(directory, "node_modules"));
  mkdirSync(join(directory, "src"));
  mkdirSync(join(directory, "apps/ava-video-producer"), { recursive: true });
  writeFileSync(join(directory, "src/reviewed.css"), SOURCE);
  writeFileSync(
    join(directory, "apps/ava-video-producer/reviewed.css"),
    SOURCE,
  );
  const command = 'stylelint "src/**/*.css" "apps/ava-video-producer/**/*.css"';
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({
      ...JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")),
      type: "module",
      scripts: { lint: `oxlint . && ${command}`, "lint:css": command },
    }),
  );
  writeFileSync(
    join(directory, "stylelint.config.js"),
    readFileSync(join(ROOT, "stylelint.config.js")),
  );
  return directory;
}

function _setRefusal({
  directory,
  reason,
  path,
}: Readonly<{ directory: string; reason: string; path: string }>): void {
  let config = readFileSync(join(directory, "stylelint.config.js"), "utf8");
  if (["disabled", "warning"].includes(reason)) {
    config = `export default { plugins: ['@avandar/lint-css/stylelint'], rules: { '${RULE}': ${reason === "disabled" ? "null" : reason === "fix-disabled" ? "[true, { disableFix: true }]" : "[true, { severity: 'warning' }]"} } };`;
  } else if (reason === "source-disabled") {
    writeFileSync(
      join(directory, path),
      `/* stylelint-disable-next-line ${RULE} -- fixture exception */\n@tailwind utilities;\n${SOURCE}`,
    );
  } else if (reason === "excluded") {
    writeFileSync(join(directory, ".stylelintignore"), `${path}\n`);
  } else if (reason === "unselected" || reason === "unknown-command") {
    const packagePath = join(directory, "package.json");
    const manifest = JSON.parse(readFileSync(packagePath, "utf8"));
    manifest.scripts["lint:css"] =
      reason === "unselected"
        ? path.startsWith("src/")
          ? 'stylelint "apps/**/*.css"'
          : 'stylelint "src/**/*.css"'
        : 'stylelint --custom-syntax unknown "src/**/*.css"';
    manifest.scripts.lint = manifest.scripts["lint:css"];
    writeFileSync(packagePath, JSON.stringify(manifest));
  } else if (reason === "missing-engine") {
    rmSync(join(directory, "node_modules"));
  } else if (reason === "missing-plugin") {
    config = `export default { rules: { '${RULE}': true } };`;
  } else if (reason === "replaced-plugin") {
    writeFileSync(
      join(directory, "replacement.js"),
      `export default { ruleName: '${RULE}', rule: () => () => {} };`,
    );
    config = `export default { plugins: ['./replacement.js'], rules: { '${RULE}': true } };`;
  } else if (reason === "malformed") {
    config = "export default { invalid";
  } else if (reason === "parse-error") {
    writeFileSync(join(directory, path), "/* Unclosed");
  }
  writeFileSync(join(directory, "stylelint.config.js"), config);
}

async function _coverage({
  directory,
  path = "src/reviewed.css",
  expectedStatus = 0,
}: Readonly<{
  directory: string;
  path?: string | readonly string[];
  expectedStatus?: number;
}>): Promise<CoverageReport> {
  const stdout: string[] = [];
  const paths = typeof path === "string" ? [path] : path;
  const status = await runCli({
    args: ["coverage", ...paths, "--format", "json", "--no-prompt"],
    io: {
      cwd: directory,
      stdout: (value) => {
        stdout.push(value);
      },
      stderr: () => {},
    },
  });
  expect(status).toBe(expectedStatus);
  const result = JSON.parse(stdout.join(""));
  return result;
}

it.each(["src/reviewed.css", "apps/ava-video-producer/reviewed.css"])(
  "proves supported CSS markers at the selected original filename: %s",
  async (path) => {
    const directory = _createRepository();
    const result = await _coverage({ directory: directory, path: path });
    expect(result.outcomes).toContainEqual(
      expect.objectContaining({
        path: join(directory, path),
        ruleId: "avlint-ts-039",
        language: "css",
        capability: "tailwind-directives",
        state: "enforced",
      }),
    );

    expect(result.outcomes).toContainEqual(
      expect.objectContaining({
        path: join(directory, path),
        ruleId: "avlint-css-001",
        capability: "standalone-prose-comments",
        state: "enforced",
      }),
    );
    expect(result.outcomes).toContainEqual(
      expect.objectContaining({
        path: join(directory, path),
        ruleId: "avlint-ts-039",
        capability: "other-css-syntax",
        state: "fallback",
      }),
    );
    expect(readFileSync(join(directory, path), "utf8")).toBe(SOURCE);
  },
);

it.each(
  ["src/reviewed.css", "apps/ava-video-producer/reviewed.css"].flatMap(
    (path) => {
      return [
        "disabled",
        "warning",
        "source-disabled",
        "excluded",
        "unselected",
        "unknown-command",
        "missing-engine",
        "missing-plugin",
        "replaced-plugin",
        "malformed",
        "parse-error",
      ].map((reason) => {
        return { path, reason };
      });
    },
  ),
)("refuses coverage for $path when $reason", async ({ path, reason }) => {
  const directory = _createRepository();
  _setRefusal({ directory: directory, reason: reason, path });
  const original = readFileSync(join(directory, path), "utf8");
  const result = await _coverage({
    directory: directory,
    path,
    expectedStatus: ["missing-plugin", "malformed", "parse-error"].includes(
      reason,
    )
      ? 1
      : 0,
  });
  expect(result.outcomes).toContainEqual(
    expect.objectContaining({
      path: join(directory, path),
      ruleId: "avlint-ts-039",
      capability: "tailwind-directives",
      state: "fallback",
    }),
  );
  expect(readFileSync(join(directory, path), "utf8")).toBe(original);
});
