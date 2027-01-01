/**
 * Location catalog test doubles that report no location settings and no found
 * locations, for tests exercising QETL queries without location columns.
 * Return these constants from `vi.mock(...)` factories targeting
 * `DatasetGeocodingBindingClient` and `GeocodedAddressClient`.
 */

/** `DatasetGeocodingBindingClient` module stub holding no location settings. */
export const NO_LOCATION_SETTINGS_CLIENT_MODULE = {
  /** Location settings client that reports no settings for any dataset. */
  DatasetGeocodingBindingClient: {
    QueryKeys: {
      getByDatasetId: (
        params?: Readonly<{ datasetId: string }>,
      ): readonly unknown[] => {
        return ["DatasetGeocodingBindingClient", "getByDatasetId", params];
      },
      getAll: (): readonly string[] => {
        return ["DatasetGeocodingBindingClient", "getAll"];
      },
    },
    getByDatasetId: async (): Promise<undefined> => {
      return undefined;
    },
    getAll: async (): Promise<never[]> => {
      return [];
    },
    getOne: async (): Promise<undefined> => {
      return undefined;
    },
    withCache: (): {
      withEnsureQueryData: () => {
        getByDatasetId: () => Promise<undefined>;
        getAll: () => Promise<never[]>;
      };
      withFetchQuery: () => {
        getByDatasetId: () => Promise<undefined>;
        getAll: () => Promise<never[]>;
      };
    } => {
      const methods = {
        getByDatasetId: async (): Promise<undefined> => {
          return undefined;
        },
        getAll: async (): Promise<never[]> => {
          return [];
        },
      };
      return {
        withEnsureQueryData: () => {
          return methods;
        },
        withFetchQuery: () => {
          return methods;
        },
      };
    },
  },
};

/** `GeocodedAddressClient` module stub holding no found locations. */
export const NO_FOUND_LOCATIONS_CLIENT_MODULE = {
  /** Found-locations client that reports an empty row set for any dataset. */
  GeocodedAddressClient: {
    QueryKeys: {
      getAllByDatasetId: (
        params?: Readonly<{ datasetId: string }>,
      ): readonly unknown[] => {
        return ["GeocodedAddressClient", "getAllByDatasetId", params];
      },
    },
    getAllByDatasetId: async (): Promise<never[]> => {
      return [];
    },
    withCache: (): {
      withEnsureQueryData: () => {
        getAllByDatasetId: () => Promise<never[]>;
      };
      withFetchQuery: () => {
        getAllByDatasetId: () => Promise<never[]>;
      };
    } => {
      const methods = {
        getAllByDatasetId: async (): Promise<never[]> => {
          return [];
        },
      };
      return {
        withEnsureQueryData: () => {
          return methods;
        },
        withFetchQuery: () => {
          return methods;
        },
      };
    },
  },
};
