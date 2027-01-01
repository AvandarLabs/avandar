import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import net from "node:net";
import path from "node:path";
import { expect } from "@playwright/test";
import {
  getSupabaseServiceRoleKeyFromEnv,
  getSupabaseUrlFromEnv,
} from "../supabaseEnv";
import { MEDIUM_WAIT, SHORT_WAIT } from "../timeouts";
import type { GeoapifyStub } from "./startGeoapifyStub";
import type { ChildProcess } from "node:child_process";
import type { AddressInfo } from "node:net";

/** The port a job server started by hand listens on by default. */
export const DEFAULT_JOB_SERVER_PORT = 8790;

/** A job server this run started and owns. */
export type E2EJobServer = Readonly<{
  origin: string;

  /** The bearer token its `/wake` route requires. */
  secret: string;

  /** Stops the process and waits for it to exit. Safe to call again. */
  stop: () => Promise<void>;
}>;

async function _getFreePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => {
    probe.listen(0, "127.0.0.1", resolve);
  });
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => {
    probe.close(resolve);
  });
  return port;
}

/**
 * Only what the server needs. The rest of the shell's environment is left
 * out, so no real provider key, provider URL or proxy reaches it.
 */
function _buildEnv(
  options: Readonly<{ port: number; secret: string; stub: GeoapifyStub }>,
): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    PORT: String(options.port),
    SUPABASE_URL: getSupabaseUrlFromEnv(),
    SB_SECRET_KEY: getSupabaseServiceRoleKeyFromEnv(),
    AVA_JOB_SERVER_SECRET: options.secret,
    GEOAPIFY_API_KEY: options.stub.apiKey,
    GEOAPIFY_BASE_URL: options.stub.baseUrl,
  };
}

async function _stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited = new Promise((resolve) => {
    child.once("exit", resolve);
  });
  child.kill("SIGTERM");
  const forceKill = setTimeout(() => {
    child.kill("SIGKILL");
  }, SHORT_WAIT);
  await exited;
  clearTimeout(forceKill);
}

/**
 * Starts the real job server against the local stack and the Geoapify
 * stand-in, and waits until it answers. It can claim any queued job, so call
 * it only once the run is known to own the queue.
 *
 * @param options.stub The stand-in it sends its lookups to.
 * @param options.onSpawned Receives `stop` as soon as there is a process, so
 * the caller can still stop one that never answers.
 */
export async function startJobServerForE2E(
  options: Readonly<{
    stub: GeoapifyStub;
    onSpawned: (stop: E2EJobServer["stop"]) => void;
  }>,
): Promise<E2EJobServer> {
  const port = await _getFreePort();
  const secret = randomUUID();
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "src/startJobServer.ts"],
    {
      cwd: path.join(process.cwd(), "apps/job-server"),
      env: _buildEnv({ port, secret, stub: options.stub }),
      stdio: "ignore",
    },
  );
  const stop = () => {
    return _stop(child);
  };
  options.onSpawned(stop);
  const origin = `http://127.0.0.1:${port}`;
  await expect
    .poll(
      async () => {
        return await fetch(`${origin}/healthz`).then(
          (response) => {
            return response.status;
          },
          () => {
            return 0;
          },
        );
      },
      { timeout: MEDIUM_WAIT },
    )
    .toBe(200);
  return { origin, secret, stop };
}
