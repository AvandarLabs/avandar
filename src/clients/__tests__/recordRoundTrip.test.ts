/**
 * Checks for every synced table that a person can change that a stored record
 * survives its parsers. An edit tells the server what the person saw, so a
 * value that comes back changed would look like an edit by somebody else.
 */
import { createModelCrudClient } from "@avandar/clients";
import { bindCrud } from "@avandar/sync";
import {
  isPlainObject,
  makeObjectFromEntries,
  objectValues,
  prop,
  propEq,
} from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig.ts";
import {
  createEmptyVersion7Json,
  createVersion1Json,
  createVersion2Json,
  createVersion3Json,
  createVersion4JsonWithLayer,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/__tests__/schemaTestFixtures.ts";
import {
  createVersion5JsonWithGraduatedLayer,
  createVersion6BufferJson,
  createVersion8FeatureListJson,
} from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/__tests__/v5ToV8SchemaFixtures.ts";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema.ts";
import catalogJson from "$/sync/catalog.gen.json";
import type { ModelCrudParserRegistry, CrudModelSpec } from "@avandar/clients";
import type {
  Catalog,
  CatalogTable,
  Operation,
  Read,
  SyncRow,
} from "@avandar/sync";

type Parsers = ModelCrudParserRegistry<CrudModelSpec> & { modelName: string };
type SyncedSpec = CrudModelSpec & {
  tableName: string;
  dbTablePrimaryKey: string;
};
type Column = CatalogTable["columns"][number];

const CATALOG = catalogJson as Catalog;
const ID = "5f0f4c1e-7a51-4c53-9f6b-0c9f3a3f1c11";
const TIME = "2027-01-01T10:00:00.12+00:00";

/** Names that people choose, and names that the app defines. */
const JSON_VALUE = {
  "Region 1": { Region: "North", "2nd dose": 2, dose_1a: [1, null] },
  "card-1:content": [{ x_axis_key: "Region 1", raw_sql: "select 1" }],
  organization1_name: "WHO",
};

const CODE_PAIR = {
  code: "1",
  label: "Region 1",
  accepted_spellings: ["one"],
  is_missing: false,
};

/** Values of the columns that accept only their own shape. */
const JSON_BY_COLUMN: Readonly<Record<string, unknown>> = {
  "crosswalks.compiled_code_lists": [{ code_list_id: ID, fingerprint: "a1" }],
  "data_dictionaries__code_lists.pairs": [CODE_PAIR],
  "dataset_columns__dictionary_bindings.pinned_pairs": [CODE_PAIR],
  "dataset_columns__dictionary_bindings.value_overrides": [
    { value: "Region 1", action: "map", code: "1" },
  ],
  "maps.config": AvaMapConfigSchema.toJson(AvaMapConfig.makeEmpty()),
  "plugin_data_slot_bindings.attribute_map": {
    "Region 1": "a",
    is_open: "b",
    isOpen: "c",
  },
  "datasets__pdf_file.fingerprint": {
    headers: ["Region 1", "b"],
    shape: [10, 2],
    hash: "abc123",
  },
  "datasets__pdf_file.regions": [
    {
      id: "r1",
      label: "Cases by district",
      shape: "grid_table",
      is_shape_user_chosen: true,
      detection_mode: "lattice",
      fragments: [{ page: 4, bbox: [0, 0, 100, 200] }],
      options: { header_rows: 1, ...JSON_VALUE },
    },
    {
      id: "r2",
      label: "A region without settings",
      shape: "grid_table",
      detection_mode: "manual",
      fragments: [],
    },
  ],
};

/** A map configuration as each version of the app stored it, oldest first. */
const MAP_CONFIGS: ReadonlyArray<Readonly<{ version: number }>> = [
  createVersion1Json(),
  createVersion2Json(),
  createVersion3Json(),
  createVersion4JsonWithLayer(),
  createVersion5JsonWithGraduatedLayer() as { version: number },
  createVersion6BufferJson() as { version: number },
  createEmptyVersion7Json(),
  createVersion8FeatureListJson() as { version: number },
  AvaMapConfig.makeEmpty(),
];

const PARSERS_BY_MODEL_NAME = new Map(
  objectValues(
    import.meta.glob<Record<string, unknown>>("../../../shared/models/**/*Parsers.ts", {
      eager: true,
    }),
  )
    .flatMap((module) => {
      return objectValues(module);
    })
    .filter((value): value is Parsers => {
      return isPlainObject(value) && "fromModelUpdateToDBUpdate" in value;
    })
    .map((parsers) => {
      return [parsers.modelName, parsers] as const;
    }),
);

function _makeValue({
  table,
  column,
}: Readonly<{ table: string; column: Column }>): unknown {
  if (column.enumValues) {
    return column.enumValues[0];
  }
  if (column.type.endsWith("[]")) {
    return column.type === "uuid[]" ? [ID] : ["Region 1", "b"];
  }
  switch (column.type) {
    case "uuid":
      return ID;
    case "boolean":
      return false;
    case "jsonb":
      return JSON_BY_COLUMN[`${table}.${column.name}`] ?? JSON_VALUE;
    case "timestamptz":
    case "timestamp with time zone":
      return TIME;
    case "bigint":
    case "integer":
    case "numeric":
    case "smallint":
      return 0;
    default:
      return "";
  }
}

/** A copy of a value as JSON, which is how a record is stored. */
function _toJsonCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function _makeStoredRow({
  table,
  isSparse,
}: Readonly<{ table: CatalogTable; isSparse: boolean }>): SyncRow {
  return makeObjectFromEntries(
    table.columns.map((column) => {
      const value =
        isSparse && column.nullable
          ? null
          : _makeValue({ table: table.name, column });
      return [column.name, value] as const;
    }),
  );
}

/** Nothing is ever compared with a record that nobody can edit or delete. */
function _canBeChanged(table: CatalogTable): boolean {
  return (
    table.deletable === true ||
    table.columns.some((column) => {
      return (
        column.writePolicy === "update_only" ||
        column.writePolicy.endsWith("_updatable")
      );
    })
  );
}

/** Drops empty names, because the server takes them for missing ones. */
function _withoutEmptyNames(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(_withoutEmptyNames);
  }
  if (!isPlainObject(value)) {
    return value;
  }
  return makeObjectFromEntries(
    Object.entries(value)
      .filter(([, item]) => {
        return item !== null && item !== undefined;
      })
      .map(([name, item]) => {
        return [name, _withoutEmptyNames(item)] as const;
      }),
  );
}

