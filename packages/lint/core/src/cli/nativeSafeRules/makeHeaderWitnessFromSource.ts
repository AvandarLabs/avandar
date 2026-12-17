import { basename } from "node:path";

/**
 * Makes the file-header witness that createNativeSeedFromSource places ahead
 * of the seeded sections, along with the range it covers and the main export
 * binding that keeps the file a module.
 */
export function makeHeaderWitnessFromSource({
  path,
  source,
  markerIndex,
}: Readonly<{ path: string; source: string; markerIndex: number }>): {
  originalSource: string;
  range: { start: number; end: number };
  mainExport: string;
} {
  const header = "\n/* Avandar file header witness. */\n\n";
  const leading =
    /^(?:\uFEFF)?(?:#![^\r\n\u2028\u2029]*)?/.exec(source)?.[0] ?? "";
  const hashbangLineEnding =
    /^\r\n|^[\n\r\u2028\u2029]/.exec(source.slice(leading.length))?.[0] ?? "";
  const prefix = leading + hashbangLineEnding;
  const start = Buffer.byteLength(prefix);
  const name = basename(path).replace(/(?:\.d)?\.[cm]?[jt]sx?$/, "");
  const hasPotentialExport = source.includes(name) || name === "default";
  const binding = `avandarCoverage${markerIndex}MainExport`;
  return {
    originalSource: prefix + header + source.slice(prefix.length),
    range: { start: start + 1, end: start + Buffer.byteLength(header) },
    mainExport: hasPotentialExport
      ? ""
      : `\nconst ${binding} = 1; export { ${binding} as ${JSON.stringify(name)} };\n`,
  };
}
