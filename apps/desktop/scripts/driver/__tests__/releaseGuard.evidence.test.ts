/*
 * Behavioral tests for full-bundle executable/text scanning and fail-closed
 * release evidence verification under the two-argument `verifyRelease` API.
 */

import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyRelease } from "../releaseGuard";
import {
  createHiddenMachOBundle,
  createSymlinkConfinementFixtures,
  createSyntheticCargoBuildTree,
  makeInvalidCargoGraphCases,
} from "./releaseGuard.evidence.fixtures";
import {
  createIconOnlyBundle,
  createSyntheticBundle,
  makeCargoMetadataJson,
  makeTempWorkspace,
  writeCleanExternalReleaseDirs,
} from "./releaseGuard.fixtures";

const tempDirs: string[] = [];

async function _makeWorkspace(): Promise<string> {
  const dir = await makeTempWorkspace("avandar-release-evidence-test-");
  tempDirs.push(dir);
  return dir;
}

async function _writeInBundleCapabilities(bundlePath: string): Promise<void> {
  const capsDir = join(bundlePath, "Contents/Resources/capabilities");
  await mkdir(capsDir, { recursive: true });
  await writeFile(
    join(capsDir, "main.json"),
    JSON.stringify({ identifier: "main", permissions: ["core:default"] }),
    "utf8",
  );
}

