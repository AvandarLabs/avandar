import { CURRENT_SCHEMA_VERSION } from "@/views/DashboardApp/AvaPage/migrations/config";
import { getVersionFromAvaPageData } from "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData";
import type {
  AvaPageData,
  AvaPageGenericData,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { Get } from "type-fest";

type MigrationFunction<
  InputData extends AvaPageGenericData,
  OutputData extends AvaPageGenericData,
> = (data: InputData) => OutputData;

type AvaPageGenericDataWithSchemaVersion = AvaPageGenericData & {
  root: { props?: { schemaVersion: number } };
};

/* oxlint-disable-next-line typescript/no-explicit-any --
   Holds migrations between any two page data versions */
type AnyAvaPageDataVersionMigration = AvaPageDataMigration<any, any>;

/** Public type for ava page data migration. */
export type AvaPageDataMigration<
  DownVersionData extends AvaPageGenericData,
  UpVersionData extends AvaPageGenericDataWithSchemaVersion,
> = {
  downgradedVersion: Get<DownVersionData, "root.props.schemaVersion">;
  upgradedVersion: NonNullable<Get<UpVersionData, "root.props.schemaVersion">>;
  upgrade: MigrationFunction<DownVersionData, UpVersionData>;
  downgrade: MigrationFunction<UpVersionData, DownVersionData>;
};

/**
 * Contract for registering and applying AvaPageData version migrations.
 * Used as the return type of `createAvaPageDataMigrator`.
 */
type IAvaPageDataMigrator = {
  /**
   * Registers a list of migrations.
   * @param migrations The migrations to register.
   */
  registerMigrations: (
    migrations: readonly AnyAvaPageDataVersionMigration[],
  ) => void;

  /**
   * Upgrades the AvaPageData data to the latest version.
   * If the data object is already at the latest version, it will return the
   * data object unchanged.
   * @param data The AvaPageData object to upgrade.
   */
  upgrade: (data: AvaPageGenericData) => AvaPageData;

  /**
   * Upgrades a AvaPageData object by a single verison.
   * If the data object is already at the latest version, it will return the
   * data object unchanged.
   * @param data The AvaPageData object to upgrade.
   */
  upgradeOnce: (data: AvaPageGenericData) => AvaPageGenericData;

  /**
   * Downgrades a AvaPageData object by a single verison.
   * If the data object is already at the first version, it will return the
   * data object unchanged.
   * @param data The AvaPageData object to downgrade.
   */
  downgradeOnce: (
    data: AvaPageGenericDataWithSchemaVersion,
  ) => AvaPageGenericData;
};

function _upgradeToLatest({
  data,
  upgradeOnce,
}: {
  data: AvaPageGenericData;
  upgradeOnce: (input: AvaPageGenericData) => AvaPageGenericData;
}): AvaPageData {
  let upgradedData = data;
  while (getVersionFromAvaPageData(upgradedData) !== CURRENT_SCHEMA_VERSION) {
    upgradedData = upgradeOnce(upgradedData);
  }
  return upgradedData as AvaPageData;
}

function _downgradeDataOnce({
  downgradeMap,
  data,
}: {
  downgradeMap: ReadonlyMap<number, AnyAvaPageDataVersionMigration>;
  data: AvaPageGenericDataWithSchemaVersion;
}): AvaPageGenericData {
  const version = getVersionFromAvaPageData(data);
  if (version === undefined) {
    // Return the data unchanged if it has no version (the initial version).
    return data;
  }
  if (!downgradeMap.has(version)) {
    throw new Error(`No downgrade migration found for version ${version}`);
  }
  const migration = downgradeMap.get(version)!;
  return migration.downgrade(data);
}

function createAvaPageDataMigrator(): IAvaPageDataMigrator {
  // map migrations by their `downgradedVersion`
  const _upgradeMap: Map<number | undefined, AnyAvaPageDataVersionMigration> =
    new Map();

  // map migrations by their `upgradedVersion`
  const _downgradeMap: Map<number, AnyAvaPageDataVersionMigration> = new Map();

  const _upgradeOnce = (data: AvaPageGenericData): AvaPageGenericData => {
    const version = getVersionFromAvaPageData(data);
    if (version === CURRENT_SCHEMA_VERSION) {
      return data;
    }
    if (!_upgradeMap.has(version)) {
      throw new Error(`No upgrade migration found for version ${version}`);
    }
    return _upgradeMap.get(version)!.upgrade(data);
  };

  return {
    registerMigrations: (
      migrations: readonly AnyAvaPageDataVersionMigration[],
    ) => {
      migrations.forEach((migration) => {
        _upgradeMap.set(migration.downgradedVersion, migration);
        _downgradeMap.set(migration.upgradedVersion, migration);
      });
    },
    upgrade: (data: AvaPageGenericData): AvaPageData => {
      return _upgradeToLatest({ data, upgradeOnce: _upgradeOnce });
    },
    upgradeOnce: _upgradeOnce,
    downgradeOnce: (data: AvaPageGenericDataWithSchemaVersion) => {
      return _downgradeDataOnce({ downgradeMap: _downgradeMap, data });
    },
  };
}

/** Ava page data migrator available to migrations callers. */
export const AvaPageDataMigrator = createAvaPageDataMigrator();
