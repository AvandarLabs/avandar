import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

type WorkflowStep = {
  env?: Record<string, string>;
  if?: string;
  name?: string;
  run?: string;
  shell?: string;
  uses?: string;
  with?: Record<string, unknown>;
};

type WorkflowJob = {
  "runs-on": string;
  environment?: unknown;
  permissions?: unknown;
  steps: WorkflowStep[];
  strategy: {
    matrix: {
      include: Array<{ runner: string; target: string }>;
    };
  };
};

type WorkflowDefinition = {
  env: Record<string, string>;
  jobs: Record<string, unknown> & { "compile-and-test": WorkflowJob };
  on: {
    pull_request: { paths: string[] };
    workflow_dispatch: unknown;
  };
  permissions: Record<string, string>;
};

const desktopDirectory =
  process.cwd().endsWith("apps/desktop") ?
    process.cwd()
  : resolve(process.cwd(), "apps/desktop");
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

const EXPECTED_CI_TARGETS = [
  { runner: "macos-15", target: "aarch64-apple-darwin" },
  { runner: "macos-15-intel", target: "x86_64-apple-darwin" },
  { runner: "windows-latest", target: "x86_64-pc-windows-msvc" },
] as const;

const EXPECTED_CI_PATHS = [
  ".github/workflows/desktop-tauri-spike.yaml",
  "apps/desktop/**",
  "package.json",
  "pnpm-lock.yaml",
  "vite.config.ts",
] as const;

const ALLOWED_WORKFLOW_ACTIONS = [
  "actions/checkout@v5",
  "actions/setup-node@v5",
  "dtolnay/rust-toolchain@stable",
  "Swatinem/rust-cache@v2",
  "actions/upload-artifact@v4",
] as const;

const RELEASE_PUBLICATION_COMMANDS = [
  /\bgh\s+release\b/i,
  /\bgh\s+api\b[^\n]*(?:\/releases(?:\/|\b)|uploads\.github\.com)/i,
  /\b(?:npm|pnpm|yarn|cargo)\s+publish\b/i,
  /\btwine\s+upload\b/i,
  /\b(?:curl|wget)\b[^\n]*(?:uploads\.github\.com|\/releases(?:\/|\b))/i,
] as const;

const FORBIDDEN_RUN_EXECUTABLES = ["gh", "curl", "wget"] as const;

function _toRecord(
  options: Readonly<{
    message: string;
    value: unknown;
  }>,
): Record<string, unknown> {
  if (
    typeof options.value !== "object" ||
    options.value === null ||
    Array.isArray(options.value)
  ) {
    throw new Error(options.message);
  }

  return options.value as Record<string, unknown>;
}

function _assertExactKeys(
  options: Readonly<{
    expectedKeys: readonly string[];
    message: string;
    record: Readonly<Record<string, unknown>>;
  }>,
): void {
  const actualKeys = Object.keys(options.record);
  const hasExpectedKeys = options.expectedKeys.every((expectedKey) => {
    return Object.hasOwn(options.record, expectedKey);
  });
  if (actualKeys.length !== options.expectedKeys.length || !hasExpectedKeys) {
    throw new Error(options.message);
  }
}

function _toOptionalString(
  options: Readonly<{
    message: string;
    value: unknown;
  }>,
): string | undefined {
  if (options.value !== undefined && typeof options.value !== "string") {
    throw new Error(options.message);
  }

  return options.value;
}

function _toStringRecord(
  options: Readonly<{
    message: string;
    value: unknown;
  }>,
): Record<string, string> {
  const record = _toRecord(options);
  Object.values(record).forEach((recordValue) => {
    if (typeof recordValue !== "string") {
      throw new Error(options.message);
    }
  });
  return record as Record<string, string>;
}

function _toStringArray(
  options: Readonly<{
    message: string;
    value: unknown;
  }>,
): string[] {
  if (
    !Array.isArray(options.value) ||
    !options.value.every((arrayValue) => {
      return typeof arrayValue === "string";
    })
  ) {
    throw new Error(options.message);
  }
  return options.value;
}

