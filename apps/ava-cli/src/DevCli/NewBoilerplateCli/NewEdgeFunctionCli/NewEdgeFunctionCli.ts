import { runNewEdgeFunction } from "@ava-cli/DevCli/NewBoilerplateCli/NewEdgeFunctionCli/newEdgeFunction";
import { isKebabCase } from "@ava-cli/utils/validators/isKebabCase/isKebabCase";
import { Acclimate } from "@avandar/acclimate";

/** CLI: scaffold a Supabase edge function (replaces `pnpm new:fn`). */
export const NewEdgeFunctionCli = Acclimate.createCli("edge")
  .addPositionalArg({
    name: "functionName",
    required: true,
    description: "Edge function directory name (kebab-case, e.g. healthz).",
    type: "string",
    validator: isKebabCase("Function name must be kebab-case (e.g. healthz)."),
  })
  .action((options: { functionName: string }) => {
    runNewEdgeFunction({
      projectRoot: process.cwd(),
      functionName: options.functionName,
    });
  });
