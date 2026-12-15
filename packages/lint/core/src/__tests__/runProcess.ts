import { spawn } from "node:child_process";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

/** The outcome of a finished child process, shaped like `spawnSync`'s. */
export type ProcessResult = {
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  error: Error | undefined;
};

/** Buffers a child's stdout and stderr as UTF-8 text. */
function _collectOutput(child: ChildProcessWithoutNullStreams): {
  stdout: string[];
  stderr: string[];
} {
  const output = { stdout: [] as string[], stderr: [] as string[] };
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    output.stdout.push(chunk);
  });
  child.stderr.on("data", (chunk: string) => {
    output.stderr.push(chunk);
  });
  return output;
}

type StartTimeoutOptions = {
  child: ChildProcessWithoutNullStreams;
  command: string;
  timeout: number | undefined;
  onTimeout: (error: Error) => void;
};

/**
 * Kills the child with `SIGTERM` once `timeout` milliseconds pass, reporting
 * an `ETIMEDOUT` error the way `spawnSync` does.
 */
function _startTimeout({
  child,
  command,
  timeout,
  onTimeout,
}: Readonly<StartTimeoutOptions>): NodeJS.Timeout | undefined {
  if (timeout === undefined) {
    return undefined;
  }
  return setTimeout(() => {
    onTimeout(
      Object.assign(new Error(`spawn ${command} ETIMEDOUT`), {
        code: "ETIMEDOUT",
      }),
    );
    child.kill("SIGTERM");
  }, timeout);
}

/**
 * Runs a command to completion without blocking the test worker.
 *
 * Integration tests use this instead of `spawnSync`. A synchronous spawn
 * blocks the Vitest worker's event loop for the whole child run, so the
 * worker cannot read Vitest's RPC replies and a long file fails with
 * `Timeout calling "onTaskUpdate"`. It also keeps `testTimeout` able to
 * interrupt a test that waits on a hung child. The result mirrors
 * `spawnSync`'s fields, and a spawn failure such as a missing binary is
 * returned in `error` rather than thrown. Like `spawnSync`, a `timeout` in
 * milliseconds kills the child with `SIGTERM` and reports `ETIMEDOUT`.
 */
export function runProcess(
  command: string,
  args: readonly string[],
  options: Readonly<{
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    timeout?: number;
  }> = {},
): Promise<ProcessResult> {
  return new Promise((resolve) => {
    let failure: Error | undefined;
    const child = spawn(command, args, { cwd: options.cwd, env: options.env });
    const output = _collectOutput(child);
    const timer = _startTimeout({
      child,
      command,
      timeout: options.timeout,
      onTimeout: (error) => {
        failure = error;
      },
    });
    const finish = (
      status: number | null,
      signal: NodeJS.Signals | null,
    ): void => {
      clearTimeout(timer);
      resolve({
        status,
        signal,
        stdout: output.stdout.join(""),
        stderr: output.stderr.join(""),
        error: failure,
      });
    };
    child.on("error", (error) => {
      failure = error;
      // A child that never started may not emit `close`, so settle here.
      if (child.pid === undefined) {
        finish(null, null);
      }
    });
    child.on("close", finish);
  });
}
