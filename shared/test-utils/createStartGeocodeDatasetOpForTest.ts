import type {
  ExpectedGeocodeBinding,
  StartGeocodeDatasetOp,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

/**
 * Creates a valid request to start finding a dataset's locations, with two
 * made-up addresses and settings whose timestamp carries microseconds.
 * Test-only. Use it wherever a job request crosses a boundary, for example
 * in wire, HTTP, transport and desktop handler tests, and override one field
 * to make the request invalid.
 */
export function createStartGeocodeDatasetOpForTest(
  overrides: Readonly<Partial<StartGeocodeDatasetOp>> = {},
): StartGeocodeDatasetOp {
  const datasetId =
    "66666666-6666-4666-8666-666666666666" as ExpectedGeocodeBinding["datasetId"];
  return {
    kind: "startGeocodeDataset",
    datasetId,
    chains: [
      {
        addressKey: "calle falsa 123, lima",
        addressText: "Calle Falsa 123, Lima",
        levels: [
          { level: 0, text: "Calle Falsa 123, Lima, Peru" },
          { level: 1, text: "Lima, Peru" },
        ],
      },
      {
        addressKey: "barranco",
        addressText: "Barranco",
        levels: [{ level: 1, text: "Barranco, Peru" }],
      },
    ],
    expectedBinding: {
      id: "77777777-7777-4777-8777-777777777777" as ExpectedGeocodeBinding["id"],
      updatedAt: "2026-12-20T10:00:00.123456+00:00",
      datasetId,
      workspaceId:
        "55555555-5555-4555-8555-555555555555" as ExpectedGeocodeBinding["workspaceId"],
      addressColumnIds: [
        "99999999-9999-4999-8999-999999999999",
        "88888888-8888-4888-8888-888888888888",
      ] as ExpectedGeocodeBinding["addressColumnIds"],
      countryCode: "pe",
      language: "es",
    },
    ...overrides,
  };
}
