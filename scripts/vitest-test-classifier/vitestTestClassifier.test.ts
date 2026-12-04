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

function _writeRepoFile(
  rootDir: string,
  relativePath: string,
  content: string,
): void {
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

  it("returns true for @vitest-environment, @vitest-isolate, process.env, and global DOM or i18n mutations", () => {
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

    _writeRepoFile(
      root,
      "src/math/add.test.ts",
      'import { expect, it } from "vitest";\nit("works", () => expect(1).toBe(1));',
    );
    _writeRepoFile(
      root,
      "src/api/client.test.ts",
      'import { vi } from "vitest";\nvi.mock("./net");',
    );
    _writeRepoFile(
      root,
      "src/ui/Card.test.tsx",
      'import { expect, it } from "vitest";\nit("renders", () => expect(1).toBe(1));',
    );
    _writeRepoFile(
      root,
      "src/ui/TrayFixture.tsx",
      'import { vi } from "vitest";\nvi.mock("@/hooks/useWorkspace");',
    );
    _writeRepoFile(
      root,
      "src/ui/Tray.test.tsx",
      'import { helper } from "./TrayFixture";\nexpect(helper).toBeDefined();',
    );
    // Excluded directories and executed tests must not be included.
    _writeRepoFile(root, "apps/cli/foo.test.ts", "export {};");
    _writeRepoFile(root, "packages/utils/bar.test.ts", "export {};");
    _writeRepoFile(root, "tests/e2e/login.spec.ts", "export {};");
    _writeRepoFile(root, "src/sql/query.executed.test.ts", "export {};");

    const classified = classifyFrontendTestFiles(root);

    expect(classified).toEqual({
      "node-shared": ["src/math/add.test.ts"],
      "node-isolated": ["src/api/client.test.ts"],
      "dom-shared": ["src/ui/Card.test.tsx"],
      "dom-isolated": ["src/ui/Tray.test.tsx"],
    });
  });
});
