import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect } from "vitest";
import { parseWorkflowDefinition } from "./tauriScaffold.workflowParser.fixtures";
import type {
  WorkflowJob,
  WorkflowStep,
} from "./tauriScaffold.workflowParser.fixtures";

/** The `apps/desktop` directory, wherever the test run starts. */
export const desktopDirectory = process.cwd().endsWith("apps/desktop")
  ? process.cwd()
  : resolve(process.cwd(), "apps/desktop");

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

/** Asserts that the workflow builds every target and publishes nothing. */
export function expectDesktopTauriWorkflow(workflowSource: string): void {
  const workflowDefinition = parseWorkflowDefinition(workflowSource);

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

/** Reads the desktop workflow file from the repository. */
export async function readDesktopTauriWorkflow(): Promise<string> {
  return readFile(
    resolve(
      desktopDirectory,
      "../../.github/workflows/desktop-tauri-spike.yaml",
    ),
    "utf8",
  );
}
