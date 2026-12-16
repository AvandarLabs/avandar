import { USER_COMMAND_HELP_SPECS, UserCli } from "@ava-cli/UserCli/UserCli";
import { CommandHelp } from "@ava-cli/utils/CommandHelp/CommandHelp";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("ava user delete flags", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("refuses a misspelled --dry-run instead of running a deletion", () => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const rootCli = Acclimate.createCli("ava")
      .addGlobalOption({
        name: "--env",
        description: "Env file to load.",
        required: false,
        defaultValue: "development",
        type: "string",
      })
      .addCommand("user", UserCli);

    const outcome = CommandHelp.processArgv({
      argv: ["user", "delete", "--email", "someone@example.com", "--dryrun"],
      specs: USER_COMMAND_HELP_SPECS,
      rootCli,
    });

    expect(outcome).toBe("refusedFlag");
  });
});
