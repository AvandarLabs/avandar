import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { Acclimate } from "@avandar/acclimate";
import { template } from "@avandar/utils";

const EDGE_TEMPLATES_DIR = "scripts/edge-functions/newEdgeFunction/templates";

/**
 * Converts a kebab-case or snake_case string to camelCase.
 * Use it, for example, to derive a template variable name from an edge function
 * name.
 */
export function toCamelCase(str: string): string {
  return str
    .split(/[-_]/)
    .map((word, index) => {
      if (index === 0) {
        return word.toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join("");
}

/**
 * Converts a kebab-case or snake_case string to PascalCase.
 * Use it, for example, to derive an API type name from an edge function name.
 */
export function toPascalCase(str: string): string {
  return str
    .split(/[-_]/)
    .map((word) => {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join("");
}

/**
 * Returns edge function template content with function-name placeholders
 * filled.
 * Use it, for example, to prepare scaffolded routes for a new named function.
 */
export function replaceTemplateVariables(
  content: string,
  functionName: string,
): string {
  const camelCaseName = toCamelCase(functionName);
  const pascalCaseName = toPascalCase(functionName);
  return template(content).parse({
    FUNCTION_NAME: functionName,
    FUNCTION_NAME_CAMEL_CASE: camelCaseName,
    FUNCTION_NAME_PASCAL_CASE: pascalCaseName,
  });
}

/**
 * Appends `./supabase/functions/<name>` to root `deno.json` workspace.
 *
 * @returns Whether a new entry was written.
 */
export function updateRootDenoWorkspace(options: {
  denoJSONPath: string;
  functionName: string;
}): boolean {
  const workspaceEntry = `./supabase/functions/${options.functionName}`;
  const content = fs.readFileSync(options.denoJSONPath, "utf-8");
  const data = JSON.parse(content) as { workspace?: string[] };

  if (!data.workspace) {
    throw new Error("deno.json is missing a workspace array");
  }

  if (data.workspace.includes(workspaceEntry)) {
    Acclimate.log(
      `|yellow|ℹ️ Root deno.json already lists ${workspaceEntry} in workspace`,
    );
    return false;
  }

  data.workspace.push(workspaceEntry);

  fs.writeFileSync(
    options.denoJSONPath,
    `${JSON.stringify(data, undefined, 2)}\n`,
    "utf-8",
  );
  return true;
}

/**
 * Registers a new edge function API in the combined HTTP API type.
 * Use it, for example, after scaffolding routes so typed HTTP callers can
 * access them.
 */
export function updateHTTPAPITypes(options: {
  httpAPITypesPath: string;
  functionName: string;
}): void {
  const pascalCaseName = toPascalCase(options.functionName);
  const apiTypeName = `${pascalCaseName}API`;
  const importPath = `@sbfn/${options.functionName}/${options.functionName}.routes.types`;

  let content = fs.readFileSync(options.httpAPITypesPath, "utf-8");

  const importStatement = `import type { ${apiTypeName} } from "${importPath}";`;
  const lastImportIndex = content.lastIndexOf("import type");
  if (lastImportIndex === -1) {
    throw new Error("Could not find import statements in http-api.types.ts");
  }

  const afterLastImport = content.indexOf("\n", lastImportIndex);
  const insertPosition = afterLastImport + 1;
  content =
    content.slice(0, insertPosition) +
    importStatement +
    "\n" +
    content.slice(insertPosition);

  const fullAPIRegex = /(type FullAPI = )(.*?)(;)/s;
  if (!fullAPIRegex.test(content)) {
    throw new Error(
      "Could not find FullAPI type definition in http-api.types.ts",
    );
  }

  content = content.replace(fullAPIRegex, `$1${apiTypeName} & $2$3`);

  fs.writeFileSync(options.httpAPITypesPath, content, "utf-8");
}

type WriteTemplatesOptions = Readonly<{
  projectRoot: string;
  functionName: string;
}>;

/**
 * Creates edge function source and configuration files from repository
 * templates.
 * Use it, for example, to scaffold a new named function in a project.
 */
export function writeEdgeFunctionTemplateFiles(
  options: WriteTemplatesOptions,
): void {
  const templatesDir = path.join(
    options.projectRoot,
    ...EDGE_TEMPLATES_DIR.split("/"),
  );

  const functionDir = path.join(
    options.projectRoot,
    "supabase",
    "functions",
    options.functionName,
  );

  const templates: ReadonlyArray<{
    templateFile: string;
    output: string;
  }> = [
    { templateFile: "index.ts.template.txt", output: "index.ts" },
    {
      templateFile: "routes.ts.template.txt",
      output: `${options.functionName}.routes.ts`,
    },
    {
      templateFile: "routes.types.ts.template.txt",
      output: `${options.functionName}.routes.types.ts`,
    },
    { templateFile: "deno.json.template.txt", output: "deno.json" },
    { templateFile: "npmrc.template.txt", output: ".npmrc" },
  ];

  templates.forEach(({ templateFile, output }) => {
    const templatePath = path.join(templatesDir, templateFile);
    const outputPath = path.join(functionDir, output);

    if (!fs.existsSync(templatePath)) {
      throw new Error(`Template file not found: ${templatePath}`);
    }

    const raw = fs.readFileSync(templatePath, "utf-8");
    const processed = replaceTemplateVariables(raw, options.functionName);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, processed, "utf-8");
    const rel = path.relative(options.projectRoot, outputPath);
    Acclimate.log(`|green|✅ Wrote ${rel}`);
  });
}

/**
 * Runs the repo's formatter for this file's language: Prettier owns SQL,
 * oxfmt owns everything else.
 *
 * oxfmt needs `--ignore-path .oxfmtignore`; left to its defaults it reads
 * `.prettierignore`, which is now `*`, and would format nothing.
 */
export function formatGeneratedFile(options: {
  projectRoot: string;
  filePath: string;
}): void {
  const formatter = options.filePath.endsWith(".sql")
    ? `pnpm exec prettier --write "${options.filePath}"`
    : `pnpm exec oxfmt --ignore-path .oxfmtignore "${options.filePath}"`;
  execSync(formatter, {
    cwd: options.projectRoot,
    stdio: "pipe",
  });
}

type RunNewEdgeFunctionOptions = Readonly<{
  projectRoot: string;
  functionName: string;
}>;

/**
 * Reports whether a trimmed line has TOML table-header delimiters.
 * Used by `setEdgeFunctionVerifyJWTInConfigTOML` to bound the target function
 * section.
 */
function _isTOMLSectionHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("[") && trimmed.endsWith("]");
}

function _upsertVerifyJwtLineInSection(
  options: Readonly<{
    lines: string[];
    sectionStart: number;
    sectionEnd: number;
  }>,
): void {
  const { lines, sectionStart, sectionEnd } = options;
  const sectionBody = lines.slice(sectionStart + 1, sectionEnd);
  const verifyJWTRelativeIndex = sectionBody.findIndex((line) => {
    return /^\s*verify_jwt\s*=/.test(line);
  });
  if (verifyJWTRelativeIndex !== -1) {
    const verifyJWTLineIndex = sectionStart + 1 + verifyJWTRelativeIndex;
    lines[verifyJWTLineIndex] = lines[verifyJWTLineIndex]!.replace(
      /verify_jwt\s*=\s*\S+/,
      "verify_jwt = false",
    );
    return;
  }

  const enabledRelativeIndex = sectionBody.findIndex((line) => {
    return /^\s*enabled\s*=/.test(line);
  });
  const insertAt =
    enabledRelativeIndex === -1
      ? sectionStart + 1
      : sectionStart + 1 + enabledRelativeIndex + 1;
  lines.splice(insertAt, 0, "verify_jwt = false");
}

/**
 * Sets `verify_jwt = false` under `[functions.<functionName>]` in
 * `supabase/config.toml`.
 *
 * The Supabase CLI defaults new functions to `verify_jwt = true`; we rely on
 * MiniServer `authMiddleware` instead (same as other repo functions).
 *
 * @param options.configTomlPath Absolute path to `supabase/config.toml`.
 * @param options.functionName Kebab-case function directory name.
 */
export function setEdgeFunctionVerifyJWTInConfigTOML(options: {
  configTomlPath: string;
  functionName: string;
}): void {
  const { configTomlPath, functionName } = options;
  const content = fs.readFileSync(configTomlPath, "utf-8");
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  const header = `[functions.${functionName}]`;
  const sectionStart = lines.findIndex((line) => {
    return line.trim() === header;
  });

  if (sectionStart === -1) {
    throw new Error(
      `Could not find ${header} in ${configTomlPath}. ` +
        "Did supabase functions new update config.toml?",
    );
  }

  const nextSectionRelativeIndex = lines
    .slice(sectionStart + 1)
    .findIndex(_isTOMLSectionHeaderLine);
  const sectionEnd =
    nextSectionRelativeIndex === -1
      ? lines.length
      : sectionStart + 1 + nextSectionRelativeIndex;

  _upsertVerifyJwtLineInSection({ lines, sectionStart, sectionEnd });

  const endsWithNewline = /\r?\n$/.test(content);
  const out = lines.join(eol);
  fs.writeFileSync(
    configTomlPath,
    endsWithNewline ? `${out}${eol}` : out,
    "utf-8",
  );
}

function _registerEdgeFunctionRepoConfigs(
  options: RunNewEdgeFunctionOptions,
): void {
  const { projectRoot, functionName } = options;
  const rootDenoJSONPath = path.join(projectRoot, "deno.json");
  const didAddWorkspace = updateRootDenoWorkspace({
    denoJSONPath: rootDenoJSONPath,
    functionName,
  });
  if (didAddWorkspace) {
    Acclimate.log(
      `|green|✅ Added ./supabase/functions/${functionName} to deno.json workspace|`,
    );
  }

  const httpAPITypesPath = path.join(
    projectRoot,
    "src",
    "types",
    "http-api.types.ts",
  );
  updateHTTPAPITypes({ httpAPITypesPath, functionName });
  formatGeneratedFile({ projectRoot, filePath: httpAPITypesPath });
  formatGeneratedFile({ projectRoot, filePath: rootDenoJSONPath });
  Acclimate.log(
    `|green|✅ Registered ${toPascalCase(functionName)}API in http-api.types.ts|`,
  );
}

/**
 * Runs the full new edge function workflow (Supabase CLI + templates +
 * repo config updates).
 */
export function runNewEdgeFunction(options: RunNewEdgeFunctionOptions): void {
  const { projectRoot, functionName } = options;
  Acclimate.log(`|cyan|📦 Creating edge function ${functionName}|`);

  try {
    execSync(`supabase functions new ${functionName}`, {
      cwd: projectRoot,
      stdio: "inherit",
    });
  } catch {
    Acclimate.log("|red|❌ supabase functions new failed|");
    throw new Error("supabase CLI failed");
  }

  const configTomlPath = path.join(projectRoot, "supabase", "config.toml");
  setEdgeFunctionVerifyJWTInConfigTOML({ configTomlPath, functionName });
  Acclimate.log(
    "|green|✅ Set verify_jwt = false for " +
      `[functions.${functionName}] in supabase/config.toml|`,
  );

  Acclimate.log("|cyan|📝 Applying MiniServer templates…|");
  writeEdgeFunctionTemplateFiles({ projectRoot, functionName });
  _registerEdgeFunctionRepoConfigs(options);
  Acclimate.log(`|green|🎉 Edge function ${functionName} is ready.|`);
}
