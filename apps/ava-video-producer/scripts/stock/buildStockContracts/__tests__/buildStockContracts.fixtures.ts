import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * Runs an action against a temporary copy of a minimal contract source tree,
 * which is removed afterwards whether the action passes or fails.
 */
export async function withContracts(
  action: (root: string) => Promise<void>,
): Promise<void> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "stock-contracts-"));
  try {
    await fs.mkdir(path.join(root, "src/stock/contracts/stockRequestSchema"), {
      recursive: true,
    });
    await fs.writeFile(
      path.join(root, "src/stock/stockEntry.ts"),
      'import { value } from "./nested"; export const STOCK_FPS=30; export const STOCK_CATALOG=[{id:"test",loopFrames:value}];',
    );
    await fs.writeFile(
      path.join(root, "src/stock/nested.ts"),
      "export const value=180;",
    );
    await fs.writeFile(
      path.join(
        root,
        "src/stock/contracts/stockRequestSchema/stockRequestSchema.ts",
      ),
      'import { value } from "../../nested"; export const stockRequestSchema={parse: (input) => ({...input, input: value})}; export const stockRequestStructureSchema=stockRequestSchema;',
    );
    await action(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

/** Rewrites the nested contract value that the fixture's defaults read. */
export function writeContractValue(
  options: Readonly<{ root: string; value: string | number }>,
): Promise<void> {
  return fs.writeFile(
    path.join(options.root, "src/stock/nested.ts"),
    `export const value=${options.value};`,
  );
}

/**
 * Points the nested contract at a renderer-free metric module, and returns the
 * path of that module so a test can edit it.
 */
export async function writeMetricDependency(root: string): Promise<string> {
  const directory = path.join(
    root,
    "src/textMetrics/compatibility/ClassicTextMetrics",
  );
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(
    path.join(root, "src/stock/nested.ts"),
    'export { value } from "../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";',
  );
  return path.join(directory, "ClassicTextMetrics.ts");
}

/**
 * Points the nested contract at a theme JSON file, and returns that file's path
 * so a test can rewrite its bytes.
 */
export async function writeThemeDependency(
  root: string,
  filename = "classic.theme.json",
): Promise<string> {
  await fs.mkdir(path.join(root, "themes"), { recursive: true });
  const themeFile = path.join(root, "themes", filename);
  await fs.writeFile(themeFile, JSON.stringify({ value: 180 }));
  await fs.writeFile(
    path.join(root, "src/stock/nested.ts"),
    `import theme from "../../themes/${filename}";export const value=theme.value;`,
  );
  return themeFile;
}
