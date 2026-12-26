import { describe, expect, it } from "vitest";
import { splitSqlStatements } from "./splitSqlStatements";

describe("splitSqlStatements", () => {
  it("drops line and block comments", () => {
    expect(
      splitSqlStatements("/* a; */\n-- b;\ncreate table t (id int); -- c;"),
    ).toEqual(["create table t (id int)"]);
  });

  it("keeps a semicolon inside a string literal", () => {
    expect(splitSqlStatements("select 'a;b'; select 2")).toEqual([
      "select 'a;b'",
      "select 2",
    ]);
  });

  it("keeps the semicolons of a dollar-quoted function body", () => {
    const body = "create function f() as $body$ a; b; $body$";

    expect(splitSqlStatements(`${body};`)).toEqual([body]);
  });
});