function _toWorkflowTarget(
  options: Readonly<{
    index: number;
    value: unknown;
  }>,
): { runner: string; target: string } {
  const message = `workflow matrix entry ${options.index} must define runner and target strings`;
  const target = _toRecord({ message, value: options.value });
  if (typeof target.runner !== "string" || typeof target.target !== "string") {
    throw new Error(message);
  }
  return { runner: target.runner, target: target.target };
}

function _toWorkflowTargets(value: unknown): Array<{
  runner: string;
  target: string;
}> {
  const message =
    "workflow job compile-and-test must define strategy.matrix.include";
  if (!Array.isArray(value)) {
    throw new Error(message);
  }
  return value.map((target, targetIndex) => {
    return _toWorkflowTarget({ index: targetIndex, value: target });
  });
}

function _toWorkflowStep(
  options: Readonly<{
    index: number;
    value: unknown;
  }>,
): WorkflowStep {
  const message = `workflow step ${options.index} must be a mapping with valid fields`;
  const step = _toRecord({ message, value: options.value });
  return {
    env:
      step.env === undefined ?
        undefined
      : _toStringRecord({ message, value: step.env }),
    if: _toOptionalString({ message, value: step.if }),
    name: _toOptionalString({ message, value: step.name }),
    run: _toOptionalString({ message, value: step.run }),
    shell: _toOptionalString({ message, value: step.shell }),
    uses: _toOptionalString({ message, value: step.uses }),
    with:
      step.with === undefined ?
        undefined
      : _toRecord({ message, value: step.with }),
  };
}

function _toWorkflowSteps(value: unknown): WorkflowStep[] {
  if (!Array.isArray(value)) {
    throw new Error("workflow job compile-and-test must define steps");
  }
  return value.map((step, stepIndex) => {
    return _toWorkflowStep({ index: stepIndex, value: step });
  });
}

function _toCompileJob(value: unknown): WorkflowJob {
  const job = _toRecord({
    message: "workflow jobs must define compile-and-test as a mapping",
    value,
  });
  const matrixMessage =
    "workflow job compile-and-test must define strategy.matrix.include";
  const strategy = _toRecord({ message: matrixMessage, value: job.strategy });
  const matrix = _toRecord({ message: matrixMessage, value: strategy.matrix });
  const runsOn = _toOptionalString({
    message: "workflow job compile-and-test must define runs-on",
    value: job["runs-on"],
  });
  if (runsOn === undefined) {
    throw new Error("workflow job compile-and-test must define runs-on");
  }
  return {
    "runs-on": runsOn,
    environment: job.environment,
    permissions: job.permissions,
    steps: _toWorkflowSteps(job.steps),
    strategy: {
      matrix: { include: _toWorkflowTargets(matrix.include) },
    },
  };
}

function _parseWorkflowTriggers(value: unknown): WorkflowDefinition["on"] {
  const triggers = _toRecord({
    message: "workflow on must be a mapping",
    value,
  });
  const pullRequest = _toRecord({
    message: "workflow pull_request must be a mapping",
    value: triggers.pull_request,
  });
  _assertExactKeys({
    expectedKeys: ["pull_request", "workflow_dispatch"],
    message:
      "workflow on must define exactly pull_request and workflow_dispatch",
    record: triggers,
  });
  _assertExactKeys({
    expectedKeys: ["paths"],
    message: "workflow pull_request must define only paths",
    record: pullRequest,
  });
  if (triggers.workflow_dispatch !== null) {
    throw new Error("workflow workflow_dispatch must be empty");
  }
  return {
    pull_request: {
      paths: _toStringArray({
        message: "workflow pull_request.paths must contain strings",
        value: pullRequest.paths,
      }),
    },
    workflow_dispatch: triggers.workflow_dispatch,
  };
}

