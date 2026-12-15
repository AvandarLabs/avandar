import * as fs from "node:fs";
import * as path from "node:path";
import {
  EDGE_FUNCTION_DENO_TEMPLATE_PATH,
  PACKAGES_DIR,
  TEMPLATES_DIR,
  TSCONFIG_APP_PATH,
  VSCODE_SETTINGS_PATH,
} from "@ava-cli/DevCli/NewBoilerplateCli/NewPackageCli/constants";
import { writeFileFromTemplate } from "@ava-cli/utils/writeFileFromTemplate/writeFileFromTemplate";
import { Acclimate } from "@avandar/acclimate";

/** Public type for package type. */
export type PackageType = "shared" | "web" | "node";

const PROJECT_ROOT = process.cwd();
const TSCONFIG_PATH = "tsconfig.base.json";
const DENO_JSON_PATH = "deno.json";
const VITE_CONFIG_PATH = "vite.config.ts";

type PackageTemplateSpec = Readonly<{
  templateFileName: string;
  outputDir: string;
  outputFileName: string;
}>;

function _buildPackageTemplateSpecs(
  options: Readonly<{ outputDir: string; packageType: PackageType }>,
): readonly PackageTemplateSpec[] {
  const { outputDir, packageType } = options;
  const srcDir = `${outputDir}/src`;
  return [
    {
      templateFileName: `package.json.${packageType}.template`,
      outputDir,
      outputFileName: "package.json",
    },
    {
      templateFileName: `tsconfig.${packageType}.json.template`,
      outputDir,
      outputFileName: "tsconfig.json",
    },
    {
      templateFileName: `vitest.${packageType}.config.template`,
      outputDir,
      outputFileName: "vitest.config.ts",
    },
    {
      templateFileName: "helloWorld.ts.template",
      outputDir: srcDir,
      outputFileName: "helloWorld.ts",
    },
    {
      templateFileName: "index.ts.template",
      outputDir: srcDir,
      outputFileName: "index.ts",
    },
  ];
}

function _writePackageTemplates(
  options: Readonly<{
    outputDir: string;
    packageName: string;
    packageType: PackageType;
  }>,
): void {
  const { outputDir, packageName, packageType } = options;
  const templateParams = {
    PACKAGE_NAME: packageName,
    PACKAGE_TYPE: packageType,
  };
  _buildPackageTemplateSpecs({ outputDir, packageType }).forEach((fileSpec) => {
    writeFileFromTemplate({
      templateDir: TEMPLATES_DIR,
      params: templateParams,
      ...fileSpec,
    });
  });
}

type RegisterSharedPackageDenoConfigOptions = {
  alias: string;
  packageImportName: string;
  pkgSrcDir: string;
  packageDir: string;
};

function _registerSharedPackageDenoConfig(
  options: Readonly<RegisterSharedPackageDenoConfigOptions>,
): void {
  const { alias, packageImportName, pkgSrcDir, packageDir } = options;
  // Two Deno mappings per package: `@name/` resolves internal deep imports,
  // and `@avandar/name` resolves the published package name.
  _addDenoImportAlias({ alias: `${alias}/`, aliasTarget: `./${pkgSrcDir}/` });
  _addDenoImportAlias({
    alias: packageImportName,
    aliasTarget: `./${pkgSrcDir}/index.ts`,
  });
  _addDenoWorkspaceEntry(packageDir);
  _addEdgeFunctionTemplateImportAlias({
    alias: `${alias}/`,
    aliasTarget: `../../../${pkgSrcDir}/`,
  });
  _addEdgeFunctionTemplateImportAlias({
    alias: packageImportName,
    aliasTarget: `../../../${pkgSrcDir}/index.ts`,
  });
  _addVscodeDenoEnablePath(packageDir);
}

function _registerNewPackageTsconfigBasePaths(options: {
  barrelAlias: string;
  pkgSrcDir: string;
}): void {
  const filePath = path.join(PROJECT_ROOT, TSCONFIG_PATH);
  const raw = fs.readFileSync(filePath, "utf8");
  const config = JSON.parse(raw) as {
    compilerOptions: {
      paths: Record<string, string[]>;
    };
  };

  const { paths } = config.compilerOptions;
  const wildcardAlias = `${options.barrelAlias}/*`;
  let didChange = false;

  if (paths[options.barrelAlias]) {
    Acclimate.log(
      `|yellow|⚠️ tsconfig.base.json already has alias "${options.barrelAlias}", skipping.|`,
    );
  } else {
    paths[options.barrelAlias] = [`./${options.pkgSrcDir}/index.ts`];
    didChange = true;
  }

  if (paths[wildcardAlias]) {
    Acclimate.log(
      `|yellow|⚠️ tsconfig.base.json already has alias "${wildcardAlias}", skipping.|`,
    );
  } else {
    paths[wildcardAlias] = [`./${options.pkgSrcDir}/*`];
    didChange = true;
  }

  if (!didChange) {
    return;
  }

  fs.writeFileSync(
    filePath,
    JSON.stringify(config, undefined, 2) + "\n",
    "utf8",
  );
}

function _addTsconfigAppInclude(packageSrcDir: string): void {
  const filePath = path.join(PROJECT_ROOT, TSCONFIG_APP_PATH);

  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const config = JSON.parse(raw) as {
    include: string[];
  };

  if (config.include.includes(packageSrcDir)) {
    Acclimate.log(
      `|yellow|⚠️ tsconfig.app.json already has "${packageSrcDir}" in include, skipping.|`,
    );
    return;
  }

  config.include.push(packageSrcDir);

  fs.writeFileSync(
    filePath,
    JSON.stringify(config, undefined, 2) + "\n",
    "utf8",
  );
}

