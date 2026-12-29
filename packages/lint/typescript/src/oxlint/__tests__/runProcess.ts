import { execFile } from "node:child_process";

/** The outcome of a finished child process. */
export type ProcessResult = {
  status: number | undefined;
  stdout: string;
  stderr: string;
  error: Error | undefined;
};

const MAX_OUTPUT_BYTES: number = 64 * 1024 * 1024;

/**
 * Runs a command to completion without blocking the Vitest worker. Use it in
 * integration tests, for example to lint fixtures with the `oxlint` binary.
 * A synchronous spawn blocks the worker's event loop for the whole child run,
 * so on a busy runner the worker misses Vitest's RPC replies and the file
 * fails with `Timeout calling "onTaskUpdate"`. A non-zero exit is returned in
 * `status`. Any other failure, such as a missing binary, a signal, or output
 * past `MAX_OUTPUT_BYTES`, is returned in `error`.
 */
export function runProcess(
  options: Readonly<{ command: string; args: readonly string[]; cwd?: string }>,
): Promise<ProcessResult> {
  return new Promise((resolve) => {
    execFile(
      options.command,
      options.args,
      { cwd: options.cwd, encoding: "utf8", maxBuffer: MAX_OUTPUT_BYTES },
      (error, stdout, stderr) => {
        // A non-zero exit sets a numeric `code`. Anything else, such as a
        // spawn failure, a signal, or too much output, sets no number.
        const exitCode =
          typeof error?.code === "number" ? error.code : undefined;
        resolve({
          status: error ? exitCode : 0,
          stdout,
          stderr,
          error: error && exitCode === undefined ? error : undefined,
        });
      },
    );
  });
}
