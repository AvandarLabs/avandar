import { afterEach, describe, expect, it } from "vitest";
import { PlatformRegistry } from "./PlatformRegistry";
import type { PlatformImpls } from "../PlatformProvider/PlatformProvider";

/**
 * Builds opaque platform tokens whose `duckDb` field carries `duckDbTag`. The
 * registry only stores and returns the object, so the tokens are not real
 * clients.
 */
function _createFakeImpls(duckDbTag: string): PlatformImpls {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The registry test needs only object identity, so the tokens stand in for
     DuckDbClient, AuthProvider, and DatasetBlobStore without implementing them,
     and TypeScript cannot prove the tokens fit the PlatformImpls shape. */
  return {
    duckDb: { __tag: duckDbTag },
    authProvider: { __tag: "authProvider" },
    datasetBlobStore: { __tag: "datasetBlobStore" },
  } as unknown as PlatformImpls;
}

const fakeImpls = _createFakeImpls("duckDb");

describe("platformRegistry", () => {
  afterEach(() => {
    PlatformRegistry.resetForTests();
  });

  it("throws when read before PlatformRegistry.setImpls", () => {
    expect(() => {
      return PlatformRegistry.getImpls();
    }).toThrow(/before PlatformProvider mounted/);
  });

  it("returns the registered value after PlatformRegistry.setImpls", () => {
    PlatformRegistry.setImpls(fakeImpls);
    expect(PlatformRegistry.getImpls()).toBe(fakeImpls);
  });

  it("replaces the prior value when set again", () => {
    PlatformRegistry.setImpls(fakeImpls);
    const replacement = _createFakeImpls("duckDb-2");
    PlatformRegistry.setImpls(replacement);
    expect(PlatformRegistry.getImpls()).toBe(replacement);
  });

  it("resets between tests via the test-only seam", () => {
    PlatformRegistry.setImpls(fakeImpls);
    PlatformRegistry.resetForTests();
    expect(() => {
      return PlatformRegistry.getImpls();
    }).toThrow(/before PlatformProvider mounted/);
  });
});