function _addDenoImportAlias(options: {
  alias: string;
  aliasTarget: string;
}): void {
  const filePath = path.join(PROJECT_ROOT, DENO_JSON_PATH);

  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const config = JSON.parse(raw) as {
    imports: Record<string, string>;
  };

  if (config.imports[options.alias]) {
    Acclimate.log(
      `|yellow|⚠️ deno.json already has alias "${options.alias}", skipping.|`,
    );
    return;
  }

  config.imports[options.alias] = options.aliasTarget;
  fs.writeFileSync(
    filePath,
    JSON.stringify(config, undefined, 2) + "\n",
    "utf8",
  );
}

function _addDenoWorkspaceEntry(packageDir: string): void {
  const filePath = path.join(PROJECT_ROOT, DENO_JSON_PATH);

  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const config = JSON.parse(raw) as {
    workspace: string[];
  };

  if (config.workspace.includes(packageDir)) {
    Acclimate.log(
      `|yellow|⚠️ deno.json workspace already has "${packageDir}", skipping.|`,
    );
    return;
  }

  let lastPackageIndex = -1;
  config.workspace.forEach((entry, index) => {
    if (entry.startsWith("./packages/")) {
      lastPackageIndex = index;
    }
  });

  const insertIndex = lastPackageIndex + 1;
  config.workspace.splice(insertIndex, 0, packageDir);

  fs.writeFileSync(
    filePath,
    JSON.stringify(config, undefined, 2) + "\n",
    "utf8",
  );
}

function _addVscodeDenoEnablePath(packageDir: string): void {
  const filePath = path.join(PROJECT_ROOT, VSCODE_SETTINGS_PATH);

  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const config = JSON.parse(raw) as {
    "deno.enablePaths": string[];
  };

  const paths = config["deno.enablePaths"];

  if (paths.includes(packageDir)) {
    Acclimate.log(
      `|yellow|⚠️ .vscode/settings.json already has "${packageDir}" in deno.enablePaths, skipping.|`,
    );
    return;
  }

  paths.push(packageDir);

  fs.writeFileSync(
    filePath,
    JSON.stringify(config, undefined, 2) + "\n",
    "utf8",
  );
}

function _addEdgeFunctionTemplateImportAlias(options: {
  alias: string;
  aliasTarget: string;
}): void {
  const filePath = path.join(PROJECT_ROOT, EDGE_FUNCTION_DENO_TEMPLATE_PATH);

  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  const config = JSON.parse(raw) as {
    imports: Record<string, string>;
  };

  if (config.imports[options.alias]) {
    Acclimate.log(
      `|yellow|⚠️ deno.json.template.txt already has alias "${options.alias}", skipping.|`,
    );
    return;
  }

  config.imports[options.alias] = options.aliasTarget;
  fs.writeFileSync(
    filePath,
    JSON.stringify(config, undefined, 2) + "\n",
    "utf8",
  );
}

function _addViteConfigAlias(options: {
  alias: string;
  aliasTarget: string;
}): void {
  const filePath = path.join(PROJECT_ROOT, VITE_CONFIG_PATH);

  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, "utf8");

  if (content.includes(`"${options.alias}"`)) {
    Acclimate.log(
      `|yellow|⚠️ vite.config.ts already has alias "${options.alias}", skipping.|`,
    );
    return;
  }

  const lines = content.split("\n");
  let lastPkgAliasIndex = -1;
  lines.forEach((line, index) => {
    if (line.includes('"/packages/')) {
      lastPkgAliasIndex = index;
    }
  });

  if (lastPkgAliasIndex === -1) {
    Acclimate.log(
      "|yellow|⚠️ Could not find package aliases in vite.config.ts, skipping.|",
    );
    return;
  }

  const newLine = `        "${options.alias}": ` + `"${options.aliasTarget}",`;
  lines.splice(lastPkgAliasIndex + 1, 0, newLine);

  fs.writeFileSync(filePath, lines.join("\n"), "utf8");
}

/**
 * Writes all boilerplate files for a new workspace package and registers
 * path aliases (barrel `@name` and `@name/*`). Deno integration applies only
 * to `shared` packages.
 */
export function writeNewPackageBoilerplate(options: {
  packageName: string;
  packageType: PackageType;
}): void {
  const { packageName, packageType } = options;
  const outputDir = `${PACKAGES_DIR}/${packageType}/${packageName}`;
  _writePackageTemplates({ outputDir, packageName, packageType });

  const alias = `@${packageName}`;
  const packageImportName = `@avandar/${packageName}`;
  const pkgSrcDir = `packages/${packageType}/${packageName}/src`;
  const packageDir = `./packages/${packageType}/${packageName}`;

  _registerNewPackageTsconfigBasePaths({ barrelAlias: alias, pkgSrcDir });
  _addTsconfigAppInclude(`./${pkgSrcDir}`);

  if (packageType === "shared") {
    _registerSharedPackageDenoConfig({
      alias,
      packageImportName,
      pkgSrcDir,
      packageDir,
    });
  }

  if (packageType === "shared" || packageType === "web") {
    _addViteConfigAlias({ alias, aliasTarget: `/${pkgSrcDir}` });
  }

  Acclimate.log(`|green|📦 Created package in: ${outputDir}|`);
  Acclimate.log(`|green|✅ Registered alias: ${alias}|`);
  Acclimate.log("|cyan|💡 Run `pnpm install` to link the new package.|");
}
