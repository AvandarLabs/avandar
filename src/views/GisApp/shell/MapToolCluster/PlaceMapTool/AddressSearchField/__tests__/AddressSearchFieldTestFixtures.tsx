import { expect, vi } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import { AddressSearchCooldownProvider } from "../AddressSearchCooldownProvider";

const fieldMocks = vi.hoisted(() => {
  return { post: vi.fn() };
});
vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: fieldMocks.post } };
});

/** Request mock used by all field interaction tests. */
export const mocks = fieldMocks;

const { AddressSearchField } =
  await import("@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchField");

/** Current map viewport used as an optional address-search bias. */
export const BIAS_BOX = {
  /** Western longitude. */
  west: -74.1,
  /** Southern latitude. */
  south: 40.6,
  /** Eastern longitude. */
  east: -73.8,
  /** Northern latitude. */
  north: 40.9,
};
/** First matching public address. */
export const CANDIDATE = {
  /** Address shown to the user. */
  label: "350 West 46th Street, New York, NY 10036, United States of America",
  /** Latitude of the matching location. */
  latitude: 40.7603,
  /** Longitude of the matching location. */
  longitude: -73.9885,
  /** Provider confidence for this match. */
  confidence: 0.95,
};

/** A second match sharing the first label but at a different location. */
export const SECOND_CANDIDATE = {
  ...CANDIDATE,
  /** Distinct latitude to distinguish the otherwise identical label. */
  latitude: 40.7703,
};
/** Preview mock with explicit camera and cleanup actions. */
export const preview = vi.fn();

/** Mounts a field scoped to the current test. */
export function renderField(): ReturnType<typeof vi.fn> {
  const onPick = vi.fn();
  const scopeKey = expect.getState().currentTestName!;
  render(
    <AddressSearchCooldownProvider scopeKey={scopeKey}>
      <AddressSearchField
        getBiasBox={() => {
          return BIAS_BOX;
        }}
        previewAddress={preview}
        onPick={onPick}
      />
    </AddressSearchCooldownProvider>,
  );
  return onPick;
}

/** Changes the address without submitting. */
export function typeAddress(text: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: "Search an address" }), {
    target: { value: text },
  });
}

/** Submits the address with Enter. */
export function searchAddress(text: string): void {
  typeAddress(text);
  fireEvent.keyDown(
    screen.getByRole("textbox", { name: "Search an address" }),
    {
      key: "Enter",
    },
  );
}

/** Advances search timers while flushing React updates. */
export async function advanceSearchTimers(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

/** Waits for the regular first match to render. */
export async function findCandidate(): Promise<HTMLElement> {
  return await screen.findByRole(
    "button",
    { name: CANDIDATE.label },
    { timeout: 2000 },
  );
}

/** Resets the mocks before a new field test. */
export function resetAddressFieldMocks(): void {
  preview.mockReset();
  preview.mockImplementation(() => {
    return { inView: false, show: vi.fn(), clear: vi.fn() };
  });
  mocks.post.mockReset();
  mocks.post.mockResolvedValue({ candidates: [CANDIDATE] });
}
