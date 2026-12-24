import { describe, expect, it, vi } from "vitest";
import { GeocodeRequestError } from "$/ServerApiClient";
import { i18n } from "@/i18n/i18n";
import { act, fireEvent, render, screen } from "@/test-utils";
import {
  DATASET_ID,
  NEW_DRAFT,
  createController,
  createControllerWithDraft,
} from "./PlaceMapToolTestFixtures";

const mocks = vi.hoisted(() => {
  return { post: vi.fn() };
});

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: mocks.post } };
});

const { AddressSearchCooldownProvider } =
  await import("../AddressSearchField/AddressSearchCooldownProvider");

const { PlaceLocationStep } = await import("../PlaceLocationStep");

const { PlaceMapTool } =
  await import("@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceMapTool");

async function _advance(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

describe("PlaceMapTool", () => {
  it("opens a new place from the tool button", () => {
    const controller = createController();
    render(<PlaceMapTool controller={controller} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a place" }));
    expect(controller.state.startNew).toHaveBeenCalled();
  });

  it("asks for a places dataset first, suggesting Exposure sites", () => {
    const controller = createControllerWithDraft({ draft: NEW_DRAFT });
    render(<PlaceMapTool controller={controller} />);
    expect(
      screen.getByRole("textbox", { name: "New places dataset name" }),
    ).toHaveValue("Exposure sites");
    fireEvent.click(
      screen.getByRole("button", { name: "Create places dataset" }),
    );
    expect(controller.createPlacesDataset).toHaveBeenCalledWith(
      "Exposure sites",
    );
  });

  it("waits for a map click when asked", () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    fireEvent.click(screen.getByRole("button", { name: "Click the map" }));
    expect(controller.armMapPick).toHaveBeenCalled();
  });

  it("uses typed coordinates as the place's location", () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    const input = screen.getByRole("textbox", {
      name: "Latitude and longitude",
    });
    fireEvent.change(input, { target: { value: "40.7603, -73.9885" } });
    fireEvent.submit(input.closest("form")!);
    expect(controller.state.onPlacePicked).toHaveBeenCalledWith({
      latitude: 40.7603,
      longitude: -73.9885,
    });
  });

  it("explains a typed value that is not a coordinate", () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    const input = screen.getByRole("textbox", {
      name: "Latitude and longitude",
    });
    fireEvent.change(input, { target: { value: "WD-10" } });
    fireEvent.submit(input.closest("form")!);
    expect(
      screen.getByText(
        "Type a latitude and longitude, like 40.7603, -73.9885.",
      ),
    ).toBeVisible();
    expect(controller.state.onPlacePicked).not.toHaveBeenCalled();
  });

  it("shows the place form once the place has a location", () => {
    const controller = createControllerWithDraft({
      draft: {
        ...NEW_DRAFT,
        coordinate: { latitude: 40.7603, longitude: -73.9885 },
      },
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    expect(screen.getByRole("textbox", { name: /Place name/ })).toBeVisible();
  });

  it("anchors the popover to the tool button", () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    const trigger = screen.getByRole("button", { name: "Add a place" });
    const dropdownId = trigger.getAttribute("aria-controls");
    expect(dropdownId).toBeTruthy();
    expect(document.getElementById(dropdownId!)).toContainElement(
      screen.getByRole("button", { name: "Click the map" }),
    );
  });

  it("hides the tool's tooltip while the popover is open", async () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Add a place" }));
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("titles the popover for a new place", () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    expect(screen.getByRole("dialog", { name: "Add a place" })).toBeVisible();
  });

  it("titles the popover for an existing place", () => {
    const controller = createControllerWithDraft({
      draft: { ...NEW_DRAFT, datasetId: DATASET_ID, placeId: "place-1" },
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(<PlaceMapTool controller={controller} />);
    expect(screen.getByRole("dialog", { name: "Edit place" })).toBeVisible();
  });

  it.each(["scope", "close", "coordinates", "map click"] as const)(
    "aborts a pending address search on %s",
    async (exit) => {
      mocks.post.mockReset();
      mocks.post.mockReturnValue(new Promise(() => {}));
      const controller = createControllerWithDraft({
        draft: NEW_DRAFT,
        overrides: { targetDatasetId: DATASET_ID },
      });
      const { rerender } = render(<PlaceMapTool controller={controller} />);
      const input = screen.getByRole("textbox", { name: "Search an address" });
      fireEvent.change(input, { target: { value: "W 46th St" } });
      fireEvent.keyDown(input, { key: "Enter" });
      const signal: AbortSignal = mocks.post.mock.calls[0]?.[0].signal;
      expect(signal.aborted).toBe(false);
      const updatedController = {
        ...controller,
        searchScopeKey:
          exit === "scope" ? "other-scope" : controller.searchScopeKey,
        isArmed: exit === "map click",
        state: {
          ...controller.state,
          draft:
            exit === "close"
              ? undefined
              : exit === "coordinates"
                ? { ...NEW_DRAFT, coordinate: { latitude: 40, longitude: -73 } }
                : NEW_DRAFT,
        },
      };
      expect(
        screen.getByRole("button", { name: "Click the map" }),
      ).toBeEnabled();
      expect(
        screen.getByRole("textbox", { name: "Latitude and longitude" }),
      ).toBeEnabled();
      rerender(<PlaceMapTool controller={updatedController} />);
      expect(signal.aborted).toBe(true);
      rerender(<PlaceMapTool controller={controller} />);
      expect(
        screen.getByRole("textbox", { name: "Search an address" }),
      ).toHaveValue("");
      expect(mocks.post).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["Search", "Try again"])(
    "closes on Escape after %s starts a search from the keyboard",
    async (name) => {
      mocks.post.mockReset();
      mocks.post.mockRejectedValueOnce(new GeocodeRequestError(504));
      const controller = createControllerWithDraft({
        draft: NEW_DRAFT,
        overrides: { targetDatasetId: DATASET_ID },
      });
      render(<PlaceMapTool controller={controller} />);
      const input = screen.getByRole("textbox", { name: "Search an address" });
      fireEvent.change(input, { target: { value: "W 46th St" } });
      fireEvent.keyDown(input, { key: "Enter" });
      // Without real layout the popover hides once it is positioned.
      await screen.findByRole("button", { name: "Try again", hidden: true });
      mocks.post.mockReturnValue(new Promise(() => {}));
      const button = screen.getByRole("button", { name, hidden: true });
      button.focus();
      fireEvent.click(button);
      expect(mocks.post).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("dialog", { hidden: true })).toContainElement(
        document.activeElement as HTMLElement,
      );
      // Browsers drop focus from a disabled button. The test DOM does not.
      expect(document.activeElement).toBeEnabled();
      expect(controller.state.close).not.toHaveBeenCalled();
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(controller.state.close).toHaveBeenCalledTimes(1);
    },
  );

  it("clears the current search on locale change and sends zh for both Chinese locales", async () => {
    mocks.post.mockReset();
    mocks.post.mockReturnValue(new Promise(() => {}));
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    render(
      <AddressSearchCooldownProvider scopeKey={controller.searchScopeKey}>
        <PlaceLocationStep controller={controller} />
      </AddressSearchCooldownProvider>,
    );
    try {
      for (const locale of ["zh-Hans", "zh-Hant"]) {
        await act(async () => {
          i18n.loadAndActivate({ locale, messages: {} });
        });
        const input = screen.getByRole("textbox", {
          name: "Search an address",
        });
        expect(input).toHaveValue("");
        fireEvent.change(input, { target: { value: "北京市" } });
        fireEvent.keyDown(input, { key: "Enter" });
        expect(mocks.post.mock.lastCall?.[0].body.lang).toBe("zh");
      }
      expect(mocks.post.mock.calls[0]?.[0].signal.aborted).toBe(true);
      expect(mocks.post).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => {
        i18n.activate("en");
      });
    }
  });

  it.each(["close", "locale"])(
    "preserves an outstanding cooldown across %s",
    async (exit) => {
      vi.useFakeTimers();
      mocks.post.mockReset();
      mocks.post.mockRejectedValueOnce(new GeocodeRequestError(429, 15));
      const controller = createControllerWithDraft({
        draft: NEW_DRAFT,
        overrides: { targetDatasetId: DATASET_ID },
      });
      const { rerender } = render(<PlaceMapTool controller={controller} />);
      try {
        const input = screen.getByLabelText("Search an address");
        fireEvent.change(input, { target: { value: "W 46th St" } });
        fireEvent.keyDown(input, { key: "Enter" });
        await _advance(1000);
        expect(screen.getByText("Search").closest("button")).toHaveAttribute(
          "aria-disabled",
          "true",
        );
        if (exit === "close") {
          rerender(
            <PlaceMapTool
              controller={{
                ...controller,
                state: { ...controller.state, draft: undefined },
              }}
            />,
          );
          rerender(<PlaceMapTool controller={controller} />);
        } else {
          await act(async () => {
            i18n.loadAndActivate({ locale: "zh-Hans", messages: {} });
          });
          // WorkspaceI18nProvider keys the entire GIS subtree by locale.
          rerender(
            <PlaceMapTool key="locale-remount" controller={controller} />,
          );
        }
        await _advance(100);
        const reopenedInput = screen.getByLabelText("Search an address");
        expect(reopenedInput).toHaveValue("");
        expect(screen.queryByText("Try again")).toBeNull();
        expect(screen.getByRole("status", { hidden: true })).toHaveTextContent(
          "Too many searches",
        );
        fireEvent.change(reopenedInput, {
          target: { value: "Another address" },
        });
        fireEvent.keyDown(reopenedInput, { key: "Enter" });
        expect(mocks.post).toHaveBeenCalledTimes(1);
        await _advance(13_900);
        expect(screen.getByRole("status", { hidden: true })).toHaveTextContent(
          "try again now",
        );
        expect(
          screen.getByText("Search").closest("button"),
        ).not.toHaveAttribute("aria-disabled");
        expect(mocks.post).toHaveBeenCalledTimes(1);
        rerender(<PlaceMapTool key="after-expiry" controller={controller} />);
        expect(
          screen.getByText("Search").closest("button"),
        ).not.toHaveAttribute("aria-disabled");
        expect(
          screen.getByRole("status", { hidden: true }),
        ).toBeEmptyDOMElement();
      } finally {
        await act(async () => {
          i18n.activate("en");
        });
        vi.useRealTimers();
      }
    },
  );

  it("does not carry a cooldown into another search scope", async () => {
    vi.useFakeTimers();
    mocks.post.mockReset();
    mocks.post.mockRejectedValueOnce(new GeocodeRequestError(429, 15));
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID },
    });
    const { rerender } = render(<PlaceMapTool controller={controller} />);
    try {
      const input = screen.getByLabelText("Search an address");
      fireEvent.change(input, { target: { value: "W 46th St" } });
      fireEvent.keyDown(input, { key: "Enter" });
      await _advance(0);
      expect(screen.getByText("Search").closest("button")).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      rerender(
        <PlaceMapTool
          controller={{ ...controller, searchScopeKey: "other-scope" }}
        />,
      );
      expect(screen.getByText("Search").closest("button")).not.toHaveAttribute(
        "aria-disabled",
      );
      expect(
        screen.getByRole("status", { hidden: true }),
      ).toBeEmptyDOMElement();
      expect(mocks.post).toHaveBeenCalledTimes(1);
      await _advance(15000);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gets out of the way while waiting for the map click", () => {
    const controller = createControllerWithDraft({
      draft: NEW_DRAFT,
      overrides: { targetDatasetId: DATASET_ID, isArmed: true },
    });
    render(<PlaceMapTool controller={controller} />);
    expect(
      screen.queryByRole("button", { name: "Click the map" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a place" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
