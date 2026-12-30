import fs from "node:fs/promises";
import path from "node:path";
import { build } from "esbuild";
import { SHOWCASE_PAGES } from "../scripts/showcase/makeShowcaseViteConfigFromAppRoot";
import { yamlPlugin } from "../scripts/yaml/yamlPlugin";
import { createRealTempDirectory } from "./createRealTempDirectory";
import { LicenseFixtures } from "./LicenseFixtures";
import { linkAppDependencies } from "./linkAppDependencies";
import { valNotEq } from "@avandar/utils";

const REGISTRY = "src/stock/registry/stockContracts.ts";

/** The stock registry, cut down to one real preset. */
const REGISTRY_SOURCE = `
import { decisionForkContract } from "../presets/DecisionFork/DecisionFork.contract";
export const stockContracts = { "decision-fork": decisionForkContract };
`;

/** A page script that reads the stock contracts and the generated palette. */
const MOTION_SOURCE = `
import { IconAlertCircle } from "@tabler/icons-react";
import palette from "./theme-colors.json";
import { STOCK_CATALOG } from "../stock/stockEntry";
import { stockRequestSchema } from "../stock/contracts/stockRequestSchema/stockRequestSchema";
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const fixturePageLocal = stockRequestSchema.parse({ preset: "decision-fork" });
document.title = "fixture page text";
worker.postMessage([fixturePageLocal, STOCK_CATALOG, palette, IconAlertCircle.displayName]);
`;

/** Every file the fixture writes, by its path in the app root. */
const WRITTEN_FILES: Readonly<Record<string, string>> = {
  [REGISTRY]: REGISTRY_SOURCE,
  "scripts/readTheme.ts":
    'import fs from "node:fs"; process.stdout.write(fs.readFileSync(new URL("../src/gallery/theme-colors.json",import.meta.url),"utf8"));',
  "out/showcase/product/product.js":
    'export const AvandarStage = (name) => { const fixtureProductLocal = name + "fixture product text"; return fixtureProductLocal; };\n',
  "out/showcase/product/product.css": ".product { color: red; }\n",
  "showcase/style.css": "body { margin: 0; }\n",
  "showcase/page.ts": 'document.title = "fixture page";\n',
  "src/avandar/live.ts": `
import "./generated/product.css";
import { AvandarStage } from "./generated/product";
document.title = AvandarStage("live ");
`,
  "src/gallery/motion.ts": MOTION_SOURCE,
  "src/gallery/worker.ts": `
import metadata from "../stock/presets/DecisionFork/DecisionFork.metadata.yaml";
postMessage(metadata);
`,
};

/** The script each page loads. Compositions keeps its real redirect page. */
const PAGE_SCRIPTS: Readonly<Record<string, string>> = {
  index: "./page.ts",
  productions: "./page.ts",
  live: "../src/avandar/live.ts",
  motion: "../src/gallery/motion.ts",
};

/** Lists the app's files that the one-preset stock contracts import. */
async function _listContractSources(): Promise<string[]> {
  const appRoot = await fs.realpath(".");
  const registry = path.join(appRoot, REGISTRY);
  const result = await build({
    absWorkingDir: appRoot,
    entryPoints: [
      "src/stock/stockEntry.ts",
      "src/stock/contracts/stockRequestSchema/stockRequestSchema.ts",
    ],
    bundle: true,
    write: false,
    metafile: true,
    outdir: "out",
    packages: "external",
    plugins: [
      yamlPlugin,
      {
        name: "one-preset-registry",
        setup: (builder) => {
          builder.onLoad(
            { filter: /stockContracts\.ts$/ },
            ({ path: file }) => {
              return file === registry
                ? { contents: REGISTRY_SOURCE, loader: "ts" }
                : undefined;
            },
          );
        },
      },
    ],
  });
  return Object.keys(result.metafile.inputs).filter(valNotEq(REGISTRY));
}

async function _writeFile({
  root,
  file,
  contents,
}: Readonly<{ root: string; file: string; contents: string }>): Promise<void> {
  await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await fs.writeFile(path.join(root, file), contents);
}

function _makePage(script: string): string {
  return `<!doctype html><html><head>
<link rel="stylesheet" href="showcase-theme.css" />
<link rel="stylesheet" href="style.css" />
</head><body><script type="module" src="${script}"></script></body></html>`;
}

async function _populateShowcaseFixture(root: string): Promise<void> {
  await linkAppDependencies(root);
  const copied = [
    ...(await _listContractSources()),
    "showcase/compositions.html",
    "src/gallery/theme-colors.json",
    "src/videoTheme/videoFontRegistry/videoFontRegistry.json",
    "src/textMetrics/data/manifest.json",
    "public/fonts",
  ];
  await Promise.all([
    ...copied.map((file) => {
      return fs.cp(file, path.join(root, file), { recursive: true });
    }),
    ...Object.entries({
      ...WRITTEN_FILES,
      ".env.local": LicenseFixtures.makeFixtureFromDirectory(),
    }).map(([file, contents]) => {
      return _writeFile({ root, file, contents });
    }),
    ...SHOWCASE_PAGES.filter((page) => {
      return Object.hasOwn(PAGE_SCRIPTS, page);
    }).map((page) => {
      return _writeFile({
        root,
        file: `showcase/${page}.html`,
        contents: _makePage(PAGE_SCRIPTS[page]),
      });
    }),
  ]);
}

/**
 * Creates a temporary app root holding a small showcase site and returns its
 * path. Its pages load the theme stylesheet, a stub product bundle, and the
 * real stock contracts of one preset, `decision-fork`. Use it in a test of
 * how the site is built or watched. The server test covers the full site.
 */
export async function createShowcaseFixture(prefix: string): Promise<string> {
  const root = await createRealTempDirectory(prefix);
  await _populateShowcaseFixture(root);
  return root;
}
