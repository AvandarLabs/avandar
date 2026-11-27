/**
 * Unit tests for verified local font loading, per-document deduplication,
 * digest verification, retry eviction, and superseded-request gating.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { FACE, MONO, TYPE } from "../../fonts";
import { createFontLoadSequence } from "./createFontLoadSequence";
import { ensureFontAssets } from "./ensureFontAssets";
import { areFontAssetsLoadedInDocument } from "./fontCacheHelpers";
import { waitForProductFontReadiness } from "./waitForProductFontReadiness";
import type { FontAssetDependency } from "../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  FontFaceFactory,
  FontFaceLike,
  FontFetchLike,
} from "./fontReadiness.types";

type RecordedFace = { family: string; weight: string; style: string };
type FakeHost = {
  documentHost: DocumentFontHost<FontFaceLike>;
  addedFaces: RecordedFace[];
  constructedFaces: RecordedFace[];
  createFontFace: FontFaceFactory<FontFaceLike>;
};
const BYTES = new Uint8Array([119, 79, 70, 50, 1, 2, 3, 4]);
const SHA256 = createHash("sha256").update(BYTES).digest("hex");

function _makeAsset(
  overrides: Readonly<Partial<FontAssetDependency>> = {},
): FontAssetDependency {
  return {
    fontId: "figtreeStudio",
    instanceId: "400",
    source: "curated",
    assetPath: "public/fonts/figtreeStudio/400.woff2",
    publicPath: "fonts/figtreeStudio/400.woff2",
    assetSha256: SHA256,
    metricsSha256: "0".repeat(64),
    weight: 400,
    style: "normal",
    cssFamily: "Avandar Grove",
    algorithmVersion: "glyph-advances-v1",
    ...overrides,
  };
}

function _makeFace(
  options: Readonly<{
    family: string;
    weight?: string;
    style?: string;
    onLoad: () => void;
  }>,
): FontFaceLike {
  const face: FontFaceLike = {
    ...options,
    load: async () => {
      options.onLoad();
      return face;
    },
  };
  return face;
}

function _makeHost(existing: readonly FontFaceLike[] = []): FakeHost {
  const addedFaces: RecordedFace[] = [];
  const constructedFaces: RecordedFace[] = [];
  const recorded = new WeakMap<FontFaceLike, RecordedFace>();
  const existingFaces = [...existing];
  return {
    addedFaces,
    constructedFaces,
    createFontFace: ({ family, descriptors }) => {
      const record = { family, ...descriptors };
      constructedFaces.push(record);
      const face = _makeFace({ ...record, onLoad: () => {} });
      recorded.set(face, record);
      return face;
    },
    documentHost: {
      fonts: {
        add: (face) => {
          const record = recorded.get(face);
          if (record) {
            addedFaces.push(record);
          }
        },
        [Symbol.iterator]: () => {
          return existingFaces[Symbol.iterator]();
        },
      },
    },
  };
}

function _makeFetch(
  options: Readonly<{
    bytes?: Uint8Array;
    status?: number;
    onCall?: () => void;
    gate?: Promise<void>;
  }> = {},
): FontFetchLike {
  const bytes = options.bytes ?? BYTES;
  const status = options.status ?? 200;
  return async () => {
    options.onCall?.();
    if (options.gate) {
      await options.gate;
    }
    return {
      ok: status >= 200 && status < 300,
      status,
      arrayBuffer: async () => {
        return bytes.slice().buffer;
      },
    };
  };
}

function _load(
  options: Readonly<{
    host: FakeHost;
    assets: readonly FontAssetDependency[];
    fetchImpl?: FontFetchLike;
  }>,
): Promise<void> {
  return ensureFontAssets({
    document: options.host.documentHost,
    assets: options.assets,
    urlForAsset: (asset) => {
      return `/${asset.publicPath}`;
    },
    fetchImpl: options.fetchImpl ?? _makeFetch(),
    createFontFace: options.host.createFontFace,
  });
}

function _isFontError(pattern: RegExp): (error: unknown) => boolean {
  return (error) => {
    return (
      error instanceof Error &&
      error.name === "FontReadinessError" &&
      pattern.test(error.message)
    );
  };
}

test("requesting one instance twice in one document loads one FontFace", async () => {
  const asset = _makeAsset();
  const host = _makeHost();
  let fetches = 0;
  const fetchImpl = _makeFetch({
    onCall: () => {
      fetches += 1;
    },
  });
  await Promise.all([
    _load({ host, assets: [asset], fetchImpl }),
    _load({ host, assets: [asset], fetchImpl }),
  ]);
  assert.equal(fetches, 1);
  assert.deepEqual(host.addedFaces, [
    { family: "Avandar Grove", weight: "400", style: "normal" },
  ]);
});

test("a second document registers its own independent FontFace", async () => {
  const asset = _makeAsset();
  const first = _makeHost();
  const second = _makeHost();
  await _load({ host: first, assets: [asset] });
  await _load({ host: second, assets: [asset] });
  assert.equal(first.addedFaces.length, 1);
  assert.equal(second.addedFaces.length, 1);
});

test("a 404 fetch fails with a named error and evicts cache for retry", async () => {
  const host = _makeHost();
  let attempt = 0;
  const fetchImpl: FontFetchLike = async (url) => {
    attempt += 1;
    return _makeFetch({ status: attempt === 1 ? 404 : 200 })(url);
  };
  const request = { host, assets: [_makeAsset()], fetchImpl };
  await assert.rejects(_load(request), _isFontError(/404/));
  await _load(request);
  assert.equal(host.addedFaces.length, 1);
});

test("a SHA-256 digest mismatch rejects without registering bytes", async () => {
  const host = _makeHost();
  const fetchImpl = _makeFetch({ bytes: new Uint8Array([9, 9]) });
  await assert.rejects(
    _load({ host, assets: [_makeAsset()], fetchImpl }),
    _isFontError(/digest/i),
  );
  assert.equal(host.constructedFaces.length, 0);
  assert.equal(host.addedFaces.length, 0);
});

test("a late success for a superseded selection cannot unblock a newer one", async () => {
  const second = _makeAsset({
    fontId: "inter",
    publicPath: "fonts/inter/400.woff2",
    cssFamily: "Avandar Screen",
  });
  const host = _makeHost();
  const sequence = createFontLoadSequence();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  let accepted: string | undefined;
  const firstToken = sequence.begin();
  const firstWork = _load({
    host,
    assets: [_makeAsset()],
    fetchImpl: _makeFetch({ gate }),
  }).then(() => {
    if (sequence.isCurrent(firstToken)) {
      accepted = "first";
    }
  });
  const secondToken = sequence.begin();
  await _load({ host, assets: [second] });
  if (sequence.isCurrent(secondToken)) {
    accepted = "second";
  }
  release();
  await firstWork;
  assert.equal(accepted, "second");
});

test("document readiness stays false until the verified face is loaded", async () => {
  const asset = _makeAsset();
  const host = _makeHost();
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  const pending = _load({
    host,
    assets: [asset],
    fetchImpl: _makeFetch({ gate }),
  });
  const check = { document: host.documentHost, assets: [asset] };
  assert.equal(areFontAssetsLoadedInDocument(check), false);
  release();
  await pending;
  assert.equal(areFontAssetsLoadedInDocument(check), true);
});

test("bundled CSS face avoids duplicate JS registration and product stays separate", async () => {
  const asset = _makeAsset({
    fontId: "figtree",
    instanceId: "300 900",
    source: "bundled",
    publicPath: "fonts/figtree-latin.woff2",
    weight: "300 900",
    cssFamily: "Figtree",
  });
  let cssLoads = 0;
  let productLoads = 0;
  const host = _makeHost([
    _makeFace({
      family: "Figtree",
      weight: "300 900",
      style: "normal",
      onLoad: () => {
        cssLoads += 1;
      },
    }),
    _makeFace({
      family: '"Figtree Variable"',
      onLoad: () => {
        productLoads += 1;
      },
    }),
  ]);
  await _load({ host, assets: [asset] });
  assert.equal(cssLoads, 1);
  assert.equal(productLoads, 0);
  assert.equal(host.addedFaces.length, 0);
  await waitForProductFontReadiness(host.documentHost);
  assert.equal(productLoads, 1);
  assert.equal(FACE, "Figtree");
  assert.ok(TYPE.includes("Figtree") && MONO.includes("monospace"));
});
