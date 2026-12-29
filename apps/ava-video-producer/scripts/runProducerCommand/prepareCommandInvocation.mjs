import { normalizeCommandArguments } from "./normalizeCommandArguments.mjs";
import { parseCommandArguments } from "./parseCommandArguments.mjs";
import { prepareShowcasePortArguments } from "./prepareShowcasePortArguments.mjs";
import { PromptView } from "./PromptView.mjs";
import { runCommandWizard } from "./runCommandWizard.mjs";
import { TerminalSession } from "./TerminalSession.mjs";

/**
 * Returns validated worker arguments, prompting for applicable missing values.
 */
export async function prepareCommandInvocation(input) {
  parseCommandArguments(input);
  const initialArguments =
    input.commandName === "showcase"
      ? await prepareShowcasePortArguments({
          arguments: input.arguments,
          inheritedPort: process.env.PORT,
          confirmAlternatePort: async ({ occupiedPort, availablePort }) => {
            const confirmationTerminal =
              input.interactive === false ? undefined : TerminalSession.open();
            if (!confirmationTerminal)
              throw new Error(
                `Port ${occupiedPort} already has a process running. Run pnpm showcase --port ${availablePort}.`,
              );
            try {
              const answer = await PromptView.choose({
                terminal: confirmationTerminal,
                label: `Port ${occupiedPort} already has a process running. Run the showcase on port ${availablePort}?`,
                choices: ["Yes", "No"],
              });
              return answer === "Yes";
            } finally {
              confirmationTerminal.close();
            }
          },
        })
      : input.arguments;
  const parsed = parseCommandArguments({
    ...input,
    arguments: initialArguments,
  });
  const bareAction = initialArguments.length === (parsed.action ? 1 : 0);
  const needsRequired =
    parsed.positional.length < (parsed.schema.minimum ?? 0) ||
    Object.entries(parsed.schema.flags ?? {}).some(
      ([name, flag]) => flag.required && !parsed.values[name],
    );
  const isBareInventory =
    input.commandName === "motion" &&
    (!parsed.action || parsed.action === "list");
  const hasFields =
    parsed.schema.positional ||
    parsed.schema.actions ||
    Object.keys(parsed.schema.flags ?? {}).length;
  const terminal =
    input.interactive !== false &&
    !isBareInventory &&
    input.commandName !== "showcase" &&
    hasFields &&
    (bareAction || needsRequired)
      ? TerminalSession.open()
      : undefined;
  try {
    const arguments_ = terminal
      ? await runCommandWizard({
          ...input,
          arguments: initialArguments,
          terminal,
          parsed,
          onlyMissing: !bareAction,
        })
      : initialArguments;
    return normalizeCommandArguments({
      ...input,
      parsed: parseCommandArguments({
        ...input,
        arguments: arguments_,
        requireValues: true,
      }),
    });
  } finally {
    terminal?.close();
  }
}
