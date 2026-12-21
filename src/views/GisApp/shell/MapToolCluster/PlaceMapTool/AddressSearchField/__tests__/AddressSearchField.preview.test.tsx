import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, within } from "@/test-utils";
import css from "../AddressSearchResults/AddressSearchResultRow/AddressSearchResultButton/AddressSearchResultButton.module.css";
import {
  CANDIDATE,
  SECOND_CANDIDATE,
  findCandidate,
  mocks,
  preview,
  renderField,
  resetAddressFieldMocks,
  searchAddress,
  typeAddress,
} from "./AddressSearchFieldTestFixtures";

describe("AddressSearchField previews", () => {
  beforeEach(resetAddressFieldMocks);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows each full address in a result list with wrapping and precision", async () => {
    renderField();
    searchAddress("W 46th St");
    const result = await findCandidate();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toContainElement(result);
    expect(result).toHaveTextContent(CANDIDATE.label);
    expect(result).toHaveTextContent("Precision unknown");
    expect(result).toHaveClass(css.addressSearchResult!);
  });

  it("distinguishes equal-label matches with numbered locations and precision", async () => {
    const evidence = {
      street: "West 46th Street",
      houseNumber: "350",
      locality: "New York",
    };
    mocks.post.mockResolvedValue({
      candidates: [
        { ...CANDIDATE, ...evidence, precision: "building" },
        { ...SECOND_CANDIDATE, ...evidence, precision: "street" },
      ],
    });
    renderField();
    searchAddress("W 46th St");
    const second = await screen.findByRole("button", {
      name: `${CANDIDATE.label}, match 2`,
    });
    expect(second).toHaveTextContent("2");
    expect(second).toHaveTextContent("40.7703");
    expect(second).toHaveTextContent("Approximate street location");
    expect(
      screen.getByRole("button", { name: `${CANDIDATE.label}, match 1` }),
    ).toHaveTextContent("Building match");
    expect(
      screen.getByText(/same address at different locations/i),
    ).toBeVisible();
    expect(screen.queryByText(/95%/)).toBeNull();
  });

  it("previews on focus and hover without choosing, then deliberately centers on request", async () => {
    const onPick = renderField();
    searchAddress("W 46th St");
    const result = await findCandidate();
    fireEvent.focus(result);
    expect(preview).toHaveBeenCalledWith(CANDIDATE, 1, expect.anything());
    const handle = preview.mock.results[0]!.value;
    expect(handle.show).not.toHaveBeenCalled();
    expect(screen.getByText("Outside the current map view")).toBeVisible();
    const row = screen.getByRole("listitem");
    fireEvent.pointerEnter(row);
    expect(preview).toHaveBeenCalledTimes(1);
    fireEvent.pointerLeave(row);
    expect(handle.clear).not.toHaveBeenCalled();
    const show = screen.getByRole("button", { name: "Show on map, match 1" });
    fireEvent.blur(result, { relatedTarget: show });
    fireEvent.focus(show, { relatedTarget: result });
    fireEvent.click(show);
    expect(handle.show).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Outside the current map view")).toBeVisible();
    const reportVisibility = preview.mock.calls[0]![2].onViewChange;
    act(() => {
      reportVisibility(true);
    });
    expect(screen.queryByText("Outside the current map view")).toBeNull();
    act(() => {
      reportVisibility(false);
    });
    expect(screen.getByText("Outside the current map view")).toBeVisible();
    expect(onPick).not.toHaveBeenCalled();
    expect(handle.clear).not.toHaveBeenCalled();
    fireEvent.blur(show);
    expect(handle.clear).toHaveBeenCalledTimes(1);
  });

  it.each(["edit", "unmount"])(
    "retains transferred focus after hover exits, until %s",
    async (exit) => {
      mocks.post.mockResolvedValue({
        candidates: [CANDIDATE, SECOND_CANDIDATE],
      });
      renderField();
      searchAddress("W 46th St");
      const second = await screen.findByRole("button", {
        name: `${CANDIDATE.label}, match 2`,
      });
      const row = screen.getAllByRole("listitem")[0]!;
      fireEvent.pointerEnter(row);
      const firstHandle = preview.mock.results[0]!.value;
      fireEvent.focus(second);
      expect(firstHandle.clear).toHaveBeenCalledTimes(1);
      expect(preview).toHaveBeenLastCalledWith(
        SECOND_CANDIDATE,
        2,
        expect.anything(),
      );
      const secondHandle = preview.mock.results[1]!.value;
      fireEvent.pointerLeave(row);
      expect(secondHandle.clear).not.toHaveBeenCalled();
      if (exit === "edit") {
        typeAddress("Another address");
      } else {
        cleanup();
      }
      expect(secondHandle.clear).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps a touch preview until choice without selecting on Show on map", async () => {
    const onPick = renderField();
    searchAddress("W 46th St");
    const result = await findCandidate();
    fireEvent.click(
      screen.getByRole("button", { name: "Show on map, match 1" }),
    );
    const handle = preview.mock.results[0]!.value;
    expect(handle.show).toHaveBeenCalledTimes(1);
    expect(handle.clear).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
    fireEvent.click(result);
    expect(handle.clear).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(CANDIDATE);
  });
});
