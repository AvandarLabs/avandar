/**
 * Child-process and lock-barrier helpers for concurrent buildKit tests.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildKit } from "../build.mjs";
import {
  EXPECTED_GEOS_CAPI,
  FAKE_TOOLCHAIN,
  fakeInspectArchs,
  fakeInspectGeosCapi,
  fakeInspectSymbols,
  makeFakeBuildRunner,
  MODULE_DIR,
  VALID_TEST_SYMBOLS,
} from "./fixtures.mjs";

/**
 * Returns the PID of a process that has already exited. Use it to simulate the
 * owner of an abandoned cache lock, for example when testing stale lock
 * recovery.
 */
export function getDeadPid() {
  const child = spawnSync(process.execPath, ["-e", ""], {
    stdio: "ignore",
  });
  assert.equal(child.status, 0);
  assert.equal(typeof child.pid, "number");
  assert.throws(
    () => {
      process.kill(child.pid, 0);
    },
    { code: "ESRCH" },
  );
  return child.pid;
}

/**
 * Waits until every path in `filePaths` exists, and throws once the absolute
 * `deadlineMs` timestamp has passed. Use it to synchronize with child build
 * processes, for example before releasing them to race for the same cache lock.
 */
export async function waitForFiles(filePaths, deadlineMs) {
  if (filePaths.every((filePath) => fs.existsSync(filePath))) {
    return;
  }
  if (Date.now() > deadlineMs) {
    throw new Error(
      `Timed out waiting for readiness files: ${filePaths.join(", ")}`,
    );
  }
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
  return waitForFiles(filePaths, deadlineMs);
}

/**
 * Runs an ES module `script` in a separate Node process and resolves with its
 * exit status, output, and timing. Kills the process and reports `timedOut`
 * after `timeoutMs`. Use it to exercise behavior across processes, such as
 * concurrent `buildKit` calls.
 */
export function runChildNodeScript(script, options = {}) {
  const { timeoutMs = 4000 } = options;
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", script],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    const stdoutChunks = [];
    const stderrChunks = [];
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdoutChunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (exitCode, signal) => {
      clearTimeout(timer);
      resolve({
        exitCode,
        signal,
        timedOut,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        elapsedMs: Date.now() - startedAt,
      });
    });
  });
}

/**
 * Returns the source of a Node script that calls `buildKit` with a fake build
 * runner, which logs each build to `buildLogPath` and copies its output from
 * `templateDir`. The script can wait at a start barrier and prints the
 * resulting kit digests as JSON. Use it to drive builds from separate
 * processes, for example to check that only one of them builds a shared kit.
 */
export function makeChildBuildScript(options) {
  const {
    cacheDir,
    inputsFile,
    templateDir,
    buildLogPath,
    delayMs = 0,
    concurrency = 1,
    readyFile,
    goFile,
  } = options;

  return `
    import fs from "node:fs";
    import path from "node:path";
    import { buildKit } from ${JSON.stringify(path.join(MODULE_DIR, "build.mjs"))};

    const templateDir = ${JSON.stringify(templateDir)};
    const templateKit = JSON.parse(
      fs.readFileSync(path.join(templateDir, "kit.json"), "utf8"),
    );
    const symbols = ${JSON.stringify(VALID_TEST_SYMBOLS)};
    const buildLogPath = ${JSON.stringify(buildLogPath)};
    const delayMs = ${JSON.stringify(delayMs)};
    const readyFile = ${readyFile ? JSON.stringify(readyFile) : "undefined"};
    const goFile = ${goFile ? JSON.stringify(goFile) : "undefined"};

    async function _waitForGo(filePath) {
      if (fs.existsSync(filePath)) {
        return;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 5);
      });
      return _waitForGo(filePath);
    }

    if (readyFile && goFile) {
      fs.writeFileSync(readyFile, String(process.pid), "utf8");
      await _waitForGo(goFile);
    }

    let startedAt = Date.now();

    const buildOpts = {
      target: "aarch64-apple-darwin",
      cacheDir: ${JSON.stringify(cacheDir)},
      inputsPath: ${JSON.stringify(inputsFile)},
      offline: true,
      toolchainOverride: ${JSON.stringify(FAKE_TOOLCHAIN)},
      inspectArchs: () => ["arm64"],
      inspectSymbols: (archivePath) => symbols[path.basename(archivePath)] ?? [],
      inspectGeosCapi: () => ${JSON.stringify(EXPECTED_GEOS_CAPI)},
      buildRunner: async ({ stagingDir, workDir }) => {
        fs.appendFileSync(
          buildLogPath,
          \`\${process.pid}:\${Date.now() - startedAt}\\n\`,
          "utf8",
        );
        fs.mkdirSync(workDir, { recursive: true });
        fs.writeFileSync(path.join(workDir, "scratch.txt"), "active");
        if (delayMs > 0) {
          await new Promise((resolve) => {
            setTimeout(resolve, delayMs);
          });
        }
        ["include", "lib", "share", "licenses"].forEach((sub) => {
          fs.cpSync(path.join(templateDir, sub), path.join(stagingDir, sub), {
            recursive: true,
          });
        });
        return {
          extensions: templateKit.extensions,
          licenses: templateKit.licenses.map((entry) => ({
            ...entry,
            path: path.join(stagingDir, path.relative(templateDir, entry.path)),
          })),
        };
      },
    };

    startedAt = Date.now();
    const kits = await Promise.all(
      Array.from({ length: ${JSON.stringify(concurrency)} }, () =>
        buildKit(buildOpts),
      ),
    );
    const elapsedMs = Date.now() - startedAt;
    process.stdout.write(
      JSON.stringify({
        elapsedMs,
        kits: kits.map((kit) => ({
          inputDigest: kit.inputDigest,
          artifactDigest: kit.artifactDigest,
        })),
      }),
    );
  `;
}

/**
 * Returns the input digest and the cache and work paths that `buildKit` will
 * use for `inputsOverride`, with no kit left at that cache location. Use it to
 * inspect or seed those paths before a cold build, for example to plant a stale
 * lock.
 */
export async function prepareCacheMissKey(options) {
  const { cacheDir, inputsOverride } = options;
  const seedKit = await buildKit({
    target: "aarch64-apple-darwin",
    cacheDir,
    offline: true,
    inputsOverride,
    toolchainOverride: FAKE_TOOLCHAIN,
    inspectArchs: fakeInspectArchs,
    inspectSymbols: fakeInspectSymbols,
    inspectGeosCapi: fakeInspectGeosCapi,
    buildRunner: makeFakeBuildRunner(),
  });
  const versionDir = path.join(cacheDir, "aarch64-apple-darwin", "1.5.5");
  const finalKitDir = path.join(versionDir, seedKit.inputDigest);
  const workParent = path.join(
    cacheDir,
    "work",
    "aarch64-apple-darwin",
    "1.5.5",
  );
  fs.rmSync(finalKitDir, { recursive: true, force: true });
  return {
    inputDigest: seedKit.inputDigest,
    versionDir,
    finalKitDir,
    workParent,
  };
}
