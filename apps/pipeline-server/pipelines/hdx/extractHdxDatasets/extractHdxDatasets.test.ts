import { prop } from "@avandar/utils";
import { extractHdxDatasets } from "@pipelines/hdx/extractHdxDatasets/extractHdxDatasets";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseCkanTimestamp } from "$/connectors/open-data/parseCkanTimestamp/parseCkanTimestamp";
import type { CkanPackage } from "$/connectors/open-data/CkanClient/CkanClient.types";
import type {
  CkanDatasetSearchPage,
  CkanDiscoveryClient,
} from "$/connectors/open-data/CkanDiscoveryClient/CkanDiscoveryClient.types";
import type { EtlRunWindow } from "@avandar/etl";

const DRIVE = {
  baseUrl: "https://data.humdata.org",
  organizationLabels: { 1: "Organization" },
};
const OPEN_WINDOW: EtlRunWindow = { since: undefined, until: undefined };

afterEach(() => {
  vi.restoreAllMocks();
});

function _package({
  name,
  modified,
}: {
  name: string;
  modified: string;
}): CkanPackage {
  return {
    id: name,
    name,
    metadata_modified: modified,
    resources: [],
    sourceRecord: {},
  };
}

const CATALOG: readonly CkanPackage[] = [
  _package({ name: "a", modified: "2026-10-01T00:00:00.000" }),
  _package({ name: "b", modified: "2026-10-01T00:00:00.000" }),
  _package({ name: "c", modified: "2026-10-02T00:00:00.000" }),
  _package({ name: "d", modified: "2026-10-03T00:00:00.000" }),
  _package({ name: "e", modified: "2026-10-04T00:00:00.000" }),
];

function _modifiedAt(dataset: CkanPackage): Date {
  return parseCkanTimestamp(dataset.metadata_modified ?? "");
}

/**
 * Builds a page the way the real client does: datasets named in
 * `invalidNames` are skipped, and the cursor sits on the last raw row.
 */
function _page({
  rawRows,
  invalidNames = [],
}: {
  rawRows: readonly CkanPackage[];
  invalidNames?: readonly string[];
}): CkanDatasetSearchPage {
  const lastRow = rawRows.at(-1);
  return {
    datasets: rawRows.filter((dataset) => {
      return !invalidNames.includes(dataset.name);
    }),
    skippedDatasets: rawRows
      .filter((dataset) => {
        return invalidNames.includes(dataset.name);
      })
      .map((dataset) => {
        return {
          name: dataset.name,
          metadataModified: dataset.metadata_modified ?? "",
          reason: "resources.0.format: Invalid",
        };
      }),
    nextCursor:
      lastRow === undefined
        ? undefined
        : { modifiedAt: _modifiedAt(lastRow), name: lastRow.name },
    resultCount: rawRows.length,
  };
}

/** A fake `package_search` that applies the keyset cursor like CKAN does. */
function _keysetDiscovery({
  catalog,
  invalidNames = [],
}: {
  catalog: readonly CkanPackage[];
  invalidNames?: readonly string[];
}): CkanDiscoveryClient {
  return {
    searchDatasets: vi.fn(async ({ after, rows }) => {
      const remaining =
        after === undefined
          ? catalog
          : catalog.filter((dataset) => {
              const time = _modifiedAt(dataset).getTime();
              const afterTime = after.modifiedAt.getTime();
              return (
                time > afterTime ||
                (time === afterTime && dataset.name > after.name)
              );
            });
      return _page({ rawRows: remaining.slice(0, rows), invalidNames });
    }),
  };
}

/** A fake `package_search` that returns one row per page, then stops. */
function _cappedDiscovery(): CkanDiscoveryClient {
  return {
    searchDatasets: vi.fn(async () => {
      return _page({ rawRows: [CATALOG[0]!] });
    }),
  };
}

async function _collect({
  discovery,
  window = OPEN_WINDOW,
  options = { pageSize: 2 },
}: {
  discovery: CkanDiscoveryClient;
  window?: EtlRunWindow;
  options?: {
    pageSize?: number;
    resourceFormats?: readonly string[];
  };
}): Promise<CkanPackage[][]> {
  const pages: CkanPackage[][] = [];
  // Sequential on purpose: the generator pages one request at a time.
  for await (const page of extractHdxDatasets({
    drive: DRIVE,
    window,
    discovery,
    ...options,
  })) {
    pages.push([...page]);
  }
  return pages;
}

function _names(pages: readonly CkanPackage[][]): string[] {
  return pages.flat().map(prop("name"));
}

function _silenceWarnings() {
  return vi.spyOn(console, "warn").mockImplementation(() => {
    return undefined;
  });
}

