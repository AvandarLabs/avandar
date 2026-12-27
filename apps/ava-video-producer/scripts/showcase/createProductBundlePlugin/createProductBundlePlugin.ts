import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { transform } from "esbuild";
import type { Plugin } from "vite";

/**
 * Packages the product bundle and the page provide between them, by the name
 * the page's import of each one gets. The page's copy is the only one.
 */
const SHARED_PACKAGES = {
  react: "React",
  "react-dom": "ReactDOM",
  "react-dom/client": "ReactDOMClient",
  "react/jsx-runtime": "JSXRuntime",
  "react/jsx-dev-runtime": "JSXDevRuntime",
  remotion: "Remotion",
} as const;

/**
 * The product bundle as a browser module whose default export takes a
 * `require` for the shared packages and returns the product's exports.
 */
async function _makeProductModuleFromSource({
  source,
  isMinified,
}: Readonly<{ source: string; isMinified: boolean }>): Promise<string> {
  const { code } = await transform(source, {
    format: "cjs",
    target: "es2022",
    minify: isMinified,
    legalComments: "none",
  });
  return [
    "export default (require) => {",
    "const module = { exports: {} };",
    "((module, exports) => {",
    code,
    "})(module, module.exports);",
    "return module.exports;",
    "};",
  ].join("\n");
}

/** The small module pages import, which runs the product at `productUrl`. */
function _makePageModuleFromProduct({
  productModule,
  productUrl,
}: Readonly<{ productModule: string; productUrl: string }>): string {
  const packages = Object.entries(SHARED_PACKAGES).filter(([specifier]) => {
    return productModule.includes(`require("${specifier}")`);
  });
  return [
    `import createProduct from ${JSON.stringify(productUrl)};`,
    ...packages.map(([specifier, name]) => {
      return `import * as ${name} from ${JSON.stringify(specifier)};`;
    }),
    "const packages = {",
    ...packages.map(([specifier, name]) => {
      return `  ${JSON.stringify(specifier)}: ${name},`;
    }),
    "};",
    "export default createProduct((specifier) => {",
    "  if (Object.hasOwn(packages, specifier)) return packages[specifier];",
    '  throw new Error("Unexpected product dependency: " + specifier);',
    "});",
  ].join("\n");
}

/** The two modules a page loads the product through, and the script's file. */
type ProductModules = {
  /** The script's name in the built site, which changes with its content. */
  fileName: string;
  /** The product itself, written to the site without passing Rollup. */
  productModule: string;
  /** The small module Rollup bundles into the page. */
  pageModule: string;
};

/** Reads the compiled product and makes the modules pages load it through. */
async function _makeProductModulesFromScript({
  scriptPath,
  bundlesDirectory,
  isMinified,
}: Readonly<{
  scriptPath: string;
  bundlesDirectory: string;
  isMinified: boolean;
}>): Promise<ProductModules> {
  const productModule = await _makeProductModuleFromSource({
    source: await readFile(scriptPath, "utf8"),
    isMinified,
  });
  const hash = createHash("sha256").update(productModule).digest("hex");
  const fileName = `${bundlesDirectory}/product-${hash.slice(0, 8)}.js`;
  return {
    fileName,
    productModule,
    pageModule: _makePageModuleFromProduct({
      productModule,
      productUrl: `/${fileName}`,
    }),
  };
}

/**
 * Resolves `generated/product` and `generated/product.css` imports to the
 * showcase's own compiled Avandar bundle, which is built separately from the
 * Remotion bridge in `src/avandar/generated/`.
 *
 * The script is written to `bundlesDirectory` as its own file and shares the
 * page's React and Remotion. Do not let Rollup bundle it instead: a watched
 * build keeps every module's syntax tree in memory between rebuilds, and the
 * product's many megabytes then exhaust Node's default heap.
 *
 * Used by `makeShowcaseViteConfigFromAppRoot` for watched and one-off builds.
 */
export function createProductBundlePlugin({
  productDirectory,
  bundlesDirectory,
  isMinified,
}: Readonly<{
  productDirectory: string;
  bundlesDirectory: string;
  isMinified: boolean;
}>): Plugin {
  const scriptPath = path.join(productDirectory, "product.js");
  const productUrlPattern = new RegExp(
    `^/${bundlesDirectory}/product-[a-f0-9]{8}\\.js$`,
  );
  return {
    name: "showcase-product-bundle",
    enforce: "pre",
    resolveId: (source) => {
      if (productUrlPattern.test(source)) {
        return { id: source, external: "absolute" };
      }
      const match = /(?:^|\/)generated\/product(?:\.(js|css))?$/.exec(source);
      return match
        ? path.join(productDirectory, `product.${match[1] ?? "js"}`)
        : undefined;
    },
    // A method, not an arrow: `this` is the plugin context.
    async load(id) {
      if (id !== scriptPath) {
        return undefined;
      }
      // Rollup only watches the files it reads itself.
      this.addWatchFile(scriptPath);
      const { fileName, productModule, pageModule } =
        await _makeProductModulesFromScript({
          scriptPath,
          bundlesDirectory,
          isMinified,
        });
      this.emitFile({ type: "asset", fileName, source: productModule });
      return {
        code: pageModule,
        // Pages import the product's exports by name from the default export.
        syntheticNamedExports: true,
      };
    },
  };
}
