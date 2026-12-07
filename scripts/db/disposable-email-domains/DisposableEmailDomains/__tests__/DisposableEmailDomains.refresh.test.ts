import { describe, expect, it } from "vitest";
import { DisposableEmailDomains } from "../DisposableEmailDomains";
import {
  expectReadyPlan,
  makeDomains,
  makeListTextFromDomains,
} from "./DisposableEmailDomains.fixtures";

describe("DisposableEmailDomains.getRefreshBlockFromLists", () => {
  it("blocks an upstream list with fewer than 1000 domains", () => {
    const refreshBlock = DisposableEmailDomains.getRefreshBlockFromLists({
      upstreamDomains: makeDomains({ prefix: "u", count: 999 }),
      previousDomains: [],
      domainDelta: { addedDomains: [], removedDomains: [] },
    });

    expect(refreshBlock).toEqual({
      reason: "upstreamTooSmall",
      domainCount: 999,
      minimumDomainCount: 1000,
    });
  });

  it("allows an upstream list with exactly 1000 domains", () => {
    const refreshBlock = DisposableEmailDomains.getRefreshBlockFromLists({
      upstreamDomains: makeDomains({ prefix: "u", count: 1000 }),
      previousDomains: [],
      domainDelta: { addedDomains: [], removedDomains: [] },
    });

    expect(refreshBlock).toBeUndefined();
  });

  it("blocks a delta that removes more than 20 percent of the previous list", () => {
    const refreshBlock = DisposableEmailDomains.getRefreshBlockFromLists({
      upstreamDomains: makeDomains({ prefix: "u", count: 1000 }),
      previousDomains: makeDomains({ prefix: "p", count: 1000 }),
      domainDelta: {
        addedDomains: [],
        removedDomains: makeDomains({ prefix: "p", count: 201 }),
      },
    });

    expect(refreshBlock).toEqual({
      reason: "tooManyRemoved",
      removedCount: 201,
      previousCount: 1000,
      maximumRemovedPercent: 20,
    });
  });

  it("allows a delta that removes exactly 20 percent of the previous list", () => {
    const refreshBlock = DisposableEmailDomains.getRefreshBlockFromLists({
      upstreamDomains: makeDomains({ prefix: "u", count: 1000 }),
      previousDomains: makeDomains({ prefix: "p", count: 1000 }),
      domainDelta: {
        addedDomains: [],
        removedDomains: makeDomains({ prefix: "p", count: 200 }),
      },
    });

    expect(refreshBlock).toBeUndefined();
  });

  it("allows a first refresh with no previous list", () => {
    const refreshBlock = DisposableEmailDomains.getRefreshBlockFromLists({
      upstreamDomains: makeDomains({ prefix: "u", count: 1000 }),
      previousDomains: [],
      domainDelta: {
        addedDomains: makeDomains({ prefix: "u", count: 1000 }),
        removedDomains: [],
      },
    });

    expect(refreshBlock).toBeUndefined();
  });
});

describe("DisposableEmailDomains.makeRefreshOutcomeFromListContents", () => {
  it("blocks the refresh when the upstream list is missing", () => {
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: undefined,
      extraBlockedContents: "",
      exemptContents: "",
      previousEffectiveContents: undefined,
      syncMigrationExists: false,
    });

    expect(outcome).toEqual({
      status: "blocked",
      block: { reason: "missingList", list: "upstream" },
    });
  });

  it("blocks the refresh when a list line is not a plain domain", () => {
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: makeListTextFromDomains(
        makeDomains({ prefix: "u", count: 1000 }),
      ),
      extraBlockedContents: "bad line\n",
      exemptContents: "",
      previousEffectiveContents: undefined,
      syncMigrationExists: false,
    });

    expect(outcome).toEqual({
      status: "blocked",
      block: {
        reason: "invalidListLine",
        list: "extraBlocked",
        line: "bad line",
      },
    });
  });

  it("blocks the refresh when the upstream list has fewer than 1000 domains", () => {
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: makeListTextFromDomains(
        makeDomains({ prefix: "u", count: 999 }),
      ),
      extraBlockedContents: "",
      exemptContents: "",
      previousEffectiveContents: undefined,
      syncMigrationExists: false,
    });

    expect(outcome).toEqual({
      status: "blocked",
      block: {
        reason: "upstreamTooSmall",
        domainCount: 999,
        minimumDomainCount: 1000,
      },
    });
  });

  it("blocks the refresh when the delta removes more than 20 percent of the previous list", () => {
    const upstreamDomains = makeDomains({ prefix: "u", count: 1000 });
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: makeListTextFromDomains(upstreamDomains),
      extraBlockedContents: "",
      exemptContents: "",
      previousEffectiveContents: makeListTextFromDomains([
        ...upstreamDomains,
        ...makeDomains({ prefix: "old", count: 300 }),
      ]),
      syncMigrationExists: true,
    });

    expect(outcome).toEqual({
      status: "blocked",
      block: {
        reason: "tooManyRemoved",
        removedCount: 300,
        previousCount: 1300,
        maximumRemovedPercent: 20,
      },
    });
  });

  it("blocks the refresh when effective.txt is missing and a sync migration exists", () => {
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: makeListTextFromDomains(
        makeDomains({ prefix: "u", count: 1000 }),
      ),
      extraBlockedContents: "",
      exemptContents: "",
      previousEffectiveContents: undefined,
      syncMigrationExists: true,
    });

    expect(outcome).toEqual({
      status: "blocked",
      block: { reason: "missingList", list: "previousEffective" },
    });
  });

  it("reports a newly blocked domain as added and a newly exempt domain as removed", () => {
    const upstreamDomains = makeDomains({ prefix: "u", count: 1000 });
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: makeListTextFromDomains(upstreamDomains),
      extraBlockedContents: "x.example\n",
      exemptContents: "u0.example\n",
      previousEffectiveContents: makeListTextFromDomains(upstreamDomains),
      syncMigrationExists: true,
    });

    const plan = expectReadyPlan(outcome);
    expect(plan.domainDelta).toEqual({
      addedDomains: ["x.example"],
      removedDomains: ["u0.example"],
    });
  });

  it("treats a missing previous effective list as empty before the first migration", () => {
    const outcome = DisposableEmailDomains.makeRefreshOutcomeFromListContents({
      upstreamContents: makeListTextFromDomains(
        makeDomains({ prefix: "u", count: 1000 }),
      ),
      extraBlockedContents: "",
      exemptContents: "",
      previousEffectiveContents: undefined,
      syncMigrationExists: false,
    });

    const plan = expectReadyPlan(outcome);
    expect(plan.domainDelta.addedDomains).toHaveLength(1000);
    expect(plan.domainDelta.removedDomains).toEqual([]);
  });
});
