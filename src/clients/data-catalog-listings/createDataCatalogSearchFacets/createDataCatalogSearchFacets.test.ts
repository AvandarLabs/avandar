import { describe, expect, it } from "vitest";
import { createDataCatalogSearchFacets } from "@/clients/data-catalog-listings/createDataCatalogSearchFacets/createDataCatalogSearchFacets";
import type { DataCatalogSearchFacetDBRow } from "@/clients/data-catalog-listings/createDataCatalogSearchFacets/createDataCatalogSearchFacets";

function _row({
  facet,
  value,
  listingCount,
}: {
  facet: string;
  value: string | null;
  listingCount: number | null;
}): DataCatalogSearchFacetDBRow {
  return { facet, value, listing_count: listingCount };
}

describe("createDataCatalogSearchFacets", () => {
  it("keeps each facet's options in the order Postgres ranked them", () => {
    const facets = createDataCatalogSearchFacets([
      _row({ facet: "source", value: "World Bank", listingCount: 40 }),
      _row({ facet: "source", value: "City of New York", listingCount: 12 }),
      _row({ facet: "format", value: "CSV", listingCount: 30 }),
      _row({ facet: "format", value: "PARQUET", listingCount: 22 }),
    ]);

    expect(facets.sources).toEqual([
      { value: "World Bank", count: 40 },
      { value: "City of New York", count: 12 },
    ]);
    expect(facets.formats).toEqual([
      { value: "CSV", count: 30 },
      { value: "PARQUET", count: 22 },
    ]);
  });

  it("reads the second organization level, its labels, and the topics", () => {
    const facets = createDataCatalogSearchFacets([
      _row({
        facet: "organization2",
        value: "Taxi and Limousine Commission",
        listingCount: 80,
      }),
      _row({
        facet: "organization2",
        value: "Department of Health",
        listingCount: 12,
      }),
      _row({ facet: "organization2_label", value: "Agency", listingCount: 90 }),
      _row({
        facet: "organization2_label",
        value: "Department",
        listingCount: 2,
      }),
      _row({ facet: "domain", value: "Transportation", listingCount: 95 }),
      _row({ facet: "domain", value: "Health", listingCount: 12 }),
    ]);

    expect(facets.organization2).toEqual([
      { value: "Taxi and Limousine Commission", count: 80 },
      { value: "Department of Health", count: 12 },
    ]);
    expect(facets.organization2Labels).toEqual(["Agency", "Department"]);
    expect(facets.domains).toEqual([
      { value: "Transportation", count: 95 },
      { value: "Health", count: 12 },
    ]);
  });

  it("reads the keywords", () => {
    const facets = createDataCatalogSearchFacets([
      _row({ facet: "tag", value: "taxi", listingCount: 40 }),
      _row({ facet: "tag", value: "for hire", listingCount: 12 }),
    ]);

    expect(facets.tags).toEqual([
      { value: "taxi", count: 40 },
      { value: "for hire", count: 12 },
    ]);
  });

  it("lists the labels with the most listings first", () => {
    const facets = createDataCatalogSearchFacets([
      _row({
        facet: "organization2_label",
        value: "Department",
        listingCount: 2,
      }),
      _row({ facet: "organization2_label", value: "Agency", listingCount: 90 }),
    ]);

    expect(facets.organization2Labels).toEqual(["Agency", "Department"]);
  });

  it("reads the update windows into the camel-cased names the filters use", () => {
    const facets = createDataCatalogSearchFacets([
      _row({ facet: "updated_within", value: "any", listingCount: 52 }),
      _row({ facet: "updated_within", value: "past_month", listingCount: 4 }),
      _row({ facet: "updated_within", value: "past_year", listingCount: 31 }),
      _row({ facet: "updated_within", value: "over_a_year", listingCount: 21 }),
    ]);

    expect(facets.updatedWithin).toEqual({
      any: 52,
      pastMonth: 4,
      pastYear: 31,
      overAYear: 21,
    });
  });

  it("reads the unloadable count and the whole catalog's size", () => {
    const facets = createDataCatalogSearchFacets([
      _row({ facet: "unloadable", value: null, listingCount: 3 }),
      _row({ facet: "catalog", value: null, listingCount: 5012 }),
    ]);

    expect(facets.numUnloadable).toBe(3);
    expect(facets.numCatalogListings).toBe(5012);
  });

  it("counts zero for every facet Postgres returned no row for", () => {
    const facets = createDataCatalogSearchFacets([]);

    expect(facets).toEqual({
      sources: [],
      organization2: [],
      organization2Labels: [],
      domains: [],
      tags: [],
      formats: [],
      updatedWithin: { any: 0, pastMonth: 0, pastYear: 0, overAYear: 0 },
      numUnloadable: 0,
      numCatalogListings: 0,
    });
  });

  it("reads the JSON array the RPC returns", () => {
    const facets = createDataCatalogSearchFacets(
      JSON.parse(
        '[{"facet": "source", "value": "World Bank", "listing_count": 40},' +
          ' {"facet": "catalog", "value": null, "listing_count": 5012}]',
      ),
    );

    expect(facets.sources).toEqual([{ value: "World Bank", count: 40 }]);
    expect(facets.numCatalogListings).toBe(5012);
  });

  it("counts zero for every facet when the RPC returns null", () => {
    expect(createDataCatalogSearchFacets(null).numCatalogListings).toBe(0);
  });

  it("throws when the RPC returns something other than facet rows", () => {
    expect(() => {
      return createDataCatalogSearchFacets([{ facet: "source" }]);
    }).toThrow();
  });

  it("leaves out the counts Postgres could not count", () => {
    const facets = createDataCatalogSearchFacets([
      _row({ facet: "source", value: "World Bank", listingCount: null }),
      _row({ facet: "updated_within", value: "any", listingCount: null }),
      _row({ facet: "unloadable", value: null, listingCount: null }),
    ]);

    expect(facets.sources).toEqual([{ value: "World Bank", count: undefined }]);
    expect(facets.updatedWithin.any).toBeUndefined();
    expect(facets.numUnloadable).toBeUndefined();
  });
});
