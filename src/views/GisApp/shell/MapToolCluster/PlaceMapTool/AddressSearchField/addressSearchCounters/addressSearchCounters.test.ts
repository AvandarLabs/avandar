import { describe, expect, it } from "vitest";
import { createAddressSearchCounters } from "./addressSearchCounters";

describe("createAddressSearchCounters", () => {
  it("starts a new field at zero without inheriting another field's actions", () => {
    const first = createAddressSearchCounters();
    first.recordAddressAction("submit");
    first.recordAddressAction("retry");
    expect(createAddressSearchCounters().readAddressCounts()).toEqual({
      submit: 0,
      retry: 0,
      pick: 0,
    });
    expect(first.readAddressCounts()).toEqual({ submit: 1, retry: 1, pick: 0 });
  });

  it("returns snapshots independent of later actions and caller mutation", () => {
    const counters = createAddressSearchCounters();
    counters.recordAddressAction("submit");
    const first = counters.readAddressCounts();
    Reflect.set(first, "retry", 100);
    const second = counters.readAddressCounts();
    counters.recordAddressAction("pick");
    counters.recordAddressAction("submit");
    expect(second).toEqual({ submit: 1, retry: 0, pick: 0 });
    expect(counters.readAddressCounts()).toEqual({
      submit: 2,
      retry: 0,
      pick: 1,
    });
  });
});
