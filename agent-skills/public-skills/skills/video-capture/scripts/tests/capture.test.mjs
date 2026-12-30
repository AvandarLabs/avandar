import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createCapture } from "../capture.mjs";
import { withTempDir } from "./helpers/with-temp-dir.mjs";

const CAPTURE_SCRIPT = fileURLToPath(
  new URL("../capture.mjs", import.meta.url),
);

function _runCapture({ scenePath, outDir, cwd, env = {} }) {
  return spawnSync(
    process.execPath,
    [CAPTURE_SCRIPT, scenePath, "--out", outDir],
    { cwd, encoding: "utf8", env: { ...process.env, ...env } },
  );
}

/** A `playwright` package whose pages do nothing and record "fake-webm". */
const FAKE_PLAYWRIGHT = `
const { writeFileSync } = require("node:fs");
const page = {
  on: () => {},
  off: () => {},
  addInitScript: async () => {},
  evaluate: async () => {},
  video: () => ({
    saveAs: async (path) => writeFileSync(path, "fake-webm"),
    delete: async () => {},
  }),
};
const context = {
  on: () => {},
  off: () => {},
  addInitScript: async () => {},
  newPage: async () => page,
  close: async () => {},
};
exports.chromium = {
  launch: async () => ({
    newContext: async () => context,
    close: async () => {},
  }),
};
`;

function _installFakePlaywright(root) {
  const playwrightDir = join(root, "node_modules", "playwright");
  mkdirSync(playwrightDir, { recursive: true });
  writeFileSync(join(playwrightDir, "index.js"), FAKE_PLAYWRIGHT);
}

describe("createCapture", () => {
  it("rejects duplicate and unsafe segment names before creating a segment", async () => {
    let numCreated = 0;
    const capture = createCapture({
      browser: {},
      mode: "bug",
      viewport: { width: 1601, height: 1000 },
      rawDir: "/tmp/raw",
      shotsDir: "/tmp/shots",
      segmentFactory: async ({ name }) => {
        numCreated += 1;
        return { name, end: async () => ({ name }) };
      },
    });

    assert.deepEqual(capture.viewport, { width: 1600, height: 1000 });
    await assert.rejects(
      () => capture.segment("../escape"),
      /Invalid segment name/,
    );

    const first = await capture.segment("repro");
    await first.end();

    await assert.rejects(
      () => capture.segment("repro"),
      /Segment name "repro" was already used/,
    );
    assert.equal(numCreated, 1);
  });

  it("rejects names that differ only by case, which can share one file", async () => {
    const createdNames = [];
    const createTestCapture = () => {
      return createCapture({
        browser: {},
        mode: "bug",
        viewport: { width: 1600, height: 1000 },
        rawDir: "/tmp/raw",
        shotsDir: "/tmp/shots",
        segmentFactory: async ({ name }) => {
          createdNames.push(name);
          return { name, end: async () => ({ name }) };
        },
      });
    };

    const capture = createTestCapture();
    await capture.segment("Repro");
    await assert.rejects(
      () => capture.segment("repro"),
      /Segment name "repro" was already used.*ignoring case/,
    );
    assert.deepEqual(createdNames, ["Repro"]);

    const concurrentCapture = createTestCapture();
    const results = await Promise.allSettled([
      concurrentCapture.segment("Demo"),
      concurrentCapture.segment("demo"),
    ]);
    assert.deepEqual(
      results.map(({ status }) => status),
      ["fulfilled", "rejected"],
    );
    assert.deepEqual(createdNames, ["Repro", "Demo"]);
  });

  it("makes repeated segment.end() calls idempotent", async () => {
    let numEndCalls = 0;
    const capture = createCapture({
      browser: {},
      mode: "bug",
      viewport: { width: 1600, height: 1000 },
      rawDir: "/tmp/raw",
      shotsDir: "/tmp/shots",
      segmentFactory: async ({ name }) => {
        return {
          name,
          end: async () => {
            numEndCalls += 1;
            return { name, trimStart: 0, trimEnd: 2 };
          },
        };
      },
    });

    const shot = await capture.segment("repro");
    const [first, second] = await Promise.all([shot.end(), shot.end()]);
    const third = await shot.end();

    assert.equal(numEndCalls, 1);
    assert.equal(capture.segments.length, 1);
    assert.deepEqual(first, second);
    assert.deepEqual(second, third);
  });
});

