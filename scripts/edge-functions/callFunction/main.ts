import { Argument, Command } from "commander";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "seed/SeedData";
import { z } from "zod";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { AuthClient } from "@/clients/AuthClient/AuthClient";

const httpMethodChoices = [
  "get",
  "post",
  "put",
  "delete",
  "GET",
  "POST",
  "PUT",
  "DELETE",
] as const;

type HTTPMethod = "GET" | "POST" | "PUT" | "DELETE";
const HTTPMethod = z
  .enum(httpMethodChoices)
  .default("post")
  .transform((s): HTTPMethod => {
    return s.toUpperCase() as HTTPMethod;
  });

function _buildCliProgram(): Command {
  const program = new Command();
  program
    .argument("<function-name>", "The name of the Supabase function to call")
    .addArgument(
      new Argument("[method-name]", "The HTTP method to use")
        .default("post")
        .choices(httpMethodChoices),
    )
    .option("-u, --user [user]", "Specify user email", TEST_USER_EMAIL)
    .option(
      "-p, --password [password]",
      "Specify user password",
      TEST_USER_PASSWORD,
    )
    .option(
      "-b, --body [params...]",
      "Specify params as a space-separated list of key=value pairs. E.g. --body name=John age=30",
    )
    .option(
      "-q, --query [params...]",
      "Specify query search params as a space-separated list of key=value pairs. E.g. --query name=John age=30",
    )
    .showHelpAfterError()
    .parse(process.argv);
  return program;
}

function _parseKeyValueParams(
  options: Readonly<{
    params: readonly string[] | undefined;
    label: string;
    program: Command;
  }>,
): Record<string, string> {
  const { params, label, program } = options;
  const parsed: Record<string, string> = {};
  (params ?? []).forEach((param) => {
    const [key, value] = param.split("=");
    if (!key || !value) {
      console.error(
        `\n❌ Error: Invalid ${label} param format. All params must be in the form \`key=value\``,
      );
      program.help();
      return;
    }
    parsed[key] = value;
  });
  return parsed;
}

function _logInvocationSummary(options: {
  functionName: string;
  bodyParams: Record<string, string>;
  queryParams: Record<string, string>;
}): void {
  const { functionName, bodyParams, queryParams } = options;
  const isBodyEmpty = Object.keys(bodyParams).length === 0;
  const isQueryEmpty = Object.keys(queryParams).length === 0;
  if (isBodyEmpty && isQueryEmpty) {
    console.log(`\n📞 Calling function "${functionName}" with no arguments`);
  } else if (isBodyEmpty) {
    console.log(
      `\n📞 Calling function "${functionName}" with query params:\n\t`,
      queryParams,
    );
  } else if (isQueryEmpty) {
    console.log(
      `\n📞 Calling function "${functionName}" with body:\n\t`,
      bodyParams,
    );
  } else {
    console.log(
      `\n📞 Calling function "${functionName}" with body:\n\t`,
      bodyParams,
      "and query params:\n\t",
      queryParams,
    );
  }
}

async function _reportInvokeError(error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  console.error("\n❌ Error invoking function:", message);
  if (
    typeof error === "object" &&
    error !== null &&
    "context" in error &&
    error.context
  ) {
    try {
      const errorBody = await (
        error.context as { json: () => Promise<unknown> }
      ).json();
      console.error("\x1b[31mError context:\x1b[0m", errorBody);
    } catch {
      console.error(error);
    }
  }
}

type InvokeEdgeFunctionOptions = {
  functionName: string;
  methodName: string | undefined;
  bodyParams: Record<string, string>;
  queryParams: Record<string, string>;
};

async function _invokeEdgeFunction(
  options: InvokeEdgeFunctionOptions,
): Promise<void> {
  const { functionName, methodName, bodyParams, queryParams } = options;
  const isBodyEmpty = Object.keys(bodyParams).length === 0;
  const queryString = Object.entries(queryParams)
    .map(([key, value]) => {
      return `${key}=${encodeURIComponent(value)}`;
    })
    .join("&");
  const parsedMethod = HTTPMethod.parse(methodName);
  const { data, error } = await AvaSupabase.db().functions.invoke(
    `${functionName}?${queryString}`,
    {
      body: isBodyEmpty
        ? parsedMethod === "GET"
          ? undefined
          : JSON.stringify({})
        : bodyParams,
      method: parsedMethod,
    },
  );
  if (error) {
    await _reportInvokeError(error);
    return;
  }
  console.log("\n✅ Success! Response:\n", data);
}

/**
 * This script invokes a Supabase Edge Function with a dynamic payload.
 *
 * It uses `commander` to parse command-line arguments:
 * - The first argument is the function name.
 * - All subsequent arguments are treated as key-value pairs for the body.
 *
 * @example
 * pnpm functions:call my-func --name "John" --age 30 --isMember
 */
async function main(): Promise<void> {
  const program = _buildCliProgram();
  const [functionName, methodName] = program.args;
  if (!functionName) {
    console.error("\n❌ Error: Function name is required.");
    program.help();
    return;
  }

  type CallFunctionCliOptions = {
    body?: string[];
    query?: string[];
    user: string;
    password: string;
  };

  const options = program.opts<CallFunctionCliOptions>();
  const bodyParams = _parseKeyValueParams({
    params: options.body,
    label: "body",
    program,
  });
  const queryParams = _parseKeyValueParams({
    params: options.query,
    label: "query",
    program,
  });
  _logInvocationSummary({ functionName, bodyParams, queryParams });

  const isBodyEmpty = Object.keys(bodyParams).length === 0;
  if ((methodName === "get" || methodName === "GET") && !isBodyEmpty) {
    console.error(
      "\n❌ Error: GET/HEAD requests cannot have a body. Please provide query params instead with --query.",
    );
    return;
  }

  await AuthClient.signIn({ email: options.user, password: options.password });
  console.log(`\n✅ Signed in successfully as ${options.user}`);

  await _invokeEdgeFunction({
    functionName,
    methodName,
    bodyParams,
    queryParams,
  });
}

main();
