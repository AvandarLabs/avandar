/*
 * A small repository on disk for the tests that build a driver without the
 * real web and native builds.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { makeHostTauriConfigJson } from "./releaseGuard.fixtures";

const REPO_FIXTURE_FILES: Readonly<Record<string, string>> = {
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  "dist/index.html": "<html><body>ok</body></html>\n",
  "apps/desktop/package.json": JSON.stringify({
    name: "@avandar/desktop",
    version: "0.0.0",
  }),
  "apps/desktop/src-tauri/Cargo.toml": [
    "[package]",
    'name = "avandar-desktop"',
    'version = "0.0.0"',
    "",
    "[dependencies]",
    'tauri = "=2.11.5"',
    "",
  ].join("\n"),
  "apps/desktop/src-tauri/Cargo.lock":
    'version = 4\n\n[[package]]\nname = "avandar-desktop"\nversion = "0.0.0"\n',
  "apps/desktop/src-tauri/tauri.conf.json":
    makeHostTauriConfigJson("../../../dist"),
  "apps/desktop/src-tauri/src/lib.rs":
    "pub fn run() -> tauri::Result<()> {\n    let launcher = Arc::new(session::launcher(app.handle()));\n    tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|_app, _args, _cwd| {})).run(tauri::generate_context!())\n}\n",
  "apps/desktop/src-tauri/capabilities/main.json": JSON.stringify({
    identifier: "main",
    permissions: ["core:default"],
  }),
};

/** Writes text files below `rootDir`, with the folders they need. */
export async function writeFiles({
  rootDir,
  files,
}: Readonly<{
  rootDir: string;
  files: Readonly<Record<string, string>>;
}>): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([relPath, content]) => {
      const targetPath = join(rootDir, relPath);
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, content, "utf8");
    }),
  );
}

/** Writes a repository with all that `buildDriver` reads from the real one. */
export async function createRepoFixture(repoRoot: string): Promise<{
  hostSrcTauriDir: string;
  stageSrcTauriDir: string;
  frontendDistDir: string;
  packageJsonPath: string;
}> {
  await writeFiles({ rootDir: repoRoot, files: REPO_FIXTURE_FILES });
  return {
    hostSrcTauriDir: join(repoRoot, "apps/desktop/src-tauri"),
    stageSrcTauriDir: join(
      repoRoot,
      "apps/desktop/build/driver-stage/driver/aarch64-apple-darwin/src-tauri",
    ),
    frontendDistDir: join(repoRoot, "dist"),
    packageJsonPath: join(repoRoot, "apps/desktop/package.json"),
  };
}
