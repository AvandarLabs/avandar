import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { build, type Plugin } from "esbuild";
import { registerNodeBuiltinShims } from "./registerNodeBuiltinShims";

function _createPlugin(): Plugin {
  return {
    name: "node-builtin-shims-test",
    setup: (builder) => {
      registerNodeBuiltinShims(builder);
    },
  };
}

test("shims node:process with a browser-safe empty env object", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "node-process-test-"),
  );
  try {
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      [
        'import process, { env } from "node:process";',
        "export const hasNodeEnv = Boolean(process.env.NODE_ENV);",
        "export const envKeys = Object.keys(env);",
      ].join("\n"),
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
      hasNodeEnv: boolean;
      envKeys: string[];
    };
    assert.equal(loaded.hasNodeEnv, false);
    assert.deepEqual(loaded.envKeys, []);
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});

test("shims unresolved Node built-ins to empty objects when required by browser-bundled dependencies", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "node-builtins-test-"),
  );
  try {
    await fs.writeFile(
      path.join(tempDirectory, "dep.cjs"),
      [
        'const fs = require("fs");',
        'const crypto = require("crypto");',
        'const stream = require("stream");',
        'const tty = require("tty");',
        'const timers = require("timers");',
        "module.exports = { fs, crypto, stream, tty, timers };",
      ].join("\n"),
    );
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      'import dep from "./dep.cjs"; export default dep;',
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
      default: Record<string, Record<string, unknown>>;
    };
    assert.deepEqual(loaded.default.tty, {});
    assert.deepEqual(loaded.default.fs, {});
    assert.deepEqual(loaded.default.crypto, {});
    assert.deepEqual(loaded.default.stream, {});
    assert.deepEqual(loaded.default.timers, {});
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});

test("preserves installed browser polyfills from node_modules for bare built-in names", async () => {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "node-polyfill-test-"),
  );
  try {
    await fs.mkdir(path.join(tempDirectory, "node_modules/events"), {
      recursive: true,
    });
    await fs.writeFile(
      path.join(tempDirectory, "node_modules/events/package.json"),
      JSON.stringify({ name: "events", main: "index.js" }),
    );
    await fs.writeFile(
      path.join(tempDirectory, "node_modules/events/index.js"),
      'module.exports = { marker: "polyfill-events" };',
    );
    await fs.writeFile(
      path.join(tempDirectory, "entry.ts"),
      'import events from "events"; export default events;',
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
      default: { marker?: string };
    };
    assert.equal(loaded.default.marker, "polyfill-events");
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
});
