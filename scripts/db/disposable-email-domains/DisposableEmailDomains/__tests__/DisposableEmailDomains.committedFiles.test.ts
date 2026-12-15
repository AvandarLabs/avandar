import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DisposableEmailDomains } from "../DisposableEmailDomains";

describe("the committed list files", () => {
  const listDirectory = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
  );
  const readDomains = (fileName: string): string[] => {
    return DisposableEmailDomains.parseDomainList(
      readFileSync(join(listDirectory, fileName), "utf8"),
    );
  };

  it("has an effective list equal to upstream plus extra, minus exempt", () => {
    const expectedDomains =
      DisposableEmailDomains.makeEffectiveDomainsFromOverrides({
        upstreamDomains: readDomains("upstream-blocklist.txt"),
        extraBlockedDomains: readDomains("extra-blocked.txt"),
        exemptDomains: readDomains("exempt.txt"),
      });

    // A mismatch means an override file was edited without running
    // `pnpm db:refresh-disposable-domains --no-download`.
    expect(readDomains("effective.txt")).toEqual(expectedDomains);
  });
});