function _toComparable(row: SyncRow): SyncRow {
  return makeObjectFromEntries(
    Object.entries(row).map(([column, value]) => {
      return [column, _withoutEmptyNames(value)] as const;
    }),
  );
}

/** Deletes a record through its client, and returns what the server is told. */
async function _getSeenValues({
  table,
  parsers,
  record,
}: Readonly<{
  table: CatalogTable;
  parsers: Parsers;
  record: SyncRow;
}>): Promise<SyncRow> {
  const requests: Array<Read | Operation> = [];
  const client = createModelCrudClient<CrudModelSpec>({
    modelName: table.modelName,
    parsers,
    crudFunctions: bindCrud<SyncedSpec>(
      {
        modelName: table.modelName,
        tableName: table.name,
        dbTablePrimaryKey: table.primaryKey,
      },
      {
        request: async (request) => {
          requests.push(request);
          return { state: "waiting", rows: [] };
        },
        observe: () => {
          return () => {};
        },
      },
    ),
  });
  await client.delete({ from: record });
  const [operation] = requests;
  if (!operation || !("changes" in operation)) {
    throw new Error(`No delete was sent for ${table.name}`);
  }
  expect(operation.changes).toHaveLength(1);
  expect(operation.changes[0]!.key).toBe(ID);
  return operation.changes[0]!.from ?? {};
}

/** Reads a stored row, and checks that a delete names the same values. */
async function _expectSameWhenTurnedBack({
  table,
  stored,
}: Readonly<{ table: CatalogTable; stored: SyncRow }>): Promise<void> {
  const parsers = PARSERS_BY_MODEL_NAME.get(table.modelName);
  if (!parsers) {
    throw new Error(`No parsers for ${table.modelName}`);
  }
  const record = parsers.fromDBReadToModelRead(stored);
  const seenRows = await Promise.all(
    [record, _toJsonCopy(record)].map((copy) => {
      return _getSeenValues({ table, parsers, record: copy });
    }),
  );
  seenRows.forEach((from) => {
    expect(Object.keys(from).toSorted()).toEqual(
      Object.keys(stored).toSorted(),
    );
    expect(_toComparable(from)).toEqual(_toComparable(stored));
  });
}

describe("a stored record that is read and turned back", () => {
  const cases = CATALOG.tables.filter(_canBeChanged).flatMap((table) => {
    return [
      { name: table.name, table, isSparse: false, kind: "with every value" },
      { name: table.name, table, isSparse: true, kind: "with empty values" },
    ];
  });

  it.each(cases)("is the same in $name $kind", async ({ table, isSparse }) => {
    await _expectSameWhenTurnedBack({
      table,
      stored: _makeStoredRow({ table, isSparse }),
    });
  });

  it.each(MAP_CONFIGS)(
    "is the same for a map whose settings have version $version",
    async (config) => {
      const table = CATALOG.tables.find(propEq("name", "maps"))!;
      await _expectSameWhenTurnedBack({
        table,
        stored: {
          ..._makeStoredRow({ table, isSparse: false }),
          config: _toJsonCopy(config),
        },
      });
    },
  );

  it("is checked for every version of the map settings", () => {
    const { version: currentVersion } = AvaMapConfig.makeEmpty();
    expect(MAP_CONFIGS.map(prop("version"))).toEqual(
      Array.from({ length: currentVersion }, (_, index) => {
        return index + 1;
      }),
    );
  });
});
