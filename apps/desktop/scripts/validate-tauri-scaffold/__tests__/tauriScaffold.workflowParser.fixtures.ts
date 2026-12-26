import { parse } from "yaml";

/** One step of a workflow job, with the fields these tests read. */
export type WorkflowStep = {
  env?: Record<string, string>;
  if?: string;
  name?: string;
  run?: string;
  shell?: string;
  uses?: string;
  with?: Record<string, unknown>;
};

/** The compile-and-test job of the desktop workflow. */
export type WorkflowJob = {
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
      step.env === undefined
        ? undefined
        : _toStringRecord({ message, value: step.env }),
    if: _toOptionalString({ message, value: step.if }),
    name: _toOptionalString({ message, value: step.name }),
    run: _toOptionalString({ message, value: step.run }),
    shell: _toOptionalString({ message, value: step.shell }),
    uses: _toOptionalString({ message, value: step.uses }),
    with:
      step.with === undefined
        ? undefined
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
  const strategyMatrix = _toRecord({
    message: matrixMessage,
    value: strategy.matrix,
  });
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
      matrix: { include: _toWorkflowTargets(strategyMatrix.include) },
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

/** Parses the workflow YAML, and throws when a required part is malformed. */
export function parseWorkflowDefinition(
  workflowSource: string,
): WorkflowDefinition {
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
