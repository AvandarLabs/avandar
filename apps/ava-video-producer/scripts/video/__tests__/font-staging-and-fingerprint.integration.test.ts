/**
 * Integration tests for registry-derived isolated font staging, storyboard
 * media collision guards, missing-asset failures, and byte-level fingerprint
 * invalidation across plans and stock requests.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { VideoFontSet } from "../../../src/videoTheme/videoFontRegistry/VideoFontSet/VideoFontSet";
import { PipelineTestFixtures } from "../../../tests/PipelineTestFixtures";
import { fingerprintPlan } from "../../lib/planHelpers/fingerprintPlan";
import { requireMatchingPreview } from "../../lib/planHelpers/requireMatchingPreview";
import { StockFingerprintModule } from "../../stock/StockFingerprintModule/StockFingerprintModule";
import { stageAssets } from "../stageAssets";
import type { Storyboard } from "../../../src/storyboard/schema/schema";
import type { VideoThemeDocument } from "../../../src/videoTheme/videoTheme.types";
import type { VideoThemeSnapshot } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

const APP_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

const STAGE_BOLD = {
  family: "$atomic.fontFamily.primary",
  weight: "$atomic.fontWeight.bold",
};
const STAGE_MEDIUM = {
  family: "$atomic.fontFamily.primary",
  weight: "$atomic.fontWeight.medium",
};

function _makeCuratedThemeSnapshot(): VideoThemeSnapshot {
  const document: VideoThemeDocument = {
    schemaVersion: 1,
    id: "curated-stage-test",
    label: "Curated Stage Test",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "jetbrainsMono" },
          fontWeight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
        },
        semantic: {
          text: {
            stage: {
              title: STAGE_BOLD,
              kicker: STAGE_MEDIUM,
              caption: STAGE_MEDIUM,
              heading: STAGE_BOLD,
              subtitle: STAGE_MEDIUM,
            },
          },
        },
      },
    },
  };
  return { themeId: document.id, documents: [document], patches: [] };
}

async function _withTempDirectory(
  action: (directory: string) => Promise<void>,
): Promise<void> {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "font-stage-"));
  try {
    await action(directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

type PlanWorkspaceOptions = {
  root: string;
  planOverrides?: Readonly<Partial<Storyboard>>;
};

async function _makePlanWorkspace(
  options: Readonly<PlanWorkspaceOptions>,
): Promise<{ plan: Storyboard; planPath: string }> {
  const { root, planOverrides = {} } = options;
  const plan = { ...PipelineTestFixtures.fixture(), ...planOverrides };
  const planPath = path.join(root, "plan.json");
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.mkdir(path.join(root, "public"), { recursive: true });
  await fs.writeFile(planPath, JSON.stringify(plan));
  await fs.writeFile(path.join(root, "public/voice.wav"), "voice");
  await fs.writeFile(path.join(root, "public/effect.wav"), "effect");
  await fs.writeFile(path.join(root, "src/renderer.tsx"), "export {};");
  return { plan, planPath };
}

async function _flipFirstByte(file: string): Promise<void> {
  const bytes = await fs.readFile(file);
  bytes[0] = bytes[0] ^ 0xff;
  await fs.writeFile(file, bytes);
}

test("stageAssets stages every font file of the font set for a Classic plan", async () => {
  await _withTempDirectory(async (directory) => {
    const workspace = path.join(directory, "workspace");
    const stageDirectory = path.join(directory, "stage");
    await fs.mkdir(stageDirectory, { recursive: true });
    const { plan } = await _makePlanWorkspace({ root: workspace });
    const publicDir = await stageAssets({
      plan,
      directory: stageDirectory,
      workspace,
      fontRoot: APP_ROOT,
    });
    const staged = (await fs.readdir(publicDir, { recursive: true }))
      .filter((entry) => {
        return entry.endsWith(".woff2");
      })
      .sort();
    const expected = VideoFontSet.assets
      .map((asset) => {
        return path.normalize(asset.publicPath);
      })
      .sort();
    assert.deepEqual(staged, expected);
    assert.equal(staged.length, 15);
  });
});

test("stageAssets refuses a font file whose bytes differ from the font set digest", async () => {
  await _withTempDirectory(async (directory) => {
    const workspace = path.join(directory, "workspace");
    const fontRoot = path.join(directory, "font-root");
    const stageDirectory = path.join(directory, "stage");
    await fs.mkdir(stageDirectory, { recursive: true });
    await PipelineTestFixtures.copyFontSet(fontRoot);
    await _flipFirstByte(path.join(fontRoot, "public/fonts/inter/500.woff2"));
    const { plan } = await _makePlanWorkspace({ root: workspace });
    await assert.rejects(
      stageAssets({ plan, directory: stageDirectory, workspace, fontRoot }),
      /SHA-256 digest mismatch for required font asset inter\/500/,
    );
  });
});

test("stageAssets rejects storyboard media colliding with reserved font paths", async () => {
  await _withTempDirectory(async (directory) => {
    const workspace = path.join(directory, "workspace");
    const stageDirectory = path.join(directory, "stage");
    await fs.mkdir(stageDirectory, { recursive: true });
    const base = PipelineTestFixtures.fixture();
    const collidingPlan: Storyboard = {
      ...base,
      soundEffects: [
        {
          id: "collision",
          src: "fonts/figtreeStudio/700.woff2",
          atFrame: 0,
          volume: 1,
        },
      ],
    };
    await _makePlanWorkspace({ root: workspace, planOverrides: collidingPlan });
    await fs.mkdir(path.join(workspace, "public/fonts/figtreeStudio"), {
      recursive: true,
    });
    await fs.writeFile(
      path.join(workspace, "public/fonts/figtreeStudio/700.woff2"),
      "fake media",
    );
    await assert.rejects(
      stageAssets({
        plan: collidingPlan,
        directory: stageDirectory,
        workspace,
        fontRoot: APP_ROOT,
      }),
      /collides with reserved font/i,
    );
  });
});

test("stageAssets fails with a named error when a required font file is missing", async () => {
  await _withTempDirectory(async (directory) => {
    const workspace = path.join(directory, "workspace");
    const emptyFontRoot = path.join(directory, "empty-fonts");
    const stageDirectory = path.join(directory, "stage");
    await fs.mkdir(path.join(emptyFontRoot, "public"), { recursive: true });
    await fs.mkdir(stageDirectory, { recursive: true });
    const { plan } = await _makePlanWorkspace({ root: workspace });
    await assert.rejects(
      stageAssets({
        plan,
        directory: stageDirectory,
        workspace,
        fontRoot: emptyFontRoot,
      }),
      /Missing required font asset (controlSymbols|figtreeStudio|figtree)/i,
    );
  });
});

async function _copyCuratedFontsInto(root: string): Promise<string> {
  const relativePaths = [
    "fonts/figtree-latin.woff2",
    "fonts/figtreeStudio/500.woff2",
    "fonts/symbols/400.woff2",
    "fonts/controlSymbols/400.woff2",
  ];
  await Promise.all(
    relativePaths.map(async (relativePath) => {
      const target = path.join(root, "public", relativePath);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.copyFile(path.join(APP_ROOT, "public", relativePath), target);
    }),
  );
  return path.join(root, "public/fonts/figtreeStudio/500.woff2");
}

test("fingerprintPlan invalidates cached preview when a selected WOFF2 changes bytes", async () => {
  await _withTempDirectory(async (directory) => {
    const { plan, planPath } = await _makePlanWorkspace({ root: directory });
    const fontFile = await _copyCuratedFontsInto(directory);
    const theme = _makeCuratedThemeSnapshot();
    const initial = await fingerprintPlan({
      root: directory,
      filename: planPath,
      plan,
      theme,
    });
    const manifest = path.join(directory, "preview.json");
    await fs.writeFile(
      manifest,
      JSON.stringify({ complete: true, fingerprint: initial }),
    );
    await fs.writeFile(fontFile, "mutated woff2 bytes with same filename");
    const mutated = await fingerprintPlan({
      root: directory,
      filename: planPath,
      plan,
      theme,
    });
    assert.notDeepEqual(mutated.assets, initial.assets);
    await assert.rejects(
      requireMatchingPreview({ filename: manifest, fingerprint: mutated }),
      /changed/i,
    );
  });
});

test("fingerprintPlan covers built-in theme documents beyond the original three files", async () => {
  await _withTempDirectory(async (directory) => {
    const { plan, planPath } = await _makePlanWorkspace({ root: directory });
    const themeFile = path.join(directory, "themes/figtree-studio.theme.json");
    await fs.mkdir(path.dirname(themeFile), { recursive: true });
    await fs.writeFile(themeFile, '{"id":"figtree-studio","version":1}');
    const initial = await fingerprintPlan({
      root: directory,
      filename: planPath,
      plan,
    });
    await fs.writeFile(themeFile, '{"id":"figtree-studio","version":2}');
    const mutated = await fingerprintPlan({
      root: directory,
      filename: planPath,
      plan,
    });
    assert.notEqual(mutated.rendererSha256, initial.rendererSha256);
  });
});

test("StockFingerprintModule invalidates delivery when a nested curated WOFF2 changes bytes", async () => {
  await _withTempDirectory(async (directory) => {
    const fontFile = path.join(
      directory,
      "public/fonts/figtreeStudio/400.woff2",
    );
    await fs.mkdir(path.dirname(fontFile), { recursive: true });
    await fs.writeFile(fontFile, "original curated woff2");
    const initial = await StockFingerprintModule.fromRequest({
      root: directory,
      request: { preset: "decision-fork", schemaVersion: 1, input: {} },
    });
    await fs.writeFile(fontFile, "modified curated woff2");
    const mutated = await StockFingerprintModule.fromRequest({
      root: directory,
      request: { preset: "decision-fork", schemaVersion: 1, input: {} },
    });
    assert.notEqual(mutated.sourceHash, initial.sourceHash);
    assert.notEqual(mutated.configurationHash, initial.configurationHash);
  });
});
