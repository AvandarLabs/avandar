import { ModalsProvider } from "@mantine/modals";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import { MapTopBar } from "@/views/GisApp/shell/MapTopBar/MapTopBar";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { ComponentProps, ReactElement } from "react";

vi.mock("@/hooks/permissions/useResourceRole/useResourceRole", () => {
  return {
    useResourceRole: () => {
      return ["admin", false];
    },
  };
});

vi.mock(
  "@/components/permissions/ShareResourceModal/ShareResourceModal",
  () => {
    type Props = { resourceName: string };
    return {
      ShareResourceModal: ({ resourceName }: Props) => {
        return <div>Sharing {resourceName}</div>;
      },
    };
  },
);

const AVA_MAP_ID = "00000000-0000-4000-8000-000000000001" as AvaMap.Id;

type TopBarProps = ComponentProps<typeof MapTopBar>;

function _makeTopBar(overrides: Partial<TopBarProps>): ReactElement {
  return (
    <MapTopBar
      avaMapId={AVA_MAP_ID}
      name="Response map"
      saveStatus={{ saveState: "saved", failureReason: undefined }}
      onRetrySave={vi.fn()}
      onReloadMap={vi.fn()}
      basemap={{ type: "builtIn", style: "avandar" }}
      bookmarks={[]}
      onNameChange={vi.fn()}
      onBasemapChange={vi.fn()}
      onSaveCurrentView={vi.fn()}
      onGoToBookmark={vi.fn()}
      onRemoveBookmark={vi.fn()}
      onOpenExport={vi.fn()}
      {...overrides}
    />
  );
}

/** Renders `MapTopBar` with default props, overridable per test. */
function _renderTopBar(
  overrides: Partial<TopBarProps>,
): ReturnType<typeof render> {
  return render(_makeTopBar(overrides), {
    wrapper: ({ children }) => {
      return (
        <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>
          {children}
        </ModalsProvider>
      );
    },
  });
}

describe("MapTopBar", () => {
  it("shares the map through the share button", async () => {
    _renderTopBar({});

    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => {
      expect(screen.getByText("Sharing Response map")).toBeVisible();
    });
  });

  it("opens the export sheet", () => {
    const onOpenExport = vi.fn();
    _renderTopBar({ onOpenExport });

    fireEvent.click(screen.getByRole("button", { name: "Export" }));

    expect(onOpenExport).toHaveBeenCalledTimes(1);
  });

  it("does not mark export unavailable", () => {
    _renderTopBar({});

    expect(screen.getByRole("button", { name: "Export" })).not.toHaveAttribute(
      "aria-disabled",
    );
  });

  it("retries a failed save from the save indicator", () => {
    const onRetrySave = vi.fn();
    _renderTopBar({
      saveStatus: { saveState: "failed", failureReason: "network" },
      onRetrySave,
    });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetrySave).toHaveBeenCalledTimes(1);
  });

  it("reloads the map from the save indicator after a conflict", () => {
    const onReloadMap = vi.fn();
    _renderTopBar({
      saveStatus: { saveState: "failed", failureReason: "conflict" },
      onReloadMap,
    });

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(onReloadMap).toHaveBeenCalledTimes(1);
  });

  it("drops the failure and its action once the map saves", () => {
    const { rerender } = _renderTopBar({
      saveStatus: { saveState: "failed", failureReason: "network" },
    });

    rerender(
      _makeTopBar({
        saveStatus: { saveState: "saved", failureReason: undefined },
      }),
    );

    expect(
      screen.getByRole("status", { name: "All changes saved" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });
});
