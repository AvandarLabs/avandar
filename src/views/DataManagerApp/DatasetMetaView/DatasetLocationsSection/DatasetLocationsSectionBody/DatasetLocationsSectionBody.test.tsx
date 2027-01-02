import { useState } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { LOCATION_MATCH_NOT_FOUND } from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import { DatasetLocationsSectionBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/DatasetLocationsSectionBody";
import { MissingAddressColumnsCallout } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSectionBody/MissingAddressColumnsCallout";
import { fireEvent, render, screen, within } from "@/test-utils";
import type { DatasetLocationsSummary } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/createDatasetLocationsSummary/createDatasetLocationsSummary";
import type { ComponentProps, ReactNode } from "react";

const SUMMARY: DatasetLocationsSummary = {
  matchCounts: [
    { match: "address", count: 23 },
    { match: "district", count: 69 },
    { match: LOCATION_MATCH_NOT_FOUND, count: 1 },
  ],
  addressCount: 93,
  addressColumnNames: ["Street address", "District"],
  missingAddressColumnCount: 0,
  countryName: "Peru",
  setUpByName: "Sam Rivera",
  setUpAt: new Date("2026-12-20T12:00:00.000Z"),
};

type BodyProps = ComponentProps<typeof DatasetLocationsSectionBody>;

function _renderProps(changes: Partial<BodyProps> = {}): BodyProps {
  return {
    summary: SUMMARY,
    missingAddressCount: 0,
    canEdit: true,
    isOnline: true,
    reviewAction: undefined,
    onChangeSettings: vi.fn(),
    onFindMissingLocations: vi.fn(),
    ...changes,
  };
}

function _renderBody(changes: Partial<BodyProps> = {}): BodyProps {
  const props = _renderProps(changes);
  render(<DatasetLocationsSectionBody {...props} />);
  return props;
}

/** A review action that blocks its own entry offline and opens a panel. */
function ReviewActionDouble({
  isOnline,
}: Readonly<{ isOnline: boolean }>): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-disabled={!isOnline}
        onClick={() => {
          setIsOpen(isOnline);
        }}
      >
        Review locations
      </button>
      {isOpen
        ? createPortal(
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
              }}
            >
              Close review
            </button>,
            document.body,
          )
        : null}
    </>
  );
}

function _matchCountTexts(): Array<string | null> {
  const list = screen.getByRole("list", { name: "Match quality" });
  return within(list)
    .getAllByRole("listitem")
    .map((item) => {
      return item.textContent;
    });
}

describe("DatasetLocationsSectionBody", () => {
  it("shows how many addresses matched at each quality, and the total", () => {
    _renderBody();

    expect(screen.getByRole("heading", { name: "Locations" })).toBeInTheDocument();
    expect(_matchCountTexts()).toEqual(["Address 23", "District 69", "Not found 1"]);
    expect(screen.getByText("93 addresses")).toBeInTheDocument();
  });

  it("says so when no address has a result yet", () => {
    _renderBody({ summary: { ...SUMMARY, matchCounts: [], addressCount: 0 } });

    expect(screen.getByText("No locations found yet.")).toBeInTheDocument();
    expect(screen.queryByText("0 addresses")).not.toBeInTheDocument();
  });

  it("shows the address columns, the country, and who set it up and when", () => {
    _renderBody();

    expect(screen.getByText("Street address, District")).toBeInTheDocument();
    expect(screen.getByText("Peru")).toBeInTheDocument();
    expect(screen.getByText("Sam Rivera on Dec 20, 2026")).toBeInTheDocument();
  });

  it("shows only the date when the person who set it up has left", () => {
    _renderBody({ summary: { ...SUMMARY, setUpByName: undefined } });

    expect(screen.getByText("Dec 20, 2026")).toBeInTheDocument();
  });

  it("leaves out the address columns when none are left", () => {
    _renderBody({
      summary: {
        ...SUMMARY,
        addressColumnNames: [],
        missingAddressColumnCount: 2,
      },
    });

    expect(screen.queryByText("Address columns")).not.toBeInTheDocument();
    expect(screen.queryByText("None")).not.toBeInTheDocument();
  });

  it("offers to find locations for addresses not located yet", () => {
    const props = _renderBody({ missingAddressCount: 37 });

    expect(screen.getByText("37 addresses are not located yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Find 37 new locations" }));

    expect(props.onFindMissingLocations).toHaveBeenCalledTimes(1);
  });

  it("opens the settings from Change settings, beside the review action", () => {
    const props = _renderBody({
      reviewAction: <button type="button">Review locations</button>,
    });

    expect(screen.getByRole("button", { name: "Review locations" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change settings" }));

    expect(props.onChangeSettings).toHaveBeenCalledTimes(1);
  });

  it("says an address column is gone and offers Change settings only there", () => {
    const props = _renderBody({
      summary: {
        ...SUMMARY,
        addressColumnNames: ["District"],
        missingAddressColumnCount: 1,
      },
      missingAddressCount: 37,
    });

    expect(
      screen.getByText(
        "1 address column used to find locations is no longer in this dataset.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Change settings" }),
    ).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: "Find 37 new locations" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Change settings" }));

    expect(props.onChangeSettings).toHaveBeenCalledTimes(1);
  });

  it("keeps counts and settings offline, and blocks the actions with the reason", () => {
    const props = _renderBody({ isOnline: false, missingAddressCount: 37 });

    expect(_matchCountTexts()).toEqual(["Address 23", "District 69", "Not found 1"]);
    expect(screen.getByText("Peru")).toBeInTheDocument();
    expect(
      screen.getByText("Finding locations needs an internet connection."),
    ).toBeInTheDocument();
    const changeButton = screen.getByRole("button", { name: "Change settings" });
    const findButton = screen.getByRole("button", { name: "Find 37 new locations" });
    expect(changeButton).toHaveAttribute("aria-disabled", "true");
    expect(findButton).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(changeButton);
    fireEvent.click(findButton);

    expect(props.onChangeSettings).not.toHaveBeenCalled();
    expect(props.onFindMissingLocations).not.toHaveBeenCalled();
  });

  it("shows the counts and the review action, but no changes, to someone who cannot edit", () => {
    _renderBody({
      canEdit: false,
      missingAddressCount: 37,
      reviewAction: <button type="button">Review locations</button>,
    });

    expect(screen.getByText("37 addresses are not located yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review locations" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change settings" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Find 37 new locations" }),
    ).not.toBeInTheDocument();
  });

  it("leaves the review action mounted and usable when the connection drops", () => {
    const props = _renderProps();
    const { rerender } = render(
      <DatasetLocationsSectionBody
        {...props}
        reviewAction={<ReviewActionDouble isOnline />}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Review locations" }));

    rerender(
      <DatasetLocationsSectionBody
        {...props}
        isOnline={false}
        reviewAction={<ReviewActionDouble isOnline={false} />}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Review locations" }),
    ).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("button", { name: "Close review" }));
    expect(
      screen.queryByRole("button", { name: "Close review" }),
    ).not.toBeInTheDocument();
  });
});

describe("MissingAddressColumnsCallout", () => {
  it("warns on its own, without any found locations to show", () => {
    const onChangeSettings = vi.fn();
    render(
      <MissingAddressColumnsCallout
        missingColumnCount={2}
        canEdit
        isOnline
        onChangeSettings={onChangeSettings}
      />,
    );

    expect(
      screen.getByText(
        "2 address columns used to find locations are no longer in this dataset.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change settings" }));

    expect(onChangeSettings).toHaveBeenCalledTimes(1);
  });
});