afterEach(async () => {
  const dirs = tempDirs.splice(0, tempDirs.length);
  await Promise.all(
    dirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
});

describe("full-bundle release scanning and fail-closed evidence verification", () => {
  it("rejects stripped non-executable Mach-O driver binaries hidden anywhere in the bundle", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const driverMachO = Buffer.from(
      "\xcf\xfa\xed\xfe\0TAURI_WEBDRIVER_PORT\0",
      "latin1",
    );
    const locations = [
      {
        appName: "HiddenResource.app",
        relativePath: "Contents/Resources/DriverTool",
      },
      {
        appName: "HiddenResourceBin.app",
        relativePath: "Contents/Resources/bin/avandar-helper",
      },
      {
        appName: "HiddenXpc.app",
        relativePath: "Contents/XPCServices/H.xpc/Contents/MacOS/H",
      },
      {
        appName: "DisguisedJsonBin.app",
        relativePath: "Contents/Resources/helper.json",
      },
    ];

    await Promise.all(
      locations.map(async (loc) => {
        const bundle = await createHiddenMachOBundle({
          rootDir: dir,
          appName: loc.appName,
          relativePath: loc.relativePath,
          payload: driverMachO,
        });
        await expect(verifyRelease(bundle, cleanGraph)).rejects.toThrow(
          /driver/i,
        );
      }),
    );
  });

  it("accepts clean non-driver Mach-O helpers and rejects poisoned nested XPC plists", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const cleanHelperBundle = await createHiddenMachOBundle({
      rootDir: dir,
      appName: "CleanHelper.app",
      relativePath: "Contents/Resources/bin/clean-helper",
      payload: Buffer.from("\xcf\xfa\xed\xfe\0clean-helper\0", "latin1"),
    });
    const poisonedXpcPlistBundle = await createSyntheticBundle(dir, {
      appName: "PoisonedXpcPlist.app",
      extraFiles: {
        "Contents/XPCServices/H.xpc/Contents/Info.plist": [
          '<?xml version="1.0" encoding="UTF-8"?>',
          "<plist><dict><key>Note</key><string>wdio-webdriver:default</string></dict></plist>",
        ].join("\n"),
      },
    });

    await expect(
      verifyRelease(cleanHelperBundle, cleanGraph),
    ).resolves.toBeUndefined();
    await expect(
      verifyRelease(poisonedXpcPlistBundle, cleanGraph),
    ).rejects.toThrow(/driver/i);
  });

  it("fails closed on a two-argument icon-only bundle lacking ACL and frontend evidence", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const iconOnlyApp = await createIconOnlyBundle(dir);

    const capturedError = await verifyRelease(iconOnlyApp, cleanGraph).then(
      () => {
        return "";
      },
      (error: unknown) => {
        return error instanceof Error ? error.message : String(error);
      },
    );

    expect(capturedError).toMatch(/missing.*(?:capability|ACL)/i);
    expect(capturedError).toMatch(/missing.*frontend/i);
  });

  it("verifies build-bound sibling Cargo assets verbatim while ignoring stale unembedded files", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);

    const cleanTree = await createSyntheticCargoBuildTree(join(dir, "clean"), {
      stalePoisonedJs:
        'export const oldDriver = "http://127.0.0.1:1"; // wdio-webdriver:default',
      aclManifestsJson: JSON.stringify({
        core: {
          default_permission: { identifier: "default", permissions: [] },
        },
      }),
    });
    await expect(
      verifyRelease(cleanTree.bundlePath, cleanGraph),
    ).resolves.toBeUndefined();

    const devJsTree = await createSyntheticCargoBuildTree(join(dir, "dev-js"), {
      scriptContent: 'export const url = "http://127.0.0.1:1";\n',
    });
    await expect(
      verifyRelease(devJsTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/development address/i);

    const poisonedAclTree = await createSyntheticCargoBuildTree(
      join(dir, "poisoned-acl"),
      {
        capabilitiesJson: JSON.stringify({
          main: {
            identifier: "main",
            permissions: ["core:default", "wdio-webdriver:default"],
          },
        }),
      },
    );
    await expect(
      verifyRelease(poisonedAclTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/driver/i);

    const missingKeyTree = await createSyntheticCargoBuildTree(
      join(dir, "missing-key"),
      { includeScriptKeyInBinary: false },
    );
    await expect(
      verifyRelease(missingKeyTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/script|missing/i);
  });

  it("rejects zero-byte ACLs, empty permissions, zero-byte HTML, and missing or empty local scripts", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const iconOnlyApp = await createIconOnlyBundle(dir);

    const inBundleInvalidCases = [
      await createSyntheticBundle(dir, {
        appName: "ZeroAcl.app",
        extraFiles: { "Contents/Resources/capabilities/main.json": "" },
      }),
      await createSyntheticBundle(dir, {
        appName: "EmptyPermsAcl.app",
        extraFiles: {
          "Contents/Resources/capabilities/main.json": JSON.stringify({
            identifier: "main",
            permissions: [],
          }),
        },
      }),
      await createSyntheticBundle(dir, {
        appName: "ZeroHtml.app",
        extraFiles: { "Contents/Resources/index.html": "" },
      }),
      await createSyntheticBundle(dir, {
        appName: "MissingScript.app",
        extraFiles: {
          "Contents/Resources/index.html":
            '<html><script src="/assets/missing.js"></script></html>',
        },
      }),
      await createSyntheticBundle(dir, {
        appName: "EmptyScript.app",
        extraFiles: {
          "Contents/Resources/index.html":
            '<html><script src="/assets/empty.js"></script></html>',
          "Contents/Resources/assets/empty.js": "",
        },
      }),
    ];
    await Promise.all(
      inBundleInvalidCases.map(async (bundle) => {
        await expect(verifyRelease(bundle, cleanGraph)).rejects.toThrow(
          /empty|missing|invalid|script|capability|ACL/i,
        );
      }),
    );

    const [extZero, extEmpty, extMissingJs, extEmptyJs] = await Promise.all([
      writeCleanExternalReleaseDirs(join(dir, "ext-zero-acl")),
      writeCleanExternalReleaseDirs(join(dir, "ext-empty-perms")),
      writeCleanExternalReleaseDirs(join(dir, "ext-missing-script")),
      writeCleanExternalReleaseDirs(join(dir, "ext-empty-script")),
    ]);
    await mkdir(join(extEmptyJs.distDir, "assets"), { recursive: true });
    await Promise.all([
      writeFile(join(extZero.capsDir, "main.json"), "", "utf8"),
      writeFile(join(extEmpty.capsDir, "main.json"), "{}", "utf8"),
      writeFile(
        join(extMissingJs.distDir, "index.html"),
        '<html><script src="/assets/missing.js"></script></html>',
        "utf8",
      ),
      writeFile(
        join(extEmptyJs.distDir, "index.html"),
        '<html><script src="/assets/empty.js"></script></html>',
        "utf8",
      ),
      writeFile(join(extEmptyJs.distDir, "assets/empty.js"), "", "utf8"),
    ]);
    await Promise.all(
      [
        { dirs: extZero, pattern: /empty|capability|ACL/i },
        { dirs: extEmpty, pattern: /invalid|empty|capability|ACL/i },
        { dirs: extMissingJs, pattern: /missing|script/i },
        { dirs: extEmptyJs, pattern: /empty|missing|script/i },
      ].map(async ({ dirs, pattern }) => {
        await expect(
          verifyRelease(iconOnlyApp, cleanGraph, {
            capabilitiesDir: dirs.capsDir,
            frontendDistDir: dirs.distDir,
          }),
        ).rejects.toThrow(pattern);
      }),
    );
  });

  it("rejects disconnected Cargo graph nodes, missing roots, and unknown dependency targets", async () => {
    const dir = await _makeWorkspace();
    const cleanApp = await createSyntheticBundle(dir, {
      appName: "GraphCheck.app",
    });
    const invalidGraphs = makeInvalidCargoGraphCases();

    await Promise.all(
      invalidGraphs.map(async (graphCase) => {
        await expect(
          verifyRelease(cleanApp, graphCase.graphJson),
        ).rejects.toThrow(/missing|unresolved|disconnected/i);
      }),
    );
  });

  it("audits all matching sibling Cargo out directories and rejects poisoned or incomplete siblings", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);

    const twoCleanTree = await createSyntheticCargoBuildTree(
      join(dir, "two-clean"),
      { extraSiblingOutDirs: [{ dirName: "avandar-desktop-oldhash" }] },
    );
    await expect(
      verifyRelease(twoCleanTree.bundlePath, cleanGraph),
    ).resolves.toBeUndefined();

    const poisonedSiblingTree = await createSyntheticCargoBuildTree(
      join(dir, "one-poisoned"),
      {
        extraSiblingOutDirs: [
          {
            dirName: "avandar-desktop-oldhash",
            capabilitiesJson: JSON.stringify({
              main: {
                identifier: "main",
                permissions: ["core:default", "wdio-webdriver:default"],
              },
            }),
          },
        ],
      },
    );
    await expect(
      verifyRelease(poisonedSiblingTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/cargo-out\/capabilities\.json/i);
    await expect(
      verifyRelease(poisonedSiblingTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/driver/i);

    const incompleteSiblingTree = await createSyntheticCargoBuildTree(
      join(dir, "one-missing-acl"),
      {
        extraSiblingOutDirs: [
          {
            dirName: "avandar-desktop-oldhash",
            includeCapabilitiesJson: false,
          },
        ],
      },
    );
    await expect(
      verifyRelease(incompleteSiblingTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/missing.*(?:capability|ACL)/i);

    await _writeInBundleCapabilities(incompleteSiblingTree.bundlePath);
    await expect(
      verifyRelease(incompleteSiblingTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/missing.*(?:capability|ACL)/i);
    await expect(
      verifyRelease(incompleteSiblingTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/cargo-out\/capabilities\.json/i);

    const missingPrimaryTree = await createSyntheticCargoBuildTree(
      join(dir, "primary-missing-acl"),
      {
        includeCapabilitiesJson: false,
        extraSiblingOutDirs: [{ dirName: "avandar-desktop-cleanhash" }],
      },
    );
    await _writeInBundleCapabilities(missingPrimaryTree.bundlePath);
    await expect(
      verifyRelease(missingPrimaryTree.bundlePath, cleanGraph),
    ).rejects.toThrow(/missing.*(?:capability|ACL)/i);

    const selfContained = await createSyntheticBundle(dir, {
      appName: "SelfContained.app",
    });
    await expect(
      verifyRelease(selfContained, cleanGraph),
    ).resolves.toBeUndefined();
  });

  it("rejects escaping script, asset directory, and HTML symlinks while allowing in-tree script aliases", async () => {
    const dir = await _makeWorkspace();
    const cleanGraph = makeCargoMetadataJson([]);
    const cases = await createSymlinkConfinementFixtures(dir);

    await Promise.all(
      cases.map(async (testCase) => {
        const result = verifyRelease(
          testCase.bundle,
          cleanGraph,
          testCase.verifyOptions,
        );
        if (testCase.error !== undefined) {
          await expect(result).rejects.toThrow(testCase.error);
          return;
        }
        await expect(result).resolves.toBeUndefined();
      }),
    );
  });
});
