import { spawn } from "node:child_process";
import * as path from "node:path";
import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { getSupabaseScriptsList } from "@ava-cli/SupabaseCli/SupabaseRunCli/getSupabaseScriptsList";
import { Acclimate } from "@avandar/acclimate";

const PROJECT_ROOT = path.join(process.cwd());

const SUPABASE_SCRIPT_RUNNER_PATH = path.join(
  PROJECT_ROOT,
  "packages",
  "ava-cli",
  "src",
  "SupabaseCli",
  "SupabaseRunCli",
  "supabase-script-runner",
  "main.ts",
);

async function _printScriptsList(): Promise<void> {
  Acclimate.log("\n|white|The following scripts are available:");
  const scriptsList = await getSupabaseScriptsList();
  const scriptsListString = scriptsList
    .map((script: string) => {
      return `- ${script}`;
    })
    .join("\n");

  Acclimate.log(scriptsListString);
}

async function _printUsage(): Promise<void> {
  Acclimate.log(
    "|yellow|Usage:\n\tava supabase run --script <script-name> --query <sql>",
  );
  Acclimate.log(
    "\n\t|yellow|The script file should export a `RowSchema` (z.object) and a `function execute({ rows })`.",
  );
  Acclimate.log(
    "\n\t|yellow|The SQL query results will get passed into the specified script's `execute` function.",
  );
  await _printScriptsList();
}

async function _spawnSupabaseScriptRunner(
  options: Readonly<{ dbLocation: string; sql: string; scriptToRun: string }>,
): Promise<void> {
  const scriptFilePath = path.join(
    PROJECT_ROOT,
    ".ava",
    "scripts",
    `${options.scriptToRun}.ts`,
  );

  // Spawn a child process so `tsx` loads `tsconfig.node.json` for user scripts.
  const child = spawn(
    "npx",
    [
      "tsx",
      "--tsconfig",
      path.join(PROJECT_ROOT, "tsconfig.node.json"),
      SUPABASE_SCRIPT_RUNNER_PATH,
      "--dbLocationType",
      options.dbLocation,
      "--sql",
      options.sql,
      "--absolutePathToScript",
      scriptFilePath,
    ],
    {
      cwd: PROJECT_ROOT,
      stdio: "inherit",
      env: { ...process.env },
    },
  );

  await new Promise<void>((resolve, reject) => {
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Process exited with ${code}`));
      }
    });
  });
}

async function _runSupabaseScriptAction(
  options: Readonly<{
    script?: string;
    sql?: string;
    listScripts?: boolean;
  }>,
): Promise<void> {
  const { script, sql, listScripts } = options;
  if (listScripts) {
    await _printScriptsList();
    return;
  }
  if (!script) {
    await _printUsage();
    Acclimate.log("|red|ERROR: No script name provided.");
    return;
  }
  if (!sql) {
    await _printUsage();
    Acclimate.log("|red|ERROR: No SQL was provided.");
    return;
  }

  const validScripts = await getSupabaseScriptsList();
  const scriptToRun = validScripts.find((candidate: string) => {
    return candidate === script;
  });
  if (!scriptToRun) {
    Acclimate.log(
      "|red|ERROR: Script '$script$' not found in .ava/scripts directory.",
      { script },
    );
    await _printScriptsList();
    return;
  }

  Acclimate.log("|yellow|Running script: $scriptName$", {
    scriptName: scriptToRun,
  });
  // The runner only connects without SSL to a database typed `local`.
  const dbLocation = AvaEnv.isLocal() ? "local" : AvaEnv.getLoadedEnvName();
  AvaEnv.requireVar("SUPABASE_POSTGRES_URL");
  Acclimate.log("|yellow|Using $envFile$ ($dbLocation$)", {
    envFile: AvaEnv.getLoadedEnvFile(),
    dbLocation,
  });

  await _spawnSupabaseScriptRunner({ dbLocation, sql, scriptToRun });
}

/** A CLI for running an abitrary .ts file with a Supabase Admin Client */
export const SupabaseRunCli = Acclimate.createCli("run")
  .description("Run an arbitrary .ts function with a Supabase Admin Client")
  .addOption({
    name: "--script",
    aliases: ["-s"],
    description: "The script file name to run",
    required: false,
    type: "string",
  })
  .addOption({
    name: "--list-scripts",
    aliases: ["-l"],
    description: "The name of the script to run",
    required: false,
    type: "boolean",
  })
  .addOption({
    name: "--sql",
    aliases: ["-q"],
    description: "The SQL query to run",
    required: false,
    type: "string",
  })
  .action(_runSupabaseScriptAction);
