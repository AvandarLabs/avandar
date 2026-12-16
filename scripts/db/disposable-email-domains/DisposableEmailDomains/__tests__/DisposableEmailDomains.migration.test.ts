import { describe, expect, it } from "vitest";
import { DisposableEmailDomains } from "../DisposableEmailDomains";
import { makeDomains } from "./DisposableEmailDomains.fixtures";

describe("DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta", () => {
  it("returns undefined when the delta is empty", () => {
    const migrationSql =
      DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta({
        addedDomains: [],
        removedDomains: [],
      });

    expect(migrationSql).toBeUndefined();
  });

  it("inserts added domains idempotently", () => {
    const migrationSql =
      DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta({
        addedDomains: ["a.example", "b.example"],
        removedDomains: [],
      });

    expect(migrationSql).toContain(
      [
        "insert into private.disposable_email_domains (domain)",
        "values",
        "  ('a.example'),",
        "  ('b.example')",
        "on conflict (domain) do nothing;",
      ].join("\n"),
    );
  });

  it("deletes removed domains", () => {
    const migrationSql =
      DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta({
        addedDomains: [],
        removedDomains: ["c.example"],
      });

    expect(migrationSql).toContain(
      [
        "delete from private.disposable_email_domains",
        "where domain in (",
        "  'c.example'",
        ");",
      ].join("\n"),
    );
  });

  it("splits a large insert into statements of at most 1000 rows", () => {
    const migrationSql =
      DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta({
        addedDomains: makeDomains({ prefix: "d", count: 2500 }),
        removedDomains: [],
      });

    // Counts the value rows in each insert, so every statement is checked.
    const insertRowCounts = (migrationSql ?? "")
      .split("insert into ")
      .slice(1)
      .map((statement) => {
        return statement.split("\n").filter((line) => {
          return line.startsWith("  ('");
        }).length;
      });
    expect(insertRowCounts).toEqual([1000, 1000, 500]);
  });

  it("rejects an added domain outside the plain-domain pattern", () => {
    expect(() => {
      return DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta({
        addedDomains: ["a'b.example"],
        removedDomains: [],
      });
    }).toThrow("a'b.example");
  });

  it("rejects a removed domain outside the plain-domain pattern", () => {
    expect(() => {
      return DisposableEmailDomains.makeSyncMigrationSqlFromDomainDelta({
        addedDomains: [],
        removedDomains: ["a'b.example"],
      });
    }).toThrow("a'b.example");
  });
});
