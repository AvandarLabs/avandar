/**
 * Integration tests for verified local font loading, per-document
 * deduplication, digest verification, retry eviction, and superseded-request
 * gating.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createFontLoadSequence } from "../createFontLoadSequence";
import { ensureFontAssets } from "../ensureFontAssets";
import type { FontAssetDependency } from "../../../videoTheme/typographyDependencies.types";
import type {
  DocumentFontHost,
  FontFaceFactory,
  FontFaceLike,
  FontFetchLike,
} from "../fontReadiness.types";

type RecordedFace = { family: string; weight: string; style: string };
type FakeHost = {
  documentHost: DocumentFontHost<FontFaceLike>;
  addedFaces: RecordedFace[];
  constructedFaces: RecordedFace[];
  createFontFace: FontFaceFactory<FontFaceLike>;
};
type FakeFaceOptions = {
  family: string;
  weight?: string;
  style?: string;
  onLoad: () => void;
};
type FakeFetchOptions = {
  bytes?: Uint8Array;
  status?: number;
  onCall?: () => void;
  gate?: Promise<void>;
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

function _makeFace(options: Readonly<FakeFaceOptions>): FontFaceLike {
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
          return existing[Symbol.iterator]();
        },
      },
    },
  };
}

function _makeFetch(options: Readonly<FakeFetchOptions> = {}): FontFetchLike {
  const { bytes = BYTES, status = 200, onCall, gate } = options;
  return async () => {
    onCall?.();
    if (gate) {
      await gate;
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

function _makeGate(): { gate: Promise<void>; release: () => void } {
  let release = () => {};
  const gate = new Promise<void>((done) => {
    release = done;
  });
  return { gate, release };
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

function _makeBundledAsset(): FontAssetDependency {
  return _makeAsset({
    fontId: "figtree",
    instanceId: "300 900",
    source: "bundled",
    publicPath: "fonts/figtree-latin.woff2",
    weight: "300 900",
    cssFamily: "Figtree",
  });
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

test("a 404 fetch rejects with a named FontReadinessError", async () => {
  await assert.rejects(
    _load({
      host: _makeHost(),
      assets: [_makeAsset()],
      fetchImpl: _makeFetch({ status: 404 }),
    }),
    _isFontError(/404/),
  );
});

test("a failed fetch evicts its cache entry so a retry succeeds", async () => {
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
  await assert.rejects(
    _load({
      host,
      assets: [_makeAsset()],
      fetchImpl: _makeFetch({ bytes: new Uint8Array([9, 9]) }),
    }),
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
  const { gate, release } = _makeGate();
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

test("bundled CSS face awaits existing rule without adding a duplicate JS FontFace", async () => {
  let cssLoads = 0;
  const face = _makeFace({
    family: "Figtree",
    weight: "300 900",
    style: "normal",
    onLoad: () => {
      cssLoads += 1;
    },
  });
  const host = _makeHost([face]);
  await _load({ host, assets: [_makeBundledAsset()] });
  assert.equal(cssLoads, 1);
  assert.equal(host.addedFaces.length, 0);
});

test("bundled CSS face load rejection wraps into FontReadinessError", async () => {
  const failing = _makeFace({
    family: "Figtree",
    weight: "300 900",
    style: "normal",
    onLoad: () => {
      throw new Error("corrupt css face");
    },
  });
  await assert.rejects(
    _load({ host: _makeHost([failing]), assets: [_makeBundledAsset()] }),
    _isFontError(/CSS FontFace figtree\/300 900/i),
  );
});