describe("extractHdxDatasets", () => {
  it("asks for the given resource formats on every request", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });

    await _collect({
      discovery,
      window: OPEN_WINDOW,
      options: {
        pageSize: 2,
        resourceFormats: ["CSV"],
      },
    });

    expect(
      vi.mocked(discovery.searchDatasets).mock.calls.map(([params]) => {
        return params.resourceFormats;
      }),
    ).toEqual([["CSV"], ["CSV"], ["CSV"]]);
  });

  it("requests 100 rows per page by default", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });
    const pages = await _collect({
      discovery,
      window: OPEN_WINDOW,
      options: {},
    });
    pages.forEach((page) => {
      expect(page).toHaveLength(CATALOG.length);
    });
    expect(discovery.searchDatasets).toHaveBeenCalledWith(
      expect.objectContaining({ rows: 100 }),
    );
  });

  it("asks for the next page after the last page's (metadata_modified, name)", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });

    await _collect({ discovery });

    expect(
      vi.mocked(discovery.searchDatasets).mock.calls[1]?.[0].after,
    ).toEqual({
      modifiedAt: new Date("2026-10-01T00:00:00.000Z"),
      name: "b",
    });
  });

  it("returns every dataset exactly once", async () => {
    expect(
      _names(
        await _collect({ discovery: _keysetDiscovery({ catalog: CATALOG }) }),
      ),
    ).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("drops rows at or before the cursor when the source repeats them", async () => {
    const repeating: CkanDiscoveryClient = {
      searchDatasets: vi
        .fn()
        .mockResolvedValueOnce(_page({ rawRows: [CATALOG[0]!, CATALOG[1]!] }))
        .mockResolvedValueOnce(_page({ rawRows: [CATALOG[1]!, CATALOG[2]!] }))
        .mockResolvedValueOnce(_page({ rawRows: [CATALOG[3]!] })),
    };

    expect(_names(await _collect({ discovery: repeating }))).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("stops after a page shorter than the page size", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });

    await _collect({ discovery });

    expect(vi.mocked(discovery.searchDatasets).mock.calls.length).toBe(3);
  });

  it("sends no further request once the caller closes the crawl", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });
    const pages = extractHdxDatasets({
      drive: DRIVE,
      window: OPEN_WINDOW,
      discovery,
      pageSize: 2,
    });

    await pages.next();
    await pages.return(undefined);

    expect(vi.mocked(discovery.searchDatasets).mock.calls.length).toBe(1);
  });

  it("stops with an error on a full page with nothing after the cursor", async () => {
    const stuck: CkanDiscoveryClient = {
      searchDatasets: vi.fn(async () => {
        return _page({ rawRows: [CATALOG[0]!, CATALOG[1]!] });
      }),
    };

    await expect(_collect({ discovery: stuck })).rejects.toThrow(
      "nothing after",
    );
  });

  it("passes the window to the first request", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });
    const since = new Date("2026-10-02T00:00:00.000Z");
    const until = new Date("2026-10-04T00:00:00.000Z");

    await _collect({ discovery, window: { since, until } });

    expect(vi.mocked(discovery.searchDatasets).mock.calls[0]?.[0]).toEqual({
      baseUrl: DRIVE.baseUrl,
      modifiedSince: since,
      modifiedBefore: until,
      after: undefined,
      rows: 2,
    });
  });

  it("keeps the window's until on every request after the first", async () => {
    const discovery = _keysetDiscovery({ catalog: CATALOG });
    const until = new Date("2026-10-05T00:00:00.000Z");

    await _collect({ discovery, window: { since: undefined, until } });

    expect(
      vi
        .mocked(discovery.searchDatasets)
        .mock.calls.slice(1)
        .map(([params]) => {
          return [params.modifiedBefore, params.after?.name];
        }),
    ).toEqual([
      [until, "b"],
      [until, "d"],
    ]);
  });

  it("warns when a crawl from the start gets a short first page, since a server row cap would end it there", async () => {
    const warn = _silenceWarnings();

    const pages = await _collect({ discovery: _cappedDiscovery() });

    expect(_names(pages)).toEqual(["a"]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/https:\/\/data\.humdata\.org.*1 of 2 rows/),
    );
  });

  it("does not warn about a short first page when the window has a lower bound", async () => {
    const warn = _silenceWarnings();

    await _collect({
      discovery: _cappedDiscovery(),
      window: {
        since: new Date("2026-10-01T00:00:00.000Z"),
        until: undefined,
      },
    });

    expect(warn).not.toHaveBeenCalled();
  });

  it("pages on from an invalid dataset that ends a page, and warns about it", async () => {
    const warn = _silenceWarnings();
    const discovery = _keysetDiscovery({
      catalog: CATALOG,
      invalidNames: ["b"],
    });

    const pages = await _collect({ discovery });

    expect([
      _names(pages),
      vi.mocked(discovery.searchDatasets).mock.calls[1]?.[0].after?.name,
    ]).toEqual([["a", "c", "d", "e"], "b"]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /https:\/\/data\.humdata\.org.*\bb\b.*resources\.0\.format: Invalid/,
      ),
    );
  });

  it("pages on past a full page of only invalid datasets", async () => {
    _silenceWarnings();

    const pages = await _collect({
      discovery: _keysetDiscovery({
        catalog: CATALOG,
        invalidNames: ["a", "b"],
      }),
    });

    expect(_names(pages)).toEqual(["c", "d", "e"]);
  });
});
