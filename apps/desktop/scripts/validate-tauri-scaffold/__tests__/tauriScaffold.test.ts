import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  desktopDirectory,
  expectDesktopTauriWorkflow,
  readDesktopTauriWorkflow,
} from "./tauriScaffold.workflowExpectations.fixtures";

const EXPECTED_TAURI_SCRIPTS = {
  tauri: "tauri",
  "cargo:check":
    "cargo check --manifest-path src-tauri/Cargo.toml --all-targets",
  "cargo:fmt": "cargo fmt --manifest-path src-tauri/Cargo.toml --check",
  "cargo:test": "cargo test --manifest-path src-tauri/Cargo.toml",
  "cargo:clippy":
    "cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings",
} as const;

const EXPECTED_BUNDLE_ICON_PATHS = [
  "icons/32x32.png",
  "icons/128x128.png",
  "icons/128x128@2x.png",
  "icons/icon.icns",
  "icons/icon.ico",
] as const;

describe("Tauri desktop scaffold", () => {
  it("provides the crate files and exact desktop CLI scripts", async () => {
    await expect(
      Promise.all([
        access(resolve(desktopDirectory, "src-tauri/tauri.conf.json")),
        access(resolve(desktopDirectory, "src-tauri/Cargo.toml")),
      ]),
    ).resolves.toEqual([undefined, undefined]);

    const packageJson = JSON.parse(
      await readFile(resolve(desktopDirectory, "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };

    expect(
      Object.fromEntries(
        Object.keys(EXPECTED_TAURI_SCRIPTS).map((scriptName) => {
          return [scriptName, packageJson.scripts[scriptName]];
        }),
      ),
    ).toEqual(EXPECTED_TAURI_SCRIPTS);
  });

  it("configures supported macOS window behavior, generated bundle icons, and Clippy lints", async () => {
    const tauriConfig = JSON.parse(
      await readFile(
        resolve(desktopDirectory, "src-tauri/tauri.conf.json"),
        "utf8",
      ),
    ) as {
      app: {
        windows: Array<{ hiddenTitle?: boolean; titleBarStyle?: string }>;
      };
      bundle: { icon: string[] };
    };
    const cargoManifest = await readFile(
      resolve(desktopDirectory, "src-tauri/Cargo.toml"),
      "utf8",
    );

    expect(tauriConfig.app.windows).toContainEqual(
      expect.objectContaining({
        hiddenTitle: true,
        titleBarStyle: "Overlay",
      }),
    );
    expect(tauriConfig.bundle.icon).toEqual(EXPECTED_BUNDLE_ICON_PATHS);
    await expect(
      Promise.all(
        EXPECTED_BUNDLE_ICON_PATHS.map((iconPath) => {
          return access(resolve(desktopDirectory, "src-tauri", iconPath));
        }),
      ),
    ).resolves.toEqual(
      Array(EXPECTED_BUNDLE_ICON_PATHS.length).fill(undefined),
    );
    expect(cargoManifest).toContain(
      '[lints.clippy]\npedantic = "warn"\nnursery = "warn"',
    );
  });

  it("compiles the spike on the three supported native CI targets", async () => {
    const workflow = await readDesktopTauriWorkflow();

    expectDesktopTauriWorkflow(workflow);
  });

  it("keeps the runner context out of job settings", async () => {
    const workflow = parse(await readDesktopTauriWorkflow()) as {
      jobs: Record<string, { env?: Record<string, string> }>;
    };

    // GitHub rejects the whole file when a job's `env` reads `runner`
    expect(
      JSON.stringify(workflow.jobs["compile-and-test"]?.env ?? {}),
    ).not.toContain("runner.");
  });

  it("rejects a release action outside the permitted action set", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const releaseWorkflow = workflow.replace(
      "      - uses: actions/checkout@v5",
      "      - uses: actions/checkout@v5\n      - uses: softprops/action-gh-release@v2",
    );
    expect(releaseWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(releaseWorkflow);
    }).toThrow(
      "workflow uses unsupported action: softprops/action-gh-release@v2",
    );
  });

  it("rejects a protected environment on the compile job", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const protectedWorkflow = workflow.replace(
      "    runs-on: ${{ matrix.runner }}",
      "    runs-on: ${{ matrix.runner }}\n    environment: desktop-signing",
    );
    expect(protectedWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(protectedWorkflow);
    }).toThrow("workflow job compile-and-test must not define environment");
  });

  it("rejects job-level permissions on the compile job", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const elevatedWorkflow = workflow.replace(
      "    runs-on: ${{ matrix.runner }}",
      "    runs-on: ${{ matrix.runner }}\n    permissions:\n      contents: write",
    );
    expect(elevatedWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(elevatedWorkflow);
    }).toThrow("workflow job compile-and-test must not define permissions");
  });

  it("rejects release publication through the GitHub CLI", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const publishingWorkflow = workflow.replace(
      "      - run: corepack enable",
      "      - run: corepack enable\n      - run: gh api --method POST repos/example/avandar/releases",
    );
    expect(publishingWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(publishingWorkflow);
    }).toThrow("workflow run step contains a release publication command");
  });

  it("rejects multiline GitHub CLI release publication", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const multilineReleaseStep = [
      "      - run: corepack enable",
      "      - run: |",
      "          gh api --method POST \\",
      "            repos/example/avandar/releases",
    ].join("\n");
    const publishingWorkflow = workflow.replace(
      "      - run: corepack enable",
      multilineReleaseStep,
    );
    expect(publishingWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(publishingWorkflow);
    }).toThrow("workflow run step contains forbidden executable: gh");
  });

  it("rejects an extra push trigger", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const pushWorkflow = workflow.replace(
      "on:\n  pull_request:",
      "on:\n  push:\n    branches:\n      - develop\n  pull_request:",
    );
    expect(pushWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(pushWorkflow);
    }).toThrow(
      "workflow on must define exactly pull_request and workflow_dispatch",
    );
  });

  it("rejects extra pull-request trigger configuration", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const branchWorkflow = workflow.replace(
      "  pull_request:\n    paths:",
      "  pull_request:\n    branches:\n      - develop\n    paths:",
    );
    expect(branchWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(branchWorkflow);
    }).toThrow("workflow pull_request must define only paths");
  });

  it("rejects manual-dispatch inputs", async () => {
    const workflow = await readDesktopTauriWorkflow();
    const dispatchWorkflow = workflow.replace(
      "  workflow_dispatch:",
      "  workflow_dispatch:\n    inputs:\n      release:\n        required: false",
    );
    expect(dispatchWorkflow).not.toBe(workflow);

    expect(() => {
      expectDesktopTauriWorkflow(dispatchWorkflow);
    }).toThrow("workflow workflow_dispatch must be empty");
  });

  it("rejects target-looking text outside a workflow matrix", () => {
    const malformedWorkflow = `
name: Misleading target text
description: |
  - runner: macos-15
    target: aarch64-apple-darwin
  - runner: macos-15-intel
    target: x86_64-apple-darwin
  - runner: windows-latest
    target: x86_64-pc-windows-msvc
on:
  pull_request:
    paths:
      - ".github/workflows/desktop-tauri-spike.yaml"
      - "apps/desktop/**"
      - "package.json"
      - "pnpm-lock.yaml"
      - "vite.config.ts"
  workflow_dispatch:
permissions:
  contents: read
env:
  NODE_VERSION: 24.15.0
jobs:
  compile-and-test:
    runs-on: \${{ matrix.runner }}
    steps: []
`;

    expect(() => {
      expectDesktopTauriWorkflow(malformedWorkflow);
    }).toThrow(
      "workflow job compile-and-test must define strategy.matrix.include",
    );
  });
});
