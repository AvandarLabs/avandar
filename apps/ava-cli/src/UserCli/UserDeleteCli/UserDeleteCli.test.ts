import { USER_COMMAND_HELP_SPECS, UserCli } from "@ava-cli/UserCli/UserCli";
import { parseUserDeleteTarget } from "@ava-cli/UserCli/UserDeleteCli/UserDeleteCli";
import { CommandHelp } from "@ava-cli/utils/CommandHelp/CommandHelp";
import { Acclimate } from "@avandar/acclimate";
import { describe, expect, it, vi } from "vitest";

const USER_ID = "33333333-3333-4333-8333-333333333333";

describe("parseUserDeleteTarget", () => {
  it("targets a user by email", () => {
    expect(parseUserDeleteTarget({ email: "someone@example.com" })).toEqual({
      kind: "email",
      email: "someone@example.com",
    });
  });

  it("targets a user by id", () => {
    expect(parseUserDeleteTarget({ id: USER_ID })).toEqual({
      kind: "id",
      id: USER_ID,
    });
  });

  it("refuses both --email and --id", () => {
    expect(() => {
      return parseUserDeleteTarget({
        email: "someone@example.com",
        id: USER_ID,
      });
    }).toThrow("Pass exactly one of --email and --id.");
  });

  it("refuses neither --email nor --id", () => {
    expect(() => {
      return parseUserDeleteTarget({});
    }).toThrow("Pass exactly one of --email and --id.");
  });

  it("refuses an id that is not a UUID", () => {
    expect(() => {
      return parseUserDeleteTarget({ id: "not-a-uuid" });
    }).toThrow("is not a user id");
  });
});

describe("ava user delete flags", () => {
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
