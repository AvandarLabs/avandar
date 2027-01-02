/**
 * The made-up dataset the Find locations tests share: its people, columns,
 * rows, addresses, saved settings, and the run they add up to.
 */
import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type {
  AddressSettingsDraft,
  RunSummary,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";

const CREATED_AT = "2026-12-20T10:00:00.000Z";

/** Microsecond precision, which a round trip through `Date` would drop. */
const BINDING_SAVED_AT = "2026-12-20T10:00:00.123456+00:00";

/** The dataset, workspace, person, and run every flow test uses. */
export const TEST_DATASET_ID = uuid<Dataset.Id>();
/** The workspace of the test dataset. */
export const TEST_WORKSPACE_ID = uuid<Workspace.Id>();
/** The signed-in person. */
export const TEST_USER_ID: string = uuid();
/** The run a start returns. */
export const TEST_JOB_ID = uuid<BackgroundJob.Id>();
/** The id of the saved address settings. */
export const TEST_BINDING_ID = uuid<DatasetGeocodingBinding.Id>();
/** The agreement a run is started under. */
export const TEST_AGREEMENT_ID: string = uuid();

/** Builds one text column of the test dataset. */
export function makeAddressColumn(options: {
  name: string;
  columnIdx: number;
  isDictionaryCopy?: boolean;
}): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    name: options.name,
    originalName: options.name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: options.columnIdx,
    dictionaryBindingId: options.isDictionaryCopy
      ? uuid<DictionaryBinding.Id>()
      : undefined,
  });
}

/** A column that is not part of the address. */
export const SITE_COLUMN = makeAddressColumn({ name: "site", columnIdx: 0 });
/** The most specific address column. */
export const STREET_COLUMN = makeAddressColumn({
  name: "street",
  columnIdx: 1,
});
/** The middle address column. */
export const DISTRICT_COLUMN = makeAddressColumn({
  name: "district",
  columnIdx: 2,
});
/** The least specific address column. */
export const CITY_COLUMN = makeAddressColumn({ name: "city", columnIdx: 3 });

/** The test dataset's columns in stored order. */
export const TEST_COLUMNS: readonly DatasetColumn.T[] = [
  SITE_COLUMN,
  STREET_COLUMN,
  DISTRICT_COLUMN,
  CITY_COLUMN,
];

/** The three columns saved settings add and fill, after the stored ones. */
export const LATITUDE_COLUMN = makeAddressColumn({
  name: "latitude",
  columnIdx: 4,
});
/** The column saved settings fill with longitudes. */
export const LONGITUDE_COLUMN = makeAddressColumn({
  name: "longitude",
  columnIdx: 5,
});
/** The column saved settings fill with match quality. */
export const LOCATION_MATCH_COLUMN = makeAddressColumn({
  name: "location_match",
  columnIdx: 6,
});

/** Made-up rows of the test dataset, keyed by stored column name. */
export const TEST_ROWS: ReadonlyArray<Readonly<Record<string, string>>> = [
  {
    site: "North post",
    street: "Calle Falsa 123",
    district: "Miraflores",
    city: "Lima",
  },
  {
    site: "South post",
    street: "Avenida Inventada 456",
    district: "Barranco",
    city: "Lima",
  },
  {
    site: "East post",
    street: "Calle Falsa 123",
    district: "Miraflores",
    city: "Lima",
  },
  { site: "West post", street: "", district: "San Isidro", city: "Lima" },
];

/** Saved settings that read street, district, and city in Peru. */
export function makeSavedSettings(
  overrides: Partial<SavedAddressSettings> = {},
): SavedAddressSettings {
  return Model.make("DatasetGeocodingBinding", {
    id: TEST_BINDING_ID,
    datasetId: TEST_DATASET_ID,
    workspaceId: TEST_WORKSPACE_ID,
    consentedBy: TEST_USER_ID as User.Id,
    createdAt: BINDING_SAVED_AT,
    consentedAt: BINDING_SAVED_AT,
    updatedAt: BINDING_SAVED_AT,
    addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
    latitudeColumnId: LATITUDE_COLUMN.id,
    longitudeColumnId: LONGITUDE_COLUMN.id,
    matchColumnId: LOCATION_MATCH_COLUMN.id,
    countryCode: "pe",
    language: "en",
    ...overrides,
  });
}

/** A one-level chain: the address plus the country's English name. */
export function makeChain(options: {
  addressText: string;
  firstLevel?: number;
}): GeocodeChain {
  return {
    addressKey: options.addressText.toLowerCase(),
    addressText: options.addressText,
    levels: [
      { level: options.firstLevel ?? 0, text: `${options.addressText}, Peru` },
    ],
  };
}

/** The address that two test rows share. */
export const CALLE_FALSA_CHAIN = makeChain({
  addressText: "Calle Falsa 123, Miraflores, Lima",
});
/** The address of one test row. */
export const AVENIDA_CHAIN = makeChain({
  addressText: "Avenida Inventada 456, Barranco, Lima",
});
/** An address with no street, so it starts at level 1. */
export const SAN_ISIDRO_CHAIN = makeChain({
  addressText: "San Isidro, Lima",
  firstLevel: 1,
});

/** The test dataset's three distinct addresses, in row order. */
export const TEST_CHAINS: readonly GeocodeChain[] = [
  CALLE_FALSA_CHAIN,
  AVENIDA_CHAIN,
  SAN_ISIDRO_CHAIN,
];

/** How many test rows share each address. */
export const TEST_ROW_COUNT_BY_ADDRESS_KEY: Readonly<Record<string, number>> = {
  [CALLE_FALSA_CHAIN.addressKey]: 2,
  [AVENIDA_CHAIN.addressKey]: 1,
  [SAN_ISIDRO_CHAIN.addressKey]: 1,
};

/** The draft for street, district, and city in Peru, matched in English. */
export const TEST_DRAFT: AddressSettingsDraft = {
  addressColumnIds: [STREET_COLUMN.id, DISTRICT_COLUMN.id, CITY_COLUMN.id],
  countryCode: "pe",
  language: "en",
};

/** The summary of a dataset with nothing located yet. */
export function makeRunSummary(
  overrides: Partial<RunSummary> = {},
): RunSummary {
  return {
    countryCode: "pe",
    language: "en",
    chains: TEST_CHAINS,
    chainsRefusal: undefined,
    rowCountByAddressKey: TEST_ROW_COUNT_BY_ADDRESS_KEY,
    rowCount: 4,
    distinctAddressCount: 3,
    alreadyFoundCount: 0,
    addressesToFindCount: 3,
    lookupsNeededCount: 3,
    remainingLookups: 500,
    isChangingAddress: false,
    ...overrides,
  };
}

/** A confident building match for `text`, inside Lima. */
export function makeCandidate(options: {
  text: string;
  confidence?: number;
  resultType?: string;
}): GeocodeCandidate {
  return {
    label: `${options.text} (matched)`,
    latitude: -12.12,
    longitude: -77.03,
    confidence: options.confidence ?? 0.9,
    resultType: options.resultType ?? "building",
  };
}
