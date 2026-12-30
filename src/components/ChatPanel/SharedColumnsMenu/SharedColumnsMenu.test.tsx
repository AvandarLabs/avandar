import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { SharedColumnsMenu } from "@/components/ChatPanel/SharedColumnsMenu/SharedColumnsMenu";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { COLUMN_DETAILS_QUERY_KEY } from "@/lib/agent/dataAgent/browser/readCachedColumnDetails/readCachedColumnDetails.constants";
import { render } from "@/test-utils/render/render";

const IDENTITY = { workspaceId: "workspace-1", userId: "user-1" };

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1" };
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "user-1" };
    },
  };
});

function _shareStatus(): void {
  ColumnSharingStore.share(IDENTITY, {
    datasetId: "requests",
    datasetName: "Solicitudes",
    columnNames: ["Estado", "Tipo"],
  });
}

afterEach(() => {
  window.localStorage.clear();
  AvaQueryClient.clear();
});

describe("SharedColumnsMenu", () => {
  it("shows nothing while nothing is shared", () => {
    render(<SharedColumnsMenu conversationId="chat-1" />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lists the shared columns under their dataset", async () => {
    _shareStatus();
    render(<SharedColumnsMenu conversationId="chat-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Shared with the AI" }));

    expect(await screen.findByText("Solicitudes")).toBeInTheDocument();
    expect(screen.getByText("Estado, Tipo")).toBeInTheDocument();
  });

  it("stops sharing, forgets the values, and does not ask again", async () => {
    _shareStatus();
    AvaQueryClient.setQueryData(
      [COLUMN_DETAILS_QUERY_KEY, "workspace-1", "user-1", "requests", true, []],
      { rowCount: 2, columns: [] },
    );
    render(<SharedColumnsMenu conversationId="chat-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Shared with the AI" }));

    fireEvent.click(
      await screen.findByRole("button", { name: "Stop sharing Solicitudes" }),
    );

    await waitFor(() => {
      expect(screen.queryByText("Solicitudes")).not.toBeInTheDocument();
    });
    expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([]);
    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-1")).toEqual({
      hasRefused: false,
      heldBackColumns: { requests: ["Estado", "Tipo"] },
    });
    expect(
      AvaQueryClient.getQueriesData({ queryKey: [COLUMN_DETAILS_QUERY_KEY] }),
    ).toEqual([]);
  });

  it("withdraws only the selected dataset for the current user and workspace", async () => {
    _shareStatus();
    const otherDataset = {
      datasetId: "people",
      datasetName: "People",
      columnNames: ["Name"],
    };
    const otherUser = { workspaceId: "workspace-1", userId: "user-2" };
    const otherWorkspace = { workspaceId: "workspace-2", userId: "user-1" };
    ColumnSharingStore.share(IDENTITY, otherDataset);
    const otherAgreement = {
      datasetId: "requests",
      datasetName: "Solicitudes",
      columnNames: ["Estado"],
    };
    ColumnSharingStore.share(otherUser, otherAgreement);
    ColumnSharingStore.share(otherWorkspace, otherAgreement);
    const retainedKeys = [
      [COLUMN_DETAILS_QUERY_KEY, "workspace-1", "user-1", "people", true, []],
      [COLUMN_DETAILS_QUERY_KEY, "workspace-1", "user-2", "requests", true, []],
      [COLUMN_DETAILS_QUERY_KEY, "workspace-2", "user-1", "requests", true, []],
    ];
    const removedKey = [
      COLUMN_DETAILS_QUERY_KEY,
      "workspace-1",
      "user-1",
      "requests",
      true,
      [],
    ];
    [...retainedKeys, removedKey].forEach((key) => {
      AvaQueryClient.setQueryData(key, { rowCount: 2, columns: [] });
    });
    render(<SharedColumnsMenu conversationId="chat-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Shared with the AI" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Stop sharing Solicitudes" }),
    );

    expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([
      otherDataset,
    ]);
    expect(ColumnSharingStore.listSharedDatasets(otherUser)).toEqual([
      otherAgreement,
    ]);
    expect(ColumnSharingStore.listSharedDatasets(otherWorkspace)).toEqual([
      otherAgreement,
    ]);
    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-2")).toEqual({
      hasRefused: false,
      heldBackColumns: {},
    });
    expect(AvaQueryClient.getQueryData(removedKey)).toBeUndefined();
    retainedKeys.forEach((key) => {
      expect(AvaQueryClient.getQueryData(key)).toEqual({
        rowCount: 2,
        columns: [],
      });
    });
  });
});
