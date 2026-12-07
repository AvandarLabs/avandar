import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DisposableEmailDomains } from "./DisposableEmailDomains";

describe("DisposableEmailDomains.parseDomainList", () => {
  it("returns the domains lower-cased, deduplicated, and sorted", () => {
    const fileContents = "b.example\nA.example\nb.example\n";

    expect(DisposableEmailDomains.parseDomainList(fileContents)).toEqual([
      "a.example",
      "b.example",
    ]);
  });

  it("ignores blank lines and lines that start with #", () => {
    const fileContents = "# a header\n\n  a.example  \n# trailing\n";

    expect(DisposableEmailDomains.parseDomainList(fileContents)).toEqual([
      "a.example",
    ]);
  });

  it("throws on a line that is not a plain domain, naming the line", () => {
    const fileContents = "a.example\nb.example'); drop table x; --\n";

    expect(() => {
      return DisposableEmailDomains.parseDomainList(fileContents);
    }).toThrow("b.example'); drop table x; --");
  });
});

describe("DisposableEmailDomains.computeEffectiveDomains", () => {
  it("adds the extra domains and removes the exempt ones", () => {
    const effectiveDomains = DisposableEmailDomains.computeEffectiveDomains({
      upstreamDomains: ["a.example", "b.example"],
      extraBlockedDomains: ["c.example"],
      exemptDomains: ["b.example"],
    });

    expect(effectiveDomains).toEqual(["a.example", "c.example"]);
  });

  it("lets an exemption win over an extra block of the same domain", () => {
    const effectiveDomains = DisposableEmailDomains.computeEffectiveDomains({
      upstreamDomains: [],
      extraBlockedDomains: ["a.example"],
      exemptDomains: ["a.example"],
    });

    expect(effectiveDomains).toEqual([]);
  });
});

describe("DisposableEmailDomains.computeDomainDelta", () => {
  it("reports the domains to add and the domains to remove", () => {
    const domainDelta = DisposableEmailDomains.computeDomainDelta({
      previousDomains: ["a.example", "b.example"],
      nextDomains: ["b.example", "c.example"],
    });

    expect(domainDelta).toEqual({
      addedDomains: ["c.example"],
      removedDomains: ["a.example"],
    });
  });
});

describe("DisposableEmailDomains.renderSyncMigrationSql", () => {
  it("returns undefined when nothing changed, so no migration is written", () => {
    const migrationSql = DisposableEmailDomains.renderSyncMigrationSql({
      addedDomains: [],
      removedDomains: [],
    });

    expect(migrationSql).toBeUndefined();
  });

  it("inserts added domains idempotently and deletes removed ones", () => {
    const migrationSql = DisposableEmailDomains.renderSyncMigrationSql({
      addedDomains: ["a.example", "b.example"],
      removedDomains: ["c.example"],
    });

    expect(migrationSql).toContain(
      "insert into private.disposable_email_domains (domain)\n" +
        "values\n" +
        "  ('a.example'),\n" +
        "  ('b.example')\n" +
        "on conflict (domain) do nothing;",
    );
    expect(migrationSql).toContain(
      "delete from private.disposable_email_domains\n" +
        "where domain in (\n" +
        "  'c.example'\n" +
        ");",
    );
  });

  it("splits a large insert into statements of at most 1000 rows", () => {
    const addedDomains = Array.from({ length: 2500 }, (_, domainIndex) => {
      return `d${domainIndex}.example`;
    });

    const migrationSql = DisposableEmailDomains.renderSyncMigrationSql({
      addedDomains,
      removedDomains: [],
    });

    expect(migrationSql?.match(/insert into/g)).toHaveLength(3);
  });
});

describe("the committed list files", () => {
  const listDirectory = join(dirname(fileURLToPath(import.meta.url)), "..");
  const readDomains = (fileName: string): readonly string[] => {
    return DisposableEmailDomains.parseDomainList(
      readFileSync(join(listDirectory, fileName), "utf8"),
    );
  };

  it("has an effective list equal to upstream plus extra, minus exempt", () => {
    const expectedDomains = DisposableEmailDomains.computeEffectiveDomains({
      upstreamDomains: readDomains("upstream-blocklist.txt"),
      extraBlockedDomains: readDomains("extra-blocked.txt"),
      exemptDomains: readDomains("exempt.txt"),
    });

    // A mismatch means an override file was edited without running
    // `pnpm db:refresh-disposable-domains --no-download`.
    expect(readDomains("effective.txt")).toEqual(expectedDomains);
  });
});