describe("the capture.mjs mode", () => {
  it("can be pr, and is saved with the recording", () => {
    withTempDir((root) => {
      _installFakePlaywright(root);
      const outDir = join(root, "out");
      const scenePath = join(root, "scene.mjs");
      writeFileSync(
        scenePath,
        'export const video = { name: "demo", mode: "pr" };\nexport default async function record(capture) { await capture.segment(capture.mode); }\n',
      );
      const missingTool = join(root, "missing-tool");

      const { stderr } = _runCapture({
        scenePath,
        outDir,
        cwd: root,
        env: { FFMPEG: missingTool, FFPROBE: missingTool },
      });

      const [stageName] = existsSync(outDir) ? readdirSync(outDir) : [];
      assert.ok(stageName, stderr);
      const manifest = JSON.parse(
        readFileSync(
          join(outDir, stageName, "raw", "demo", "segments.json"),
          "utf8",
        ),
      );
      assert.equal(manifest.mode, "pr");
      assert.equal(manifest.segments[0].name, "pr");
    });
  });

  it("is one of the three that the usage text and the error list", () => {
    withTempDir((root) => {
      const scenePath = join(root, "scene.mjs");
      writeFileSync(
        scenePath,
        'export const video = { name: "demo", mode: "loud" };\nexport default async function record() {}\n',
      );
      const { stdout } = spawnSync(process.execPath, [CAPTURE_SCRIPT, "-h"], {
        encoding: "utf8",
      });
      const { status, stderr } = _runCapture({
        scenePath,
        outDir: join(root, "out"),
        cwd: root,
      });
      assert.match(stdout, /--mode showcase\|bug\|pr\]/);
      assert.equal(status, 1);
      assert.match(stderr, /Unknown mode "loud".*showcase, bug, pr/);
    });
  });
});

describe("capture.mjs failures", () => {
  it("says the earlier video was left untouched when an output folder is a symlink", () => {
    withTempDir((root) => {
      const outDir = join(root, "out");
      const outside = join(root, "outside");
      mkdirSync(outDir);
      mkdirSync(outside);
      const priorMp4 = join(outDir, "demo.mp4");
      writeFileSync(priorMp4, "prior-mp4");
      symlinkSync(outside, join(outDir, "raw"));
      const scenePath = join(root, "scene.mjs");
      writeFileSync(
        scenePath,
        'export const video = { name: "demo" };\nexport default async function record() {}\n',
      );

      const { status, stderr } = _runCapture({ scenePath, outDir, cwd: root });

      assert.equal(status, 1);
      assert.match(stderr, /Refusing to follow symlink/);
      assert.match(stderr, /is from an earlier run and was left untouched/);
      assert.equal(readFileSync(priorMp4, "utf8"), "prior-mp4");
    });
  });

  it("keeps a finished recording when only the build fails, and says how to finish it", () => {
    withTempDir((root) => {
      _installFakePlaywright(root);
      const outDir = join(root, "out");
      const priorRawDir = join(outDir, "raw", "demo");
      mkdirSync(priorRawDir, { recursive: true });
      writeFileSync(join(priorRawDir, "one.webm"), "prior-webm");
      writeFileSync(join(outDir, "demo.mp4"), "prior-mp4");
      const scenePath = join(root, "scene.mjs");
      writeFileSync(
        scenePath,
        'export const video = { name: "demo" };\nexport default async function record(capture) { await capture.segment("one"); }\n',
      );
      const missingTool = join(root, "missing-tool");

      const { status, stderr } = _runCapture({
        scenePath,
        outDir,
        cwd: root,
        env: { FFMPEG: missingTool, FFPROBE: missingTool },
      });

      assert.equal(status, 1);
      const [stageName, ...otherStages] = readdirSync(outDir).filter((name) => {
        return name.startsWith(".vc-");
      });
      assert.match(stageName, /^\.vc-capture-/);
      assert.deepEqual(otherStages, []);
      const stageDir = join(outDir, stageName);
      const keptRawDir = join(stageDir, "raw", "demo");
      assert.equal(
        readFileSync(join(keptRawDir, "one.webm"), "utf8"),
        "fake-webm",
      );
      const manifest = JSON.parse(
        readFileSync(join(keptRawDir, "segments.json"), "utf8"),
      );
      assert.equal(manifest.segments[0].file, "one.webm");
      assert.ok(stderr.includes(`build.mjs' '${stageDir}' 'demo'`), stderr);
      assert.equal(
        readFileSync(join(priorRawDir, "one.webm"), "utf8"),
        "prior-webm",
      );
      assert.equal(readFileSync(join(outDir, "demo.mp4"), "utf8"), "prior-mp4");
    });
  });

  it("removes the capture stage and keeps the untouched note when a scene throws a value that cannot carry properties", () => {
    withTempDir((root) => {
      _installFakePlaywright(root);
      const outDir = join(root, "out");
      mkdirSync(outDir, { recursive: true });
      const priorMp4 = join(outDir, "demo.mp4");
      writeFileSync(priorMp4, "prior-mp4");
      const scenePath = join(root, "scene.mjs");

      [
        { expression: "null", shown: /null/ },
        { expression: '"scene gave up"', shown: /scene gave up/ },
        {
          expression: 'Object.freeze(new Error("frozen failure"))',
          shown: /frozen failure/,
        },
      ].forEach(({ expression, shown }) => {
        writeFileSync(
          scenePath,
          `export const video = { name: "demo" };\nexport default async function record() { throw ${expression}; }\n`,
        );
        const { status, stderr } = _runCapture({
          scenePath,
          outDir,
          cwd: root,
        });
        assert.equal(status, 1);
        assert.doesNotMatch(stderr, /TypeError/);
        assert.match(stderr, shown);
        assert.match(stderr, /is from an earlier run and was left untouched/);
        assert.deepEqual(readdirSync(outDir), ["demo.mp4"]);
        assert.equal(readFileSync(priorMp4, "utf8"), "prior-mp4");
      });
    });
  });
});
