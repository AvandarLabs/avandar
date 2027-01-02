import { prop } from "@avandar/utils";
/**
 * Follows stored addresses that start with a byte order mark (U+FEFF) from
 * collection, through lookup chains and totals, to the joined dataset views.
 * Arrow text decoding drops a mark that starts a value, so every case collects
 * through DuckDB-Wasm, whose results are decoded from Arrow as in the app.
 */
import { describe, expect, it } from "vitest";
import {
  makeFoundLocationFixture,
  runLocationJoinKeysScenario,
} from "@/clients/__tests__/locationJoinKeys.executed.fixtures";
import { buildCollectAddressChainsResult } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/buildCollectAddressChainsResult";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type {
  ExecutedRowRecord,
  LocationJoinKeysCrossCheckResult,
  LocationJoinKeysScenarioConfig,
} from "@/clients/__tests__/locationJoinKeys.executed.fixtures";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const DATASET_ID = "20000000-0000-4000-8000-000000000015" as Dataset.Id;
const MARK = "\uFEFF";
const PLAIN_KEY = "alpha, beta";
const PLAIN_CHAIN = {
  addressKey: PLAIN_KEY,
  addressText: "Alpha, Beta",
  levels: [
    { level: 0, text: "Alpha, Beta, Peru" },
    { level: 1, text: "Beta, Peru" },
  ],
};

/** Collects the four stored rows through Arrow and joins `buildFoundRows`. */
async function _runMarkedScenario(
  options: Readonly<{
    secondPartSql: string;
    buildFoundRows?: LocationJoinKeysScenarioConfig["buildFoundRows"];
  }>,
): Promise<LocationJoinKeysCrossCheckResult> {
  const { buildFoundRows, secondPartSql } = options;
  return await runLocationJoinKeysScenario({
    datasetId: DATASET_ID,
    storedSql: `SELECT * FROM (VALUES
      (1, chr(65279) || 'Alpha', ${secondPartSql}),
      (2, chr(65279) || 'Alpha', ${secondPartSql}),
      (3, 'Alpha', 'Beta'),
      (4, chr(65279), '')
    ) AS t(row_id, street, city)`,
    addressColumns: ["street", "city"],
    collectionMode: "arrow",
    buildFoundRows:
      buildFoundRows ??
      (() => {
        return [];
      }),
  });
}

function _makeFoundRow(
  address: Readonly<{ addressKey: string; addressText: string }>,
): GeocodedAddress.T {
  const isPlain = address.addressKey === PLAIN_KEY;
  return makeFoundLocationFixture({
    id: `60000000-0000-4000-8000-00000000004${isPlain ? 1 : 0}` as GeocodedAddress.Id,
    datasetId: DATASET_ID,
    addressKey: address.addressKey,
    addressText: address.addressText,
    latitude: isPlain ? 30 : 10,
    longitude: isPlain ? 40 : 20,
  });
}

function _buildTotals(
  options: Readonly<{
    collected: LocationJoinKeysCrossCheckResult["collected"];
    foundLocations: GeocodedAddress.T[];
  }>,
): CollectAddressChainsResult {
  return buildCollectAddressChainsResult({
    distinctAddresses: options.collected,
    foundLocations: options.foundLocations,
    countryName: "Peru",
    onlyMissing: options.foundLocations.length > 0,
    limit: undefined,
  });
}

function _projectOutcomes(
  rows: ReadonlyArray<Readonly<ExecutedRowRecord>>,
): Array<readonly unknown[]> {
  return rows.map((row) => {
    return [row.row_id, row.latitude, row.longitude, row.location_match];
  });
}

function _toHexValues(values: readonly string[]): string[] {
  return values.map((value) => {
    return Buffer.from(value, "utf8").toString("hex").toUpperCase();
  });
}

describe.each([
  {
    place: "every part",
    second: `${MARK}Beta`,
    secondPartSql: "chr(65279) || 'Beta'",
  },
  { place: "only the first part", second: "Beta", secondPartSql: "'Beta'" },
])(
  "addresses with a leading byte order mark on $place, collected through Arrow",
  ({ second, secondPartSql }) => {
    const markedParts = [`${MARK}Alpha`, second];
    const markedText = markedParts.join(", ");
    const markedKey = markedText.toLowerCase();

    it("keeps the marked and unmarked addresses apart with their exact text, parts and counts", async () => {
      const { collected } = await _runMarkedScenario({ secondPartSql });

      expect(collected.rowCount).toBe(4);
      expect(collected.addresses).toHaveLength(2);
      expect(collected.addresses).toEqual(
        expect.arrayContaining([
          {
            addressKey: markedKey,
            addressText: markedText,
            parts: markedParts,
            rowCount: 2,
          },
          {
            addressKey: PLAIN_KEY,
            addressText: "Alpha, Beta",
            parts: ["Alpha", "Beta"],
            rowCount: 1,
          },
        ]),
      );
    });

    it("builds one chain per address from its original key and text", async () => {
      const { collected } = await _runMarkedScenario({ secondPartSql });

      expect(_buildTotals({ collected, foundLocations: [] })).toEqual({
        chains: [
          PLAIN_CHAIN,
          {
            addressKey: markedKey,
            addressText: markedText,
            levels: [
              { level: 0, text: `${markedText}, Peru` },
              { level: 1, text: `${second}, Peru` },
            ],
          },
        ],
        rowCountByAddressKey: { [markedKey]: 2, [PLAIN_KEY]: 1 },
        rowCount: 4,
        distinctAddressCount: 2,
        missingAddressCount: 2,
      });
    });

    it("counts only addresses without a found location as missing", async () => {
      const { collected } = await _runMarkedScenario({ secondPartSql });
      const markedRow = _makeFoundRow({
        addressKey: markedKey,
        addressText: markedText,
      });
      const plainRow = _makeFoundRow(PLAIN_CHAIN);
      const totals = { rowCount: 4, distinctAddressCount: 2 };

      expect(_buildTotals({ collected, foundLocations: [markedRow] })).toEqual({
        ...totals,
        chains: [PLAIN_CHAIN],
        rowCountByAddressKey: { [PLAIN_KEY]: 1 },
        missingAddressCount: 1,
      });
      expect(
        _buildTotals({ collected, foundLocations: [markedRow, plainRow] }),
      ).toEqual({
        ...totals,
        chains: [],
        rowCountByAddressKey: {},
        missingAddressCount: 0,
      });
    });

    it("joins each collected address to exactly its own rows and leaves stored values unchanged", async () => {
      const result = await _runMarkedScenario({
        secondPartSql,
        buildFoundRows: ({ addresses }) => {
          return addresses.map(_makeFoundRow);
        },
      });

      const expectedOutcomes = [
        [1, 10, 20, "address"],
        [2, 10, 20, "address"],
        [3, 30, 40, "address"],
        [4, null, null, null],
      ];
      expect(_projectOutcomes(result.publicRows)).toEqual(expectedOutcomes);
      expect(_projectOutcomes(result.numberedRows)).toEqual(expectedOutcomes);
      expect(result.rawSchema.map(prop("column_name"))).toEqual([
        "row_id",
        "street",
        "city",
      ]);
      expect(
        result.rawHexRows.map((row) => {
          return Object.values(row);
        }),
      ).toEqual(
        [
          ["1", ...markedParts],
          ["2", ...markedParts],
          ["3", "Alpha", "Beta"],
          ["4", MARK, ""],
        ].map(_toHexValues),
      );
    });
  },
);
