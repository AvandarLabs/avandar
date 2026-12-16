import { execFile, spawn } from "node:child_process";
import * as net from "node:net";
import { promisify } from "node:util";
import { promiseMapSequential } from "@avandar/utils";
import type {
  CommandOutputMode,
  CommandResult,
} from "@ava-cli/SupabaseCli/SupabaseLocalEnvironment/SupabaseLocalEnvironment.types";

const execFileAsync = promisify(execFile);

type RunCommandOptions = {
  command: string;
  args: readonly string[];
  cwd: string;
  env?: Readonly<Record<string, string>>;
  /** Inherited variables the child must not see, such as stale overrides. */
  shouldOmitEnvKey?: (envKey: string) => boolean;
  outputMode?: CommandOutputMode;
  transformStreamLine?: (line: string) => string;
};

function _createLineForwarder(
  options: Readonly<{
    write: (contents: string) => unknown;
    transformLine?: (line: string) => string;
  }>,
): { write: (chunk: string) => void; flush: () => void } {
  let bufferedContents = "";
  return {
    write: (chunk) => {
      const lines = `${bufferedContents}${chunk}`.split("\n");
      bufferedContents = lines.pop() ?? "";
      lines.forEach((line) => {
        const transformedLine = options.transformLine?.(line) ?? line;
        options.write(`${transformedLine}\n`);
      });
    },
    flush: () => {
      if (bufferedContents === "") {
        return;
      }
      options.write(
        options.transformLine?.(bufferedContents) ?? bufferedContents,
      );
      bufferedContents = "";
    },
  };
}

function _createOutputForwarders(transformLine?: (line: string) => string): {
  stdout: ReturnType<typeof _createLineForwarder>;
  stderr: ReturnType<typeof _createLineForwarder>;
} {
  return {
    stdout: _createLineForwarder({
      write: (contents) => {
        return process.stdout.write(contents);
      },
      transformLine,
    }),
    stderr: _createLineForwarder({
      write: (contents) => {
        return process.stderr.write(contents);
      },
      transformLine,
    }),
  };
}

function _flushOutputForwarders(
  outputForwarders: ReturnType<typeof _createOutputForwarders>,
): void {
  outputForwarders.stdout.flush();
  outputForwarders.stderr.flush();
}

/**
 * The child's environment, or undefined to inherit `process.env` unchanged.
 *
 * Leave `env` unset when nothing changes: passing a copy is a different call
 * than every caller without overrides makes.
 */
function _makeChildEnv(
  options: Readonly<RunCommandOptions>,
): NodeJS.ProcessEnv | undefined {
  const { env, shouldOmitEnvKey } = options;
  if (env === undefined && shouldOmitEnvKey === undefined) {
    return undefined;
  }
  const inheritedEnv = Object.fromEntries(
    Object.entries(process.env).filter(([envKey]) => {
      return !shouldOmitEnvKey?.(envKey);
    }),
  );
  return { ...inheritedEnv, ...env };
}

function _runStreamingCommand(
  options: Readonly<RunCommandOptions>,
): Promise<CommandResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let hasSettled = false;
    const outputForwarders = _createOutputForwarders(
      options.transformStreamLine,
    );
    const childProcess = spawn(options.command, [...options.args], {
      cwd: options.cwd,
      env: _makeChildEnv(options),
      stdio: ["ignore", "pipe", "pipe"],
    });
    childProcess.stdout.setEncoding("utf8");
    childProcess.stderr.setEncoding("utf8");
    childProcess.stdout.on("data", (chunk: string) => {
      stdout = `${stdout}${chunk}`;
      outputForwarders.stdout.write(chunk);
    });
    childProcess.stderr.on("data", (chunk: string) => {
      stderr = `${stderr}${chunk}`;
      outputForwarders.stderr.write(chunk);
    });
    childProcess.once("error", (error) => {
      hasSettled = true;
      _flushOutputForwarders(outputForwarders);
      resolve({ ok: false, stdout: stdout.trim(), stderr: error.message });
    });
    childProcess.once("close", (exitCode) => {
      if (hasSettled) {
        return;
      }
      _flushOutputForwarders(outputForwarders);
      resolve({
        ok: exitCode === 0,
        stdout: stdout.trim(),
        stderr:
          stderr.trim() ||
          (exitCode === 0 ? "" : `Command exited with code ${exitCode}.`),
      });
    });
  });
}

/** Addresses a port must be free on before a local service may claim it. */
const PROBED_HOSTS = ["127.0.0.1", "0.0.0.0"] as const;

async function _runCommand(
  options: Readonly<RunCommandOptions>,
): Promise<CommandResult> {
  if (options.outputMode === "stream") {
    return await _runStreamingCommand(options);
  }
  try {
    const childEnv = _makeChildEnv(options);
    const result = await execFileAsync(options.command, [...options.args], {
      cwd: options.cwd,
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      ...(childEnv ? { env: childEnv } : {}),
    });
    return {
      ok: true,
      stdout: result.stdout.trim(),
      stderr: result.stderr.trim(),
    };
  } catch (error) {
    const commandError = error as {
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    return {
      ok: false,
      stdout: commandError.stdout?.trim() ?? "",
      stderr:
        commandError.stderr?.trim() ?? commandError.message ?? "Command failed",
    };
  }
}

function _isHostPortAvailable(
  options: Readonly<{ port: number; host: string }>,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE" || error.code === "EACCES") {
        resolve(false);
        return;
      }
      reject(error);
    });
    server.listen(options.port, options.host, () => {
      server.close(() => {
        resolve(true);
      });
    });
  });
}

async function _isPortAvailable(port: number): Promise<boolean> {
  // Probe one host at a time: overlapping the binds would have each probe
  // competing with the socket the other one is holding.
  const availability = await promiseMapSequential(PROBED_HOSTS, (host) => {
    return _isHostPortAvailable({ port, host });
  });
  return availability.every(Boolean);
}

/** Runs local processes and probes local TCP ports. */
export const RunLocalCommand = {
  /**
   * Reports whether a port is free on every local address.
   *
   * Both a loopback and a wildcard bind have to succeed, because neither alone
   * sees every holder on macOS. Docker publishes a container port on the IPv6
   * wildcard while `127.0.0.1` stays bindable, so a loopback-only probe calls
   * another local Supabase stack's port free and the switch that follows dies
   * inside `supabase start`. BSD sockets then allow a wildcard bind alongside
   * an existing loopback one, so a wildcard-only probe misses a plain local
   * server.
   */
  isPortAvailable: _isPortAvailable,

  /** Run exposed by `RunLocalCommand`. */
  run: _runCommand,

  /**
   * Runs a command whose output is the result, and throws naming the command
   * and its stderr when it fails. Use it for a lookup such as listing Git
   * branches or Docker volumes, where a failure leaves nothing to work with.
   */
  runOrThrow: async (
    options: Readonly<Omit<RunCommandOptions, "outputMode">>,
  ): Promise<string> => {
    const result = await _runCommand(options);
    if (!result.ok) {
      throw new Error(
        `${options.command} ${options.args.slice(0, 2).join(" ")} failed: ${result.stderr || "unknown error"}`,
      );
    }
    return result.stdout;
  },

  /** The non-blank lines of a command's output. */
  getLinesFromOutput: (output: string): string[] => {
    return output.split("\n").filter((line) => {
      return line.trim() !== "";
    });
  },
};
