import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  classifyFrontendTestFiles,
  doesSourceRequireIsolation,
  extractRelativeImportSpecifiers,
} from "./vitestTestClassifier";

const tempDirs: string[] = [];

function _makeTempRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "vitest-classifier-"));
  tempDirs.push(dir);
  return dir;
}

function _writeRepoFile({
  rootDir,
  relativePath,
  content,
}: {
  rootDir: string;
  relativePath: string;
  content: string;
}): void {
  const fullPath = path.join(rootDir, relativePath);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, "utf-8");
}

afterEach(() => {
  tempDirs.splice(0).forEach((dir) => {
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("doesSourceRequireIsolation", () => {
  it("isolates tests that activate the shared app locale", () => {
    expect(doesSourceRequireIsolation('await activateLocale("es");')).toBe(
      true,
    );
  });

  it("returns false for a pure unit test with no mocks or env mutations", () => {
    const source = [
      'import { describe, expect, it } from "vitest";',
      'import { sum } from "./sum";',
      'describe("sum", () => { it("adds", () => expect(sum(1, 2)).toBe(3)); });',
    ].join("\n");

    expect(doesSourceRequireIsolation(source)).toBe(false);
  });

  it("returns true for vi.mock, vi.doMock, vi.stubEnv, vi.stubGlobal, and resetModules", () => {
    expect(doesSourceRequireIsolation('vi.mock("./foo", () => ({}));')).toBe(
      true,
    );
    expect(doesSourceRequireIsolation('vi.doMock("./foo", () => ({}));')).toBe(
      true,
    );
    expect(doesSourceRequireIsolation('vi.stubEnv("TZ", "UTC");')).toBe(true);
    expect(doesSourceRequireIsolation('vi.stubGlobal("fetch", fn);')).toBe(
      true,
    );
    expect(doesSourceRequireIsolation("vi.resetModules();")).toBe(true);
  });

  it("returns true for @vitest-environment, @vitest-isolate, process.env, and global DOM, i18n, or onlineManager mutations", () => {
    expect(
      doesSourceRequireIsolation("// @vitest-environment jsdom\nexport {};"),
    ).toBe(true);
    expect(doesSourceRequireIsolation("// @vitest-isolate\nexport {};")).toBe(
      true,
    );
    expect(
      doesSourceRequireIsolation('process.env.VITE_FEATURE_FLAGS = "x";'),
    ).toBe(true);
    expect(
      doesSourceRequireIsolation(
        'Object.defineProperty(window, "matchMedia", { value: fn });',
      ),
    ).toBe(true);
    expect(
      doesSourceRequireIsolation("i18n.loadAndActivate({ locale: 'fr' });"),
    ).toBe(true);
    expect(doesSourceRequireIsolation("onlineManager.setOnline(false);")).toBe(
      true,
    );
    expect(doesSourceRequireIsolation('import "fake-indexeddb/auto";')).toBe(
      true,
    );
    expect(doesSourceRequireIsolation("const db = new AvaDexie();")).toBe(true);
  });
});

describe("extractRelativeImportSpecifiers", () => {
  it("extracts static relative imports and ignores package imports", () => {
    const source = [
      'import { describe } from "vitest";',
      'import { renderTray } from "./ChatContextTrayTestFixtures";',
      'import "../shared/setupHelper";',
      'import type { Foo } from "./types";',
    ].join("\n");

    expect(extractRelativeImportSpecifiers(source)).toEqual([
      "./ChatContextTrayTestFixtures",
      "../shared/setupHelper",
    ]);
  });
});

describe("classifyFrontendTestFiles", () => {
  it("routes pure vs isolated node and dom tests, including 1-hop mock fixtures", () => {
    const root = _makeTempRepo();

    _writeRepoFile({
      rootDir: root,
      relativePath: "src/math/add.test.ts",
      content:
        'import { expect, it } from "vitest";\nit("works", () => expect(1).toBe(1));',
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "src/api/client.test.ts",
      content: 'import { vi } from "vitest";\nvi.mock("./net");',
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "src/ui/Card.test.tsx",
      content:
        'import { expect, it } from "vitest";\nit("renders", () => expect(1).toBe(1));',
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "src/ui/TrayFixture.tsx",
      content: 'import { vi } from "vitest";\nvi.mock("@/hooks/useWorkspace");',
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "src/ui/Tray.test.tsx",
      content:
        'import { helper } from "./TrayFixture";\nexpect(helper).toBeDefined();',
    });
    // Excluded directories and executed tests must not be included.
    _writeRepoFile({
      rootDir: root,
      relativePath: "apps/cli/foo.test.ts",
      content: "export {};",
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "packages/utils/bar.test.ts",
      content: "export {};",
    });
    _writeRepoFile({
      rootDir: root,
      relativePath:
        "agent-skills/public-skills/skills/video-capture/scripts/tests/markup.test.mjs",
      content: 'import { describe, it } from "node:test";',
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "tests/e2e/login.spec.ts",
      content: "export {};",
    });
    _writeRepoFile({
      rootDir: root,
      relativePath: "src/sql/query.executed.test.ts",
      content: "export {};",
    });

    const classified = classifyFrontendTestFiles(root);

    expect(classified).toEqual({
      "node-shared": ["src/math/add.test.ts"],
      "node-isolated": ["src/api/client.test.ts"],
      "dom-shared": ["src/ui/Card.test.tsx"],
      "dom-isolated": ["src/ui/Tray.test.tsx"],
    });
  });
});
