/**
 * Test fixture builder that compiles a native binary linked against an
 * unsigned dylib so `probe.test.mjs` can verify unsigned-dependency failure
 * classification under hardened runtime.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Compiles a tiny native executable linked against an unsigned shared library
 * inside `workDir` and returns `{ binaryPath, dylibPath }`. Called by
 * `probe.test.mjs`.
 */
export function buildUnsignedDylibProbe(workDir) {
  fs.mkdirSync(workDir, { recursive: true });
  const dylibSource = path.join(workDir, "unsigned_dep.c");
  const dylibPath = path.join(workDir, "libunsigned_dep.dylib");
  const mainSource = path.join(workDir, "unsigned_consumer.c");
  const binaryPath = path.join(workDir, "unsigned_consumer");

  fs.writeFileSync(
    dylibSource,
    "int unsigned_dep_value(void) { return 42; }\n",
    "utf8",
  );
  fs.writeFileSync(
    mainSource,
    [
      "#include <stdio.h>",
      "extern int unsigned_dep_value(void);",
      "int main(void) {",
      '  printf("%d\\n", unsigned_dep_value());',
      "  return 0;",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  const clangPath = execFileSync("xcrun", ["--find", "clang"], {
    encoding: "utf8",
  }).trim();
  const sdkPath = execFileSync("xcrun", ["--show-sdk-path"], {
    encoding: "utf8",
  }).trim();
  const arch = process.arch === "arm64" ? "arm64" : "x86_64";

  execFileSync(clangPath, [
    "-shared",
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdkPath,
    "-install_name",
    dylibPath,
    dylibSource,
    "-o",
    dylibPath,
  ]);

  // Strip the linker-inserted ad-hoc signature so the dylib is unsigned.
  execFileSync("codesign", ["--remove-signature", dylibPath]);

  execFileSync(clangPath, [
    "-arch",
    arch,
    "-mmacosx-version-min=15.0",
    "-isysroot",
    sdkPath,
    mainSource,
    dylibPath,
    "-o",
    binaryPath,
  ]);

  return { binaryPath, dylibPath };
}
