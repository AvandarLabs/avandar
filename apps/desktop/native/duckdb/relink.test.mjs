/**
 * Behavioral tests for LGPL GEOS relinking and clean-build component comparison
 * of native DuckDB kits.
 *
 * Covers rebuilding GEOS from pinned source, relinking the standalone probe
 * against the replacement archive without rebuilding DuckDB/GDAL/PROJ,
 * verifying linkage provenance directly from the signed Mach-O binary,
 * offline hardened execution after relinking, negative validation of wrong
 * architectures or tampered binaries, and artifact-backed clean-build
 * comparison across independent kits.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { buildKit, DEFAULT_CACHE_DIR } from "./build.mjs";
import {
  buildGeosFromSource,
  compareCleanBuilds,
  getGeosDigestFromPath,
  getLinkedGeosFromBinary,
  linkedGeos,
  relink,
} from "./relink.mjs";
import { compileProbe, verifyKit } from "./verify.mjs";

function _makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function _loadCachedKit(target) {
  return buildKit({
    target,
    cacheDir: DEFAULT_CACHE_DIR,
    offline: true,
    cacheOnly: true,
  });
}

describe("native DuckDB GEOS relinking and build comparison", () => {
  let sharedTempDir;
  let armKit;
  let replacementGeosDir;
  let replacementDigest;
  let originalGeosDigest;

  before(async () => {
    sharedTempDir = _makeTempDir("duckdb-relink-suite-");
    armKit = await _loadCachedKit("aarch64-apple-darwin");

    const kitLibDir = path.dirname(armKit.library);
    originalGeosDigest = getGeosDigestFromPath(kitLibDir);

    const builtGeos = await buildGeosFromSource({
      target: "aarch64-apple-darwin",
      cacheDir: DEFAULT_CACHE_DIR,
      outputDir: path.join(sharedTempDir, "replacement-geos"),
      patchWord: "relinked",
    });
    replacementGeosDir = builtGeos.libDir;
    replacementDigest = getGeosDigestFromPath(replacementGeosDir);
  });

  after(() => {
    if (sharedTempDir && fs.existsSync(sharedTempDir)) {
      fs.rmSync(sharedTempDir, { recursive: true, force: true });
    }
  });

  it("relinks the chosen GEOS and preserves the component inventory", async (t) => {
    const workDir = _makeTempDir("duckdb-relink-case-");
    t.after(() => {
      fs.rmSync(workDir, { recursive: true, force: true });
    });

    assert.notEqual(replacementDigest, originalGeosDigest);

    const rebuilt = await relink(armKit, replacementGeosDir, {
      outputPath: path.join(workDir, "probe-relinked"),
    });

    assert.equal(await linkedGeos(rebuilt), replacementDigest);

    // Moving only the signed binary proves linkage provenance is embedded in
    // the Mach-O image rather than read from an adjacent sidecar file.
    const isolatedDir = path.join(workDir, "isolated");
    fs.mkdirSync(isolatedDir, { recursive: true });
    const movedBinary = path.join(isolatedDir, "probe-moved");
    fs.copyFileSync(rebuilt, movedBinary);
    fs.chmodSync(movedBinary, 0o755);
    assert.equal(await linkedGeos(movedBinary), replacementDigest);

    const linkageInfo = await getLinkedGeosFromBinary(movedBinary);
    assert.match(linkageInfo.geosVersion, /relinked-CAPI-/);
    assert.equal(linkageInfo.arch, "arm64");

    const verifyReport = await verifyKit(armKit, {
      probeBinaryOverride: movedBinary,
    });
    const cleanRebuild = {
      extensions: verifyReport.linkedParts.extensions,
    };

    assert.equal(verifyReport.ok, true);
    assert.equal(verifyReport.validationDisabled, false);
    assert.equal(verifyReport.codesign.strictlyVerified, true);
    assert.deepEqual(verifyReport.linkedParts.nonSystemDylibs, []);
    assert.equal(verifyReport.intersects, true);
    assert.ok(verifyReport.bufferArea > 3 && verifyReport.bufferArea < 3.15);
    assert.deepEqual(cleanRebuild.extensions, armKit.extensions);
  });

  it("rejects replacement GEOS with wrong architecture or non-GEOS archive", async (t) => {
    const workDir = _makeTempDir("duckdb-relink-negative-");
    t.after(() => {
      fs.rmSync(workDir, { recursive: true, force: true });
    });

    const x64Kit = await _loadCachedKit("x86_64-apple-darwin");
    const x64LibDir = path.dirname(x64Kit.library);

    await assert.rejects(
      relink(armKit, x64LibDir, {
        outputPath: path.join(workDir, "wrong-arch-probe"),
      }),
      /architecture|target/i,
    );

    const zlibArchive = path.join(path.dirname(armKit.library), "libz.a");
    await assert.rejects(
      relink(armKit, zlibArchive, {
        outputPath: path.join(workDir, "non-geos-probe"),
      }),
      /geos|symbol/i,
    );
  });

  it("rejects binaries without provenance, with stripped signatures, or with forged provenance", async (t) => {
    const workDir = _makeTempDir("duckdb-relink-tamper-");
    t.after(() => {
      fs.rmSync(workDir, { recursive: true, force: true });
    });

    const plainBinaryPath = path.join(workDir, "plain-probe");
    await compileProbe(armKit, { outputPath: plainBinaryPath });
    execFileSync(
      "codesign",
      ["--force", "--sign", "-", "--options", "runtime", plainBinaryPath],
      { stdio: ["ignore", "pipe", "pipe"] },
    );

    await assert.rejects(
      linkedGeos(plainBinaryPath),
      /provenance|__geos_prov/i,
    );

    // Stamp replacement GEOS metadata onto a binary linked with original GEOS
    // to verify linkedGeos cross-checks __TEXT,__cstring rather than trusting
    // the provenance section blindly.
    const forgedProvPath = path.join(workDir, "forged-prov.json");
    fs.writeFileSync(
      forgedProvPath,
      JSON.stringify({
        schemaVersion: 1,
        target: armKit.target,
        arch: "arm64",
        geosDigest: replacementDigest,
        geosVersion: "3.14.2relinked-CAPI-1.20.5",
        archives: [
          {
            name: "libgeos_c.a",
            sha256: replacementDigest,
            bytes: 1,
            replaced: true,
          },
        ],
        kitInputDigest: armKit.inputDigest,
        extensions: armKit.extensions,
      }),
      "utf8",
    );
    const forgedBinaryPath = path.join(workDir, "forged-probe");
    await compileProbe(armKit, {
      outputPath: forgedBinaryPath,
      extraCompileFlags: [
        "-Wl,-u,_GEOSversion",
        `-Wl,-sectcreate,__TEXT,__geos_prov,${forgedProvPath}`,
      ],
    });
    execFileSync(
      "codesign",
      ["--force", "--sign", "-", "--options", "runtime", forgedBinaryPath],
      { stdio: ["ignore", "pipe", "pipe"] },
    );

    await assert.rejects(
      linkedGeos(forgedBinaryPath),
      /GEOS version|__cstring/i,
    );

    const relinkedPath = await relink(armKit, replacementGeosDir, {
      outputPath: path.join(workDir, "relinked-unsigned"),
      verifyOffline: false,
    });
    execFileSync("codesign", ["--remove-signature", relinkedPath], {
      stdio: ["ignore", "pipe", "pipe"],
    });

    await assert.rejects(linkedGeos(relinkedPath), /signature|codesign/i);
  });

  it("matches identical clean builds and flags version, extension, archive, and member mismatches", (t) => {
    const workDir = _makeTempDir("duckdb-relink-compare-");
    t.after(() => {
      fs.rmSync(workDir, { recursive: true, force: true });
    });

    const armKitRoot = path.dirname(path.dirname(armKit.library));
    const relocatedRoot = path.join(workDir, "second-kit");
    fs.cpSync(armKitRoot, relocatedRoot, { recursive: true });

    const secondCleanKit = {
      ...armKit,
      artifactDigest: "f".repeat(64),
      includeDir: path.join(relocatedRoot, "include"),
      library: path.join(relocatedRoot, "lib", "libduckdb_static.a"),
      linkFlags: armKit.linkFlags.map((flag) => {
        if (flag.endsWith(".a")) {
          return path.join(relocatedRoot, "lib", path.basename(flag));
        }
        return flag;
      }),
      projData: path.join(relocatedRoot, "share", "proj"),
      licenses: armKit.licenses.map((entry) => ({
        ...entry,
        path: path.join(relocatedRoot, path.relative(armKitRoot, entry.path)),
      })),
    };

    const matchingComparison = compareCleanBuilds(armKit, secondCleanKit);
    assert.equal(matchingComparison.matches, true);
    assert.deepEqual(matchingComparison.differences, []);

    const bumpedGeosKit = {
      ...secondCleanKit,
      licenses: secondCleanKit.licenses.map((entry) => {
        if (entry.name === "geos") {
          return { ...entry, version: "3.14.1" };
        }
        return entry;
      }),
    };
    const versionMismatch = compareCleanBuilds(armKit, bumpedGeosKit);
    assert.equal(versionMismatch.matches, false);
    assert.ok(versionMismatch.differences.some((entry) => /geos/i.test(entry)));

    const extraExtensionKit = {
      ...secondCleanKit,
      extensions: [...secondCleanKit.extensions, "excel"],
    };
    const extensionMismatch = compareCleanBuilds(armKit, extraExtensionKit);
    assert.equal(extensionMismatch.matches, false);
    assert.ok(
      extensionMismatch.differences.some((entry) => /extension/i.test(entry)),
    );

    const missingArchiveKit = {
      ...secondCleanKit,
      linkFlags: secondCleanKit.linkFlags.filter(
        (flag) => path.basename(flag) !== "libgeos_c.a",
      ),
    };
    const archiveMismatch = compareCleanBuilds(armKit, missingArchiveKit);
    assert.equal(archiveMismatch.matches, false);
    assert.ok(
      archiveMismatch.differences.some((entry) => /libgeos_c\.a/i.test(entry)),
    );

    // Deleting one object member from libgdal.a in the copied kit must fail
    // comparison even though kit.json metadata is unchanged.
    const copiedGdalPath = path.join(relocatedRoot, "lib", "libgdal.a");
    const gdalMembers = execFileSync("ar", ["-t", copiedGdalPath], {
      encoding: "utf8",
    })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("__.SYMDEF"));
    assert.ok(gdalMembers.length > 1);
    execFileSync("ar", ["-d", copiedGdalPath, gdalMembers[0]]);

    const memberMismatch = compareCleanBuilds(armKit, secondCleanKit);
    assert.equal(memberMismatch.matches, false);
    assert.ok(
      memberMismatch.differences.some((entry) => /libgdal\.a/i.test(entry)),
    );
  });

  it("preserves existing outputPath and leaks no binary or temp dir on failed relink", async (t) => {
    const workDir = _makeTempDir("duckdb-relink-atomic-");
    t.after(() => {
      fs.rmSync(workDir, { recursive: true, force: true });
    });

    const disableLvEntitlements = path.join(workDir, "disable-lv.plist");
    fs.writeFileSync(
      disableLvEntitlements,
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0"><dict>',
        "  <key>com.apple.security.cs.disable-library-validation</key>",
        "  <true/>",
        "</dict></plist>",
        "",
      ].join("\n"),
      "utf8",
    );

    const existingOutputPath = path.join(workDir, "existing-probe");
    const sentinel = "valid-existing-probe-sentinel\n";
    fs.writeFileSync(existingOutputPath, sentinel, "utf8");

    await assert.rejects(
      relink(armKit, replacementGeosDir, {
        outputPath: existingOutputPath,
        entitlementsPath: disableLvEntitlements,
      }),
      /hardened runtime|library-validation/i,
    );
    assert.equal(fs.readFileSync(existingOutputPath, "utf8"), sentinel);

    const badReferencePath = path.join(workDir, "bad-reference.json");
    fs.writeFileSync(
      badReferencePath,
      JSON.stringify({
        duckdbVersion: "v1.5.5",
        jsonRows: [],
        monthCounts: [3],
        monthBreakdown: [{ month: "2026-02", count: 3 }],
        x: 0,
        y: 0,
        projectedCrsPoint: { x: 0, y: 0 },
        intersects: false,
        disjointIntersects: true,
        bufferArea: 0,
      }),
      "utf8",
    );

    const absentOutputPath = path.join(workDir, "never-published-probe");
    await assert.rejects(
      relink(armKit, replacementGeosDir, {
        outputPath: absentOutputPath,
        referencePath: badReferencePath,
      }),
      /offline verification|calculation/i,
    );
    assert.equal(fs.existsSync(absentOutputPath), false);

    const tmpBefore = new Set(
      fs
        .readdirSync(os.tmpdir())
        .filter((name) => name.startsWith("duckdb-relink-")),
    );
    await assert.rejects(
      relink(armKit, replacementGeosDir, {
        entitlementsPath: disableLvEntitlements,
      }),
      /hardened runtime|library-validation/i,
    );
    const leakedTmpEntries = fs
      .readdirSync(os.tmpdir())
      .filter(
        (name) => name.startsWith("duckdb-relink-") && !tmpBefore.has(name),
      );
    assert.deepEqual(leakedTmpEntries, []);
  });
});
