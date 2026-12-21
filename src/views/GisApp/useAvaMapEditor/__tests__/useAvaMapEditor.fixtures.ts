/**
 * Shared mocks and map fixtures for the useAvaMapEditor tests. Each test file
 * points its `vi.mock` factories at the mock modules exported here, so every
 * suite asserts against the same mock functions.
 */
import { Model } from "@avandar/models";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Stands in for `AvaMapClient.saveMapConfig`. */
export const saveMapConfigMock = vi.fn();

/** Stands in for `AvaQueryClient.invalidateQueries`. */
export const invalidateQueriesMock = vi.fn();

/** Stands in for `error` on every logger the editor names. */
export const loggerErrorMock = vi.fn();

/** Stands in for `notifyError`. */
export const notifyErrorMock = vi.fn();

/** Replaces `@/clients/maps/AvaMapClient/AvaMapClient`. */
export const AvaMapClientMockModule = {
  /** Saves through `saveMapConfigMock` and serves the map list query key. */
  AvaMapClient: {
    saveMapConfig: saveMapConfigMock,
    QueryKeys: {
      getAll: (): string[] => {
        return ["AvaMap", "getAll"];
      },
    },
  },
};

/** Replaces `@/config/AvaQueryClient`. */
export const AvaQueryClientMockModule = {
  /** Invalidates through `invalidateQueriesMock`. */
  AvaQueryClient: { invalidateQueries: invalidateQueriesMock },
};

type LoggerMock = {
  appendName: () => LoggerMock;
  error: typeof loggerErrorMock;
};

const LOGGER_MOCK: LoggerMock = {
  appendName: () => {
    return LOGGER_MOCK;
  },
  error: loggerErrorMock,
};

/** Replaces `@/utils/Logger`. */
export const LoggerMockModule = {
  /** Logs errors through `loggerErrorMock`, whatever name it is given. */
  Logger: LOGGER_MOCK,
};

/** Creates a persisted map fixture with non-default editor state. */
export function createAvaMapFixture(): AvaMap.T {
  const config = {
    ...AvaMapConfig.makeEmpty(),
    basemap: { type: "none" as const, background: "#123456" },
    view: { center: [12, 34] as [number, number], zoom: 7 },
    layers: [MapLayer.makeEmpty("Persisted layer")],
  };

  return Model.make("AvaMap", {
    id: uuid<AvaMap.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    createdAt: "2026-08-14T00:00:00.000Z",
    updatedAt: "2026-08-14T00:00:00.000Z",
    name: "Persisted response map",
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config,
  });
}

/** Resets every mock and makes saves succeed with a newer revision. */
export function resetEditorMocks(): void {
  saveMapConfigMock.mockReset();
  invalidateQueriesMock.mockReset();
  loggerErrorMock.mockReset();
  notifyErrorMock.mockReset();
  saveMapConfigMock.mockImplementation(async (params: { mapId: AvaMap.Id }) => {
    return {
      ...createAvaMapFixture(),
      id: params.mapId,
      updatedAt: "2026-08-14T00:01:00.000Z",
    };
  });
}
