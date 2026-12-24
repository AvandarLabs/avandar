import { expect, vi } from "vitest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  PlaceDraft,
  PlaceToolController,
} from "@/views/GisApp/places/PlaceTool.types";

/** Places dataset ID used by the test controller. */
export const DATASET_ID = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
/** Blank draft for adding a place. */
export const NEW_DRAFT: PlaceDraft = {
  datasetId: undefined,
  placeId: undefined,
  coordinate: undefined,
  values: { name: "", address: "", startsAt: "", endsAt: "", notes: "" },
  isAddressFromSearch: false,
};

/** Creates a configurable controller double for the place tool. */
export function createController(
  overrides: Partial<PlaceToolController> = {},
): PlaceToolController {
  return {
    state: {
      draft: undefined,
      startNew: vi.fn(),
      startEdit: vi.fn(),
      startMove: vi.fn(),
      onPlacePicked: vi.fn(),
      onSearchResultPicked: vi.fn(),
      clearCoordinate: vi.fn(),
      close: vi.fn(),
    },
    isArmed: false,
    isSaving: false,
    targetDatasetId: undefined,
    placesDatasetOptions: [],
    searchScopeKey: expect.getState().currentTestName!,
    previewAddress: () => {
      return { inView: false, show: vi.fn(), clear: vi.fn() };
    },
    getBiasBox: () => {
      return undefined;
    },
    armMapPick: vi.fn(),
    createPlacesDataset: vi.fn(),
    addPlacesLayer: vi.fn(),
    savePlace: vi.fn(),
    featureActions: {
      placesDatasetIds: new Set(),
      onEdit: vi.fn(),
      onMove: vi.fn(),
      onDelete: vi.fn(),
    },
    ...overrides,
  };
}

/** Creates a controller with the given active place draft. */
export function createControllerWithDraft({
  draft,
  overrides = {},
}: {
  draft: PlaceDraft;
  overrides?: Partial<PlaceToolController>;
}): PlaceToolController {
  const controller = createController(overrides);
  return { ...controller, state: { ...controller.state, draft } };
}
