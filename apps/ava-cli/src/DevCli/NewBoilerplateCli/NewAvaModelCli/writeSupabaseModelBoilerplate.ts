import * as path from "node:path";
import { TEMPLATES_DIR } from "@ava-cli/DevCli/NewBoilerplateCli/NewAvaModelCli/constants";
import { writeFileFromTemplate } from "@ava-cli/utils/writeFileFromTemplate/writeFileFromTemplate";
import { Acclimate } from "@avandar/acclimate";

type WriteSupabaseModelOptions = Readonly<{
  modelName: string;
  modelsDirRelative: string;
  clientsDir: string;
  modelPathFromModelsRoot: string;
  addModule: boolean;
  templateParams: {
    MODEL_NAME: string;
    TABLE_NAME: string;
    MODEL_PATH_FROM_MODELS_ROOT: string;
  };
}>;

type ModelTemplateSpec = Readonly<{
  templateFileName: string;
  outputDir: string;
  outputFileName: string;
}>;

type BuildSupabaseModelFileSpecsOptions = {
  modelName: string;
  outputDir: string;
  clientsDir: string;
  addModule: boolean;
};

function _buildSupabaseModelFileSpecs(
  options: Readonly<BuildSupabaseModelFileSpecsOptions>,
): readonly ModelTemplateSpec[] {
  const { modelName, outputDir, clientsDir, addModule } = options;
  const baseSpecs: ModelTemplateSpec[] = [
    {
      templateFileName: addModule
        ? "SupabaseModel.main.withModule.ts.template"
        : "SupabaseModel.main.ts.template",
      outputDir,
      outputFileName: `${modelName}.ts`,
    },
    {
      templateFileName: "SupabaseModel.types.ts.template",
      outputDir,
      outputFileName: `${modelName}.types.ts`,
    },
    {
      templateFileName: "SupabaseModelParsers.ts.template",
      outputDir,
      outputFileName: `${modelName}Parsers.ts`,
    },
    {
      templateFileName: "SupabaseModelClient.ts.template",
      outputDir: clientsDir,
      outputFileName: `${modelName}Client.ts`,
    },
  ];
  if (!addModule) {
    return baseSpecs;
  }
  return [
    ...baseSpecs,
    {
      templateFileName: "ModelModule.ts.template",
      outputDir,
      outputFileName: `${modelName}Module.ts`,
    },
  ];
}

/**
 * Creates model types, parsers, and a client stub for a Supabase table.
 * Use it, for example, when scaffolding a database-backed model.
 */
export function writeSupabaseModelBoilerplate(
  options: WriteSupabaseModelOptions,
): void {
  const {
    modelName,
    modelsDirRelative,
    clientsDir,
    addModule,
    templateParams,
  } = options;
  const outputDir = path.posix.join(modelsDirRelative, modelName);
  const files = _buildSupabaseModelFileSpecs({
    modelName,
    outputDir,
    clientsDir,
    addModule,
  });

  files.forEach((fileSpec) => {
    writeFileFromTemplate({
      templateDir: TEMPLATES_DIR,
      params: templateParams,
      ...fileSpec,
    });
  });

  Acclimate.log(
    `|green|📦 Created Supabase model at shared/models/${templateParams.MODEL_PATH_FROM_MODELS_ROOT}/`,
  );
  Acclimate.log(
    `|green|📄 Created client: ${clientsDir}/${modelName}Client.ts`,
  );
}