function _parseWorkflowDefinition(workflowSource: string): WorkflowDefinition {
  const root = _toRecord({
    message: "workflow root must be a mapping",
    value: parse(workflowSource),
  });
  const jobs = _toRecord({
    message: "workflow jobs must be a mapping",
    value: root.jobs,
  });
  const compileJob = _toCompileJob(jobs["compile-and-test"]);

  return {
    env: _toStringRecord({
      message: "workflow env must contain strings",
      value: root.env,
    }),
    jobs: { ...jobs, "compile-and-test": compileJob },
    on: _parseWorkflowTriggers(root.on),
    permissions: _toStringRecord({
      message: "workflow permissions must contain strings",
      value: root.permissions,
    }),
  };
}

function _getWorkflowStep(
  options: Readonly<{
    name: string;
    steps: readonly WorkflowStep[];
  }>,
): WorkflowStep {
  const step = options.steps.find((candidateStep) => {
    return candidateStep.name === options.name;
  });

  if (step === undefined) {
    throw new Error(`missing workflow step: ${options.name}`);
  }
  return step;
}

function _expectWorkflowSetup(job: Readonly<WorkflowJob>): void {
  const corepackStepIndex = job.steps.findIndex((step) => {
    return step.run === "corepack enable";
  });
  const setupNodeStepIndex = job.steps.findIndex((step) => {
    return step.uses === "actions/setup-node@v5";
  });

  expect(job.steps).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ uses: "actions/checkout@v5" }),
      expect.objectContaining({ run: "pnpm install --frozen-lockfile" }),
      expect.objectContaining({ uses: "dtolnay/rust-toolchain@stable" }),
      expect.objectContaining({
        run: "rustup target add ${{ matrix.target }}",
      }),
      expect.objectContaining({ uses: "Swatinem/rust-cache@v2" }),
    ]),
  );
  expect(corepackStepIndex).toBeGreaterThanOrEqual(0);
  expect(setupNodeStepIndex).toBeGreaterThan(corepackStepIndex);
  expect(job.steps[setupNodeStepIndex]?.with).toEqual({
    "node-version": "${{ env.NODE_VERSION }}",
    cache: "pnpm",
    "package-manager-cache": true,
  });
}

function _expectWorkflowChecks(job: Readonly<WorkflowJob>): void {
  const macOsChecks = _getWorkflowStep({
    name: "Run Rust checks and spike tests",
    steps: job.steps,
  });
  const windowsChecks = _getWorkflowStep({
    name: "Run Rust checks and spike tests on Windows",
    steps: job.steps,
  });
  const requiredCommands = [
    "pnpm --filter @avandar/desktop cargo:fmt",
    "cargo clippy --manifest-path src-tauri/Cargo.toml --target",
    "cargo test --manifest-path src-tauri/Cargo.toml --target",
    "--test cross_platform_spike",
  ];

  expect(macOsChecks).toMatchObject({
    if: "runner.os != 'Windows'",
    shell: "bash",
  });
  expect(windowsChecks).toMatchObject({
    if: "runner.os == 'Windows'",
    shell: "pwsh",
  });
  requiredCommands.forEach((requiredCommand) => {
    expect(macOsChecks.run).toContain(requiredCommand);
    expect(windowsChecks.run).toContain(requiredCommand);
  });
  expect(macOsChecks.run).toContain("set -euo pipefail");
  expect(macOsChecks.run).toContain('tee "$LOG_DIRECTORY/cargo-fmt.log"');
  expect(macOsChecks.run).toContain('tee "$LOG_DIRECTORY/cargo-clippy.log"');
  expect(macOsChecks.run).toContain(
    'tee "$LOG_DIRECTORY/cross-platform-spike.log"',
  );
  expect(windowsChecks.run).toContain("$LASTEXITCODE");
  expect(windowsChecks.run).toContain("Join-Path");
  expect(windowsChecks.run).toContain("Tee-Object");
  expect(windowsChecks.run).toContain('"cross-platform-spike.log"');
}

