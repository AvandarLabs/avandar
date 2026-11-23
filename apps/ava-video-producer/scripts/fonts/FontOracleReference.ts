import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const EXECUTABLE =
  "node_modules/.remotion/chrome-headless-shell/mac-arm64/chrome-headless-shell-mac-arm64/chrome-headless-shell";
const SHA256 =
  "b469d05c698ccf9f4ae3dc43fb194fbdcf56f9da1fc46dcc19f2bf9fe2aa20b8";
const GUIDE =
  "See docs/font-system/font-assets.md for the supported reference environment and guarded browser provisioning command.";

async function _requireExecutable(root: string): Promise<string> {
  if (process.platform !== "darwin" || process.arch !== "arm64") {
    throw new Error(
      `The font oracle requires macOS arm64; received ${process.platform}/${process.arch}. ${GUIDE}`,
    );
  }
  const executable = path.resolve(root, EXECUTABLE);
  let bytes: Buffer;
  try {
    bytes = await fs.readFile(executable);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error(`The font oracle reference browser is missing. ${GUIDE}`);
    }
    throw error;
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== SHA256) {
    throw new Error(
      `The font oracle reference browser SHA-256 differs: expected ${SHA256}, observed ${digest}. ${GUIDE}`,
    );
  }
  return executable;
}

/** Browser prerequisites shared by the explicit font gate and fixture. */
export const FontOracleReference = {
  /** Returns certified local bytes, rejecting unsupported hosts or binaries. */
  requireExecutable: _requireExecutable,
};
