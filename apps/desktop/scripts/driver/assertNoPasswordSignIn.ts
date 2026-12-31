import { readFile } from "node:fs/promises";
import { extname, relative } from "node:path";
import {
  inspectBinaryForPasswordSignIn,
  inspectTextForPasswordSignIn,
} from "./passwordSignInPatterns";
import { INSPECTABLE_TEXT_EXTENSIONS } from "./releaseAudit.constants";
import { collectAllFilesFailClosed } from "./releaseTreeWalkHelpers";

async function _inspectTextDir(
  options: Readonly<{ dirPath: string; isAclDir: boolean }>,
): Promise<string[]> {
  const { dirPath, isAclDir } = options;
  const { files, violations } = await collectAllFilesFailClosed(dirPath);
  const findings = await Promise.all(
    files
      .filter((filePath) => {
        return (
          isAclDir ||
          INSPECTABLE_TEXT_EXTENSIONS.has(extname(filePath).toLowerCase())
        );
      })
      .map(async (filePath) => {
        return inspectTextForPasswordSignIn({
          label: relative(dirPath, filePath),
          content: await readFile(filePath, "utf8"),
          isAclFile: isAclDir,
        });
      }),
  );
  return [...violations, ...findings.flat()];
}

/**
 * Fails when the parts of a driver build hold a password form or a password
 * operation, so that a test build cannot have a way to sign in that a release
 * does not have. `verifyRelease` refuses the same in a release.
 *
 * `buildDriver` calls it for the web bundle and the capabilities before the
 * native build, and for the executable and the compiled permissions after it.
 */
export async function assertNoPasswordSignIn(
  build: Readonly<{
    executablePath?: string;
    frontendDistDir?: string;
    /** Every file in it counts as a permission file. */
    permissionsDir?: string;
  }>,
): Promise<void> {
  const { executablePath, frontendDistDir, permissionsDir } = build;
  const violations = await Promise.all([
    frontendDistDir === undefined
      ? []
      : _inspectTextDir({ dirPath: frontendDistDir, isAclDir: false }),
    permissionsDir === undefined
      ? []
      : _inspectTextDir({ dirPath: permissionsDir, isAclDir: true }),
    executablePath === undefined
      ? []
      : inspectBinaryForPasswordSignIn({
          label: executablePath,
          bytes: await readFile(executablePath),
        }),
  ]);
  if (violations.flat().length > 0) {
    throw new Error(
      `Driver build has a password sign-in:\n- ${violations.flat().join("\n- ")}`,
    );
  }
}
