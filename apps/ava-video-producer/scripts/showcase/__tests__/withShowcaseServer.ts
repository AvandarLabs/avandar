import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LicenseFixtures } from "../../../tests/LicenseFixtures";
import { SPAWN_TIME_LIMITS } from "../../../tests/spawnTimeLimits.constants";
import {
  type OpenShowcaseBuildCache,
  ShowcaseBuildCache,
} from "./ShowcaseBuildCache/ShowcaseBuildCache";
import { spawnShowcaseServer } from "./spawnShowcaseServer";
import type { ChildProcess } from "node:child_process";

const APP_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** A running showcase server and a reader for all it has written so far. */
export type RunningShowcaseServer = { port: number; getOutput: () => string };

async function _findFreePort(): Promise<number> {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((resolve) => {
    return probe.close(() => {
      return resolve();
    });
  });
  return address.port;
}

/**
 * Starts `pnpm showcase`'s server and resolves once it listens. A restored
 * build brings the output of the server that made it.
 */
async function _startShowcase({
  port,
  keyFile,
  restoredOutput,
}: Readonly<{
  port: number;
  keyFile: string;
  restoredOutput: string | undefined;
}>): Promise<{ child: ChildProcess; getOutput: () => string }> {
  const child = spawnShowcaseServer({
    port,
    keyFile,
    reusesBuild: restoredOutput !== undefined,
  });
  let output = "";
  // The server builds the product and every page before it listens.
  const timeout = setTimeout(() => {
    return child.kill("SIGKILL");
  }, SPAWN_TIME_LIMITS.showcaseBuildMs);
  await new Promise<void>((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      output += chunk;
      if (output.includes("Live showcase:")) {
        resolve();
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("close", (code) => {
      reject(new Error(`Showcase exited with ${code}:\n${output}`));
    });
  }).finally(() => {
    clearTimeout(timeout);
  });
  return {
    child,
    getOutput: () => {
      return `${restoredOutput ?? ""}${output}`;
    },
  };
}

async function _stopShowcase(child: ChildProcess | undefined): Promise<void> {
  if (child && child.exitCode === null) {
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    await exited;
  }
}

type CacheOptions = {
  cacheDirectory: string | undefined;
  /** Receives whether the site came from the cache. */
  report: (message: string) => void;
};

async function _openCache({
  cacheDirectory,
  report,
}: Readonly<CacheOptions>): Promise<OpenShowcaseBuildCache> {
  const cache = await ShowcaseBuildCache.open({
    appRoot: APP_ROOT,
    directory: cacheDirectory,
  });
  if (cacheDirectory) {
    report(
      cache.restoredOutput === undefined
        ? "No cached showcase build for these inputs"
        : "Reusing the cached showcase build",
    );
  }
  return cache;
}

/**
 * Runs `check` against `pnpm showcase`'s server, started with an inert
 * license key on a free port, and then stops the server. The server reuses
 * the site saved in `cacheDirectory` when no input of that site changed, and
 * otherwise builds one, which is saved there once `check` passes.
 */
export async function withShowcaseServer({
  cacheDirectory,
  report,
  check,
}: Readonly<
  CacheOptions & {
    check: (server: Readonly<RunningShowcaseServer>) => Promise<void>;
  }
>): Promise<void> {
  const directory = await mkdtemp(path.join(tmpdir(), "showcase-routes-"));
  let child: ChildProcess | undefined;
  try {
    const keyFile = path.join(directory, ".env.local");
    await writeFile(keyFile, LicenseFixtures.makeFixtureFromDirectory());
    const port = await _findFreePort();
    const cache = await _openCache({ cacheDirectory, report });
    const { restoredOutput } = cache;
    const showcase = await _startShowcase({ port, keyFile, restoredOutput });
    child = showcase.child;
    // Taken before any request: refused requests log stack traces, which
    // would read as build problems to the run that restores this output.
    const buildOutput = showcase.getOutput();
    assert.equal(
      buildOutput.includes("Serving the cached showcase build"),
      restoredOutput !== undefined,
      "The server must build exactly when no cached build was restored",
    );
    await check({ port, getOutput: showcase.getOutput });
    await _stopShowcase(child);
    child = undefined;
    if (restoredOutput === undefined) {
      await cache.save(buildOutput);
    }
  } finally {
    await _stopShowcase(child);
    await rm(directory, { recursive: true, force: true });
  }
}
