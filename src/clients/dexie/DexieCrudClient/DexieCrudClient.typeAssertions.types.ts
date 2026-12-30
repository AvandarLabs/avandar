import type { DexieCrudModelSpec } from "@/clients/dexie/DexieCrudClient/DexieCrudClient.types";

/** Valid scalar model primary keys name a database read field. */
type ValidScalarModelPrimaryKey = DexieCrudModelSpec<{
  modelName: "ValidScalarModelPrimaryKey";
  primaryKey: "dataPageId";
  primaryKeyType: string;
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: string };
    DBUpdate: Partial<{ dataPageId: string; datasetId: string }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: string };
    Update: Partial<{ dataPageId: string; datasetId: string }>;
  };
}>;

/** Valid compound model primary keys name at least two database read fields. */
type ValidCompoundModelPrimaryKey = DexieCrudModelSpec<{
  modelName: "ValidCompoundModelPrimaryKey";
  primaryKey: ["dataPageId", "datasetId"];
  primaryKeyType: [string, number];
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: number };
    DBUpdate: Partial<{ dataPageId: string; datasetId: number }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: number };
    Update: Partial<{ dataPageId: string; datasetId: number }>;
  };
}>;

// @ts-expect-error Scalar model keys cannot use compound key values.
type ScalarPathCompoundValue = DexieCrudModelSpec<{
  modelName: "ScalarPathCompoundValue";
  primaryKey: "dataPageId";
  primaryKeyType: [string, number];
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: number };
    DBUpdate: Partial<{ dataPageId: string; datasetId: number }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: number };
    Update: Partial<{ dataPageId: string; datasetId: number }>;
  };
}>;

// @ts-expect-error Compound model keys cannot use scalar key values.
type CompoundPathScalarValue = DexieCrudModelSpec<{
  modelName: "CompoundPathScalarValue";
  primaryKey: ["dataPageId", "datasetId"];
  primaryKeyType: string;
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: number };
    DBUpdate: Partial<{ dataPageId: string; datasetId: number }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: number };
    Update: Partial<{ dataPageId: string; datasetId: number }>;
  };
}>;

// @ts-expect-error Compound key values must follow the selected DBRead order.
type CompoundPathWrongValueOrder = DexieCrudModelSpec<{
  modelName: "CompoundPathWrongValueOrder";
  primaryKey: ["dataPageId", "datasetId"];
  primaryKeyType: [number, string];
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: number };
    DBUpdate: Partial<{ dataPageId: string; datasetId: number }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: number };
    Update: Partial<{ dataPageId: string; datasetId: number }>;
  };
}>;

// @ts-expect-error Model scalar keys must exist on the DBRead shape.
type MisspelledModelPrimaryKey = DexieCrudModelSpec<{
  modelName: "MisspelledModelPrimaryKey";
  primaryKey: "dashbordId";
  primaryKeyType: string;
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: string };
    DBUpdate: Partial<{ dataPageId: string; datasetId: string }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: string };
    Update: Partial<{ dataPageId: string; datasetId: string }>;
  };
}>;

// @ts-expect-error Compound model keys require at least two DBRead fields.
type EmptyCompoundModelPrimaryKey = DexieCrudModelSpec<{
  modelName: "EmptyCompoundModelPrimaryKey";
  primaryKey: [];
  primaryKeyType: [string, string];
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: string };
    DBUpdate: Partial<{ dataPageId: string; datasetId: string }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: string };
    Update: Partial<{ dataPageId: string; datasetId: string }>;
  };
}>;

// @ts-expect-error Compound model keys require at least two DBRead fields.
type SingleMemberCompoundModelPrimaryKey = DexieCrudModelSpec<{
  modelName: "SingleMemberCompoundModelPrimaryKey";
  primaryKey: ["dataPageId"];
  primaryKeyType: [string, string];
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: string };
    DBUpdate: Partial<{ dataPageId: string; datasetId: string }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: string };
    Update: Partial<{ dataPageId: string; datasetId: string }>;
  };
}>;

// @ts-expect-error Compound model keys must exist on the DBRead shape.
type MissingCompoundMemberModelPrimaryKey = DexieCrudModelSpec<{
  modelName: "MissingCompoundMemberModelPrimaryKey";
  primaryKey: ["dataPageId", "missingId"];
  primaryKeyType: [string, string];
  dbTypes: {
    DBRead: { dataPageId: string; datasetId: string };
    DBUpdate: Partial<{ dataPageId: string; datasetId: string }>;
  };
  modelTypes: {
    Read: { dataPageId: string; datasetId: string };
    Update: Partial<{ dataPageId: string; datasetId: string }>;
  };
}>;

/** Compile-time coverage for valid and invalid Dexie model primary keys. */
export type DexieCrudModelSpecTypeAssertions =
  | ValidScalarModelPrimaryKey
  | ValidCompoundModelPrimaryKey
  | ScalarPathCompoundValue
  | CompoundPathScalarValue
  | CompoundPathWrongValueOrder
  | MisspelledModelPrimaryKey
  | EmptyCompoundModelPrimaryKey
  | SingleMemberCompoundModelPrimaryKey
  | MissingCompoundMemberModelPrimaryKey;
