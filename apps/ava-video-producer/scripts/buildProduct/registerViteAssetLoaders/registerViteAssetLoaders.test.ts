import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { build, type Plugin } from "esbuild";
import { registerViteAssetLoaders } from "./registerViteAssetLoaders";

function _createPlugin(): Plugin {
  return {
    name: "vite-asset-loaders-test",
    setup: (builder) => {
      registerViteAssetLoaders(builder);
    },
  };
}

test("resolves ?worker imports to a constructor stub that throws when instantiated", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "vite-worker-test-"),
  );
  try {
    await fs.writeFile(
      path.join(tempDirectory, "sample.worker.ts"),
      "self.postMessage('ready');",
    );
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      'import SampleWorker from "./sample.worker?worker"; export default SampleWorker;',
    );
    const result = await build({
      entryPoints: [path.join(tempDirectory, "entry.ts")],
      bundle: true,
      format: "esm",
      platform: "browser",
      write: false,
      plugins: [_createPlugin()],
    });
    const code = result.outputFiles[0]?.text ?? "";
    const moduleUrl = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
    const loaded = (await import(moduleUrl)) as {
      default: new () => unknown;
    };
    assert.equal(typeof loaded.default, "function");
    assert.throws(() => {
      return new loaded.default();
    }, /Web workers are not supported/);
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});

test("resolves ?url imports to a deterministic asset URL without inlining binary contents", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "vite-url-test-"),
  );
  try {
    await fs.writeFile(
      path.join(tempDirectory, "engine.wasm"),
      Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]),
    );
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      'import engineUrl from "./engine.wasm?url"; export default engineUrl;',
    );
    const result = await build({
      absWorkingDir: tempDirectory,
      entryPoints: [path.join(tempDirectory, "entry.ts")],
      bundle: true,
      format: "esm",
      platform: "browser",
      write: false,
      plugins: [_createPlugin()],
    });
    const code = result.outputFiles[0]?.text ?? "";
    assert.equal(code.includes(tempDirectory), false);
    assert.equal(code.includes("data:"), false);
    const moduleUrl = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
    const loaded = (await import(moduleUrl)) as { default: string };
    assert.equal(loaded.default, "/engine.wasm");
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});

test("fails the build when a ?url target file does not exist", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "vite-missing-url-test-"),
  );
  try {
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      'import Missing from "./does-not-exist.wasm?url"; export default Missing;',
    );
    await assert.rejects(
      build({
        entryPoints: [path.join(tempDirectory, "entry.ts")],
        bundle: true,
        format: "esm",
        platform: "browser",
        write: false,
        logLevel: "silent",
        plugins: [_createPlugin()],
      }),
    );
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});

test("fails the build when a ?worker target file does not exist", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "vite-missing-worker-test-"),
  );
  try {
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      'import MissingWorker from "./does-not-exist.worker?worker"; export default MissingWorker;',
    );
    await assert.rejects(
      build({
        entryPoints: [path.join(tempDirectory, "entry.ts")],
        bundle: true,
        format: "esm",
        platform: "browser",
        write: false,
        logLevel: "silent",
        plugins: [_createPlugin()],
      }),
    );
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});
