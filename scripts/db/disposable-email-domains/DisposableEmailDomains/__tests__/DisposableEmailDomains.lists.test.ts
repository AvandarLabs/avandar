import { describe, expect, it } from "vitest";
import { DisposableEmailDomains } from "../DisposableEmailDomains";

describe("DisposableEmailDomains.parseDomainList", () => {
  it("lower-cases each domain", () => {
    expect(DisposableEmailDomains.parseDomainList("A.example\n")).toEqual([
      "a.example",
    ]);
  });

  it("removes duplicate domains", () => {
    expect(
      DisposableEmailDomains.parseDomainList("a.example\na.example\n"),
    ).toEqual(["a.example"]);
  });

  it("sorts the domains", () => {
    expect(
      DisposableEmailDomains.parseDomainList("b.example\na.example\n"),
    ).toEqual(["a.example", "b.example"]);
  });

  it("trims whitespace around each domain", () => {
    expect(DisposableEmailDomains.parseDomainList("  a.example  \n")).toEqual([
      "a.example",
    ]);
  });

  it("skips blank lines", () => {
    expect(DisposableEmailDomains.parseDomainList("\na.example\n\n")).toEqual([
      "a.example",
    ]);
  });

  it("skips lines that start with #", () => {
    expect(
      DisposableEmailDomains.parseDomainList("# a header\na.example\n# end\n"),
    ).toEqual(["a.example"]);
  });

  it("throws an error that names a line that is not a plain domain", () => {
    const fileContents = "a.example\nb.example'); drop table x; --\n";

    expect(() => {
      return DisposableEmailDomains.parseDomainList(fileContents);
    }).toThrow("b.example'); drop table x; --");
  });
});

describe("DisposableEmailDomains.makeEffectiveDomainsFromOverrides", () => {
  it("includes the extra blocked domains with the upstream domains", () => {
    const effectiveDomains =
      DisposableEmailDomains.makeEffectiveDomainsFromOverrides({
        upstreamDomains: ["a.example"],
        extraBlockedDomains: ["c.example"],
        exemptDomains: [],
      });

    expect(effectiveDomains).toEqual(["a.example", "c.example"]);
  });

  it("removes the exempt domains from the upstream domains", () => {
    const effectiveDomains =
      DisposableEmailDomains.makeEffectiveDomainsFromOverrides({
        upstreamDomains: ["a.example", "b.example"],
        extraBlockedDomains: [],
        exemptDomains: ["b.example"],
      });

    expect(effectiveDomains).toEqual(["a.example"]);
  });

  it("lets an exemption win over an extra block of the same domain", () => {
    const effectiveDomains =
      DisposableEmailDomains.makeEffectiveDomainsFromOverrides({
        upstreamDomains: [],
        extraBlockedDomains: ["a.example"],
        exemptDomains: ["a.example"],
      });

    expect(effectiveDomains).toEqual([]);
  });

  it("sorts the effective domains", () => {
    const effectiveDomains =
      DisposableEmailDomains.makeEffectiveDomainsFromOverrides({
        upstreamDomains: ["c.example"],
        extraBlockedDomains: ["a.example"],
        exemptDomains: [],
      });

    expect(effectiveDomains).toEqual(["a.example", "c.example"]);
  });
});

describe("DisposableEmailDomains.makeDomainDeltaFromLists", () => {
  it("reports a domain that only the next list has as added", () => {
    const domainDelta = DisposableEmailDomains.makeDomainDeltaFromLists({
      previousDomains: ["a.example"],
      nextDomains: ["a.example", "c.example"],
    });

    expect(domainDelta.addedDomains).toEqual(["c.example"]);
  });

  it("reports a domain that only the previous list has as removed", () => {
    const domainDelta = DisposableEmailDomains.makeDomainDeltaFromLists({
      previousDomains: ["a.example", "b.example"],
      nextDomains: ["b.example"],
    });

    expect(domainDelta.removedDomains).toEqual(["a.example"]);
  });

  it("leaves out a domain that both lists share", () => {
    const domainDelta = DisposableEmailDomains.makeDomainDeltaFromLists({
      previousDomains: ["a.example"],
      nextDomains: ["a.example"],
    });

    expect(domainDelta).toEqual({ addedDomains: [], removedDomains: [] });
  });
});

describe("DisposableEmailDomains.getListBlockFromContents", () => {
  it("blocks a required list that is missing", () => {
    const listBlock = DisposableEmailDomains.getListBlockFromContents({
      list: "extraBlocked",
      contents: undefined,
    });

    expect(listBlock).toEqual({ reason: "missingList", list: "extraBlocked" });
  });

  it("does not block a missing previous effective list before a migration exists", () => {
    const listBlock = DisposableEmailDomains.getListBlockFromContents({
      list: "previousEffective",
      contents: undefined,
    });

    expect(listBlock).toBeUndefined();
  });

  it("blocks a missing previous effective list once a sync migration exists", () => {
    const listBlock = DisposableEmailDomains.getListBlockFromContents({
      list: "previousEffective",
      contents: undefined,
      syncMigrationExists: true,
    });

    expect(listBlock).toEqual({
      reason: "missingList",
      list: "previousEffective",
    });
  });

  it("blocks a list with a line that is not a plain domain", () => {
    const listBlock = DisposableEmailDomains.getListBlockFromContents({
      list: "exempt",
      contents: "ok.example\nbad line\n",
    });

    expect(listBlock).toEqual({
      reason: "invalidListLine",
      list: "exempt",
      line: "bad line",
    });
  });

  it("does not block a list whose lines are all plain domains", () => {
    const listBlock = DisposableEmailDomains.getListBlockFromContents({
      list: "upstream",
      contents: "# header\na.example\n",
    });

    expect(listBlock).toBeUndefined();
  });
});