function _expectWorkflowBuilds(job: Readonly<WorkflowJob>): void {
  const macOsBuild = _getWorkflowStep({
    name: "Build unsigned bundle",
    steps: job.steps,
  });
  const windowsBuild = _getWorkflowStep({
    name: "Build unsigned bundle on Windows",
    steps: job.steps,
  });

  expect(macOsBuild).toMatchObject({
    if: "runner.os != 'Windows'",
    shell: "bash",
  });
  expect(windowsBuild).toMatchObject({
    if: "runner.os == 'Windows'",
    shell: "pwsh",
  });
  expect(macOsBuild.run).toContain('tauri build --target "$TARGET"');
  expect(macOsBuild.run).toContain('tee "$LOG_DIRECTORY/tauri-build.log"');
  expect(windowsBuild.run).toContain("tauri build --target $env:TARGET");
  expect(windowsBuild.run).toContain('"tauri-build.log"');
}

function _expectWorkflowArtifacts(job: Readonly<WorkflowJob>): void {
  const logUpload = _getWorkflowStep({
    name: "Upload spike logs",
    steps: job.steps,
  });
  const bundleUpload = _getWorkflowStep({
    name: "Upload unsigned bundle",
    steps: job.steps,
  });

  expect(logUpload).toMatchObject({
    if: "${{ !cancelled() }}",
    uses: "actions/upload-artifact@v4",
    with: { path: "${{ runner.temp }}/desktop-tauri-spike-logs" },
  });
  expect(bundleUpload).toMatchObject({
    uses: "actions/upload-artifact@v4",
    with: {
      path: "apps/desktop/src-tauri/target/${{ matrix.target }}/release/bundle",
    },
  });
}

