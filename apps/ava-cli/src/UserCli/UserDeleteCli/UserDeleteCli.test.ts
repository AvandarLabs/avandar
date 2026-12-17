import { parseUserDeleteTarget } from "@ava-cli/UserCli/UserDeleteCli/UserDeleteCli";
import { describe, expect, it } from "vitest";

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
