import { describe, expect, it } from "vitest";
import { act, render, screen, waitFor } from "@/test-utils";
import { DatasetSyncStatusPill } from "@/views/DataManagerApp/DatasetMetaView/DatasetSyncStatusPill/DatasetSyncStatusPill";

describe("DatasetSyncStatusPill", () => {
  it("labels a cloud-stored dataset as Synced online", () => {
    render(<DatasetSyncStatusPill status="synced_online" />);

    expect(screen.getByText("Synced online")).toBeInTheDocument();
  });

  it("labels a local-only dataset as Offline-only", () => {
    render(<DatasetSyncStatusPill status="offline_only" />);

    expect(screen.getByText("Offline-only")).toBeInTheDocument();
  });

  it("labels an in-flight upload as Syncing online", () => {
    render(<DatasetSyncStatusPill status="syncing_online" />);

    expect(screen.getByText("Syncing online…")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("labels an in-flight cloud removal as Making offline-only", () => {
    render(<DatasetSyncStatusPill status="making_offline_only" />);

    expect(screen.getByText("Making offline-only…")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("explains what Synced online means when the pill takes keyboard focus", async () => {
    render(<DatasetSyncStatusPill status="synced_online" />);

    const pill = screen
      .getByText("Synced online")
      .closest<HTMLElement>("[tabindex='0']");
    expect(pill).not.toBeNull();
    act(() => {
      pill?.focus();
    });

    await waitFor(() => {
      expect(screen.getByRole("tooltip")).toHaveTextContent(
        "Stored online so teammates and other devices can open it.",
      );
    });
  });

  it("explains what Offline-only means when the pill takes keyboard focus", async () => {
    render(<DatasetSyncStatusPill status="offline_only" />);

    const pill = screen
      .getByText("Offline-only")
      .closest<HTMLElement>("[tabindex='0']");
    expect(pill).not.toBeNull();
    act(() => {
      pill?.focus();
    });

    await waitFor(() => {
      expect(screen.getByRole("tooltip")).toHaveTextContent(
        "Stored only on this computer. Teammates and other devices cannot open it.",
      );
    });
  });
});
