import { parse } from "node:path";

/** A JavaScript identifier, so a script can declare an export by this name. */
const EXPORT_NAME_PATTERN = /^[A-Za-z_$][\w$]*$/;

/**
 * Reads the function a pipeline script exports under its file's base name:
 * `socrataDomains.ts` exports `socrataDomains`. A default export is not
 * read.
 *
 * @param options.module - The imported script module.
 * @param options.absolutePath - The script's absolute path. Its base name,
 *   without the extension, is the expected export name.
 * @param options.signature - The function's expected shape, such as
 *   `(record, context) => value`, quoted in the error.
 * @returns The exported function.
 * @throws When the file's base name is not a valid identifier or is
 *   `default` (a default export is not read), or the module has no function
 *   exported under it.
 */
export function readNamedScriptExport(
  options: Readonly<{
    module: Readonly<Record<string, unknown>>;
    absolutePath: string;
    signature: string;
  }>,
): (...scriptArgs: never[]) => unknown {
  const { module, absolutePath, signature } = options;
  const exportName = parse(absolutePath).name;
  if (exportName === "default" || !EXPORT_NAME_PATTERN.test(exportName)) {
    throw new Error(
      `${absolutePath}: the script's file name must be a valid identifier, such as socrataDomains.ts.`,
    );
  }
  const scriptFunction = module[exportName];
  if (typeof scriptFunction !== "function") {
    throw new Error(
      `${absolutePath} must export a function named ${exportName}: ${signature}.`,
    );
  }
  return scriptFunction as (...scriptArgs: never[]) => unknown;
}