function _findForbiddenRunExecutable(runCommand: string): string | undefined {
  const normalizedCommand = runCommand.replace(/\\\r?\n/g, " ");
  const commandTokens = normalizedCommand
    .split(/[\s;&|()]+/)
    .map((commandToken) => {
      return commandToken.replace(/^["'`]+|["'`]+$/g, "");
    });
  return FORBIDDEN_RUN_EXECUTABLES.find((forbiddenExecutable) => {
    return commandTokens.some((commandToken) => {
      return (
        commandToken === forbiddenExecutable ||
        commandToken.endsWith(`/${forbiddenExecutable}`) ||
        commandToken.endsWith(`\\${forbiddenExecutable}`)
      );
    });
  });
}

function _expectNonPublishingJob(job: Readonly<WorkflowJob>): void {
  if (job.environment !== undefined) {
    throw new Error(
      "workflow job compile-and-test must not define environment",
    );
  }
  if (job.permissions !== undefined) {
    throw new Error(
      "workflow job compile-and-test must not define permissions",
    );
  }
  job.steps.forEach((step) => {
    const isAllowedAction =
      step.uses === undefined ||
      ALLOWED_WORKFLOW_ACTIONS.some((allowedAction) => {
        return allowedAction === step.uses;
      });
    if (!isAllowedAction) {
      throw new Error(`workflow uses unsupported action: ${step.uses}`);
    }
    if (
      RELEASE_PUBLICATION_COMMANDS.some((publicationCommand) => {
        return publicationCommand.test(step.run ?? "");
      })
    ) {
      throw new Error(
        "workflow run step contains a release publication command",
      );
    }
    const forbiddenExecutable = _findForbiddenRunExecutable(step.run ?? "");
    if (forbiddenExecutable !== undefined) {
      throw new Error(
        `workflow run step contains forbidden executable: ${forbiddenExecutable}`,
      );
    }
  });
}

function _expectDesktopTauriWorkflow(workflowSource: string): void {
  const workflowDefinition = _parseWorkflowDefinition(workflowSource);

  expect(Object.keys(workflowDefinition.on)).toEqual([
    "pull_request",
    "workflow_dispatch",
  ]);
  expect(workflowDefinition.on.pull_request.paths).toEqual(EXPECTED_CI_PATHS);
  expect(workflowDefinition.on.workflow_dispatch).toBeNull();
  expect(workflowDefinition.env).toEqual({ NODE_VERSION: "24.15.0" });
  expect(workflowDefinition.permissions).toEqual({ contents: "read" });
  expect(Object.keys(workflowDefinition.jobs)).toEqual(["compile-and-test"]);

  const compileJob = workflowDefinition.jobs["compile-and-test"];
  expect(compileJob["runs-on"]).toBe("${{ matrix.runner }}");
  expect(compileJob.strategy.matrix.include).toEqual(EXPECTED_CI_TARGETS);
  _expectWorkflowSetup(compileJob);
  _expectWorkflowChecks(compileJob);
  _expectWorkflowBuilds(compileJob);
  _expectWorkflowArtifacts(compileJob);
  _expectNonPublishingJob(compileJob);
}

async function _readDesktopTauriWorkflow(): Promise<string> {
  return readFile(
    resolve(
      desktopDirectory,
      "../../.github/workflows/desktop-tauri-spike.yaml",
    ),
    "utf8",
  );
}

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
    const workflow = await _readDesktopTauriWorkflow();

    _expectDesktopTauriWorkflow(workflow);
  });

  it("rejects a release action outside the permitted action set", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const releaseWorkflow = workflow.replace(
      "      - uses: actions/checkout@v5",
      "      - uses: actions/checkout@v5\n      - uses: softprops/action-gh-release@v2",
    );
    expect(releaseWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(releaseWorkflow);
    }).toThrow(
      "workflow uses unsupported action: softprops/action-gh-release@v2",
    );
  });

  it("rejects a protected environment on the compile job", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const protectedWorkflow = workflow.replace(
      "    runs-on: ${{ matrix.runner }}",
      "    runs-on: ${{ matrix.runner }}\n    environment: desktop-signing",
    );
    expect(protectedWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(protectedWorkflow);
    }).toThrow("workflow job compile-and-test must not define environment");
  });

  it("rejects job-level permissions on the compile job", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const elevatedWorkflow = workflow.replace(
      "    runs-on: ${{ matrix.runner }}",
      "    runs-on: ${{ matrix.runner }}\n    permissions:\n      contents: write",
    );
    expect(elevatedWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(elevatedWorkflow);
    }).toThrow("workflow job compile-and-test must not define permissions");
  });

  it("rejects release publication through the GitHub CLI", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const publishingWorkflow = workflow.replace(
      "      - run: corepack enable",
      "      - run: corepack enable\n      - run: gh api --method POST repos/example/avandar/releases",
    );
    expect(publishingWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(publishingWorkflow);
    }).toThrow("workflow run step contains a release publication command");
  });

  it("rejects multiline GitHub CLI release publication", async () => {
    const workflow = await _readDesktopTauriWorkflow();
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
      _expectDesktopTauriWorkflow(publishingWorkflow);
    }).toThrow("workflow run step contains forbidden executable: gh");
  });

  it("rejects an extra push trigger", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const pushWorkflow = workflow.replace(
      "on:\n  pull_request:",
      "on:\n  push:\n    branches:\n      - develop\n  pull_request:",
    );
    expect(pushWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(pushWorkflow);
    }).toThrow(
      "workflow on must define exactly pull_request and workflow_dispatch",
    );
  });

  it("rejects extra pull-request trigger configuration", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const branchWorkflow = workflow.replace(
      "  pull_request:\n    paths:",
      "  pull_request:\n    branches:\n      - develop\n    paths:",
    );
    expect(branchWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(branchWorkflow);
    }).toThrow("workflow pull_request must define only paths");
  });

  it("rejects manual-dispatch inputs", async () => {
    const workflow = await _readDesktopTauriWorkflow();
    const dispatchWorkflow = workflow.replace(
      "  workflow_dispatch:",
      "  workflow_dispatch:\n    inputs:\n      release:\n        required: false",
    );
    expect(dispatchWorkflow).not.toBe(workflow);

    expect(() => {
      _expectDesktopTauriWorkflow(dispatchWorkflow);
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
      _expectDesktopTauriWorkflow(malformedWorkflow);
    }).toThrow(
      "workflow job compile-and-test must define strategy.matrix.include",
    );
  });
});
