import { modals } from "@mantine/modals";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { DataPageShareButton } from "@/views/DataPagesApp/DataPageShareModal/DataPageShareButton";
import type { DataPage } from "$/models/DataPage/DataPage";

vi.mock("@/hooks/permissions/useResourceRole/useResourceRole", () => {
  return {
    useResourceRole: () => {
      return ["admin", false] as const;
    },
  };
});

vi.mock("@/views/DataPagesApp/DataPageShareModal/DataPageShareModal", () => {
  return {
    DataPageShareModal: () => {
      return null;
    },
  };
});

vi.mock("@mantine/modals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mantine/modals")>();
  return {
    ...actual,
    modals: {
      ...actual.modals,
      open: vi.fn(),
      close: vi.fn(),
    },
  };
});

describe("DataPageShareButton", () => {
  it("opens the modal titled with the dashboard name", () => {
    render(
      <DataPageShareButton
        dataPage={{ id: "dash-1", name: "First dash" } as DataPage.T}
        hasUnsavedChanges={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Share" }));

    expect(modals.open).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Share “First dash”" }),
    );
  });

  it("exposes a laid-out nux hook around the Share control", () => {
    render(
      <DataPageShareButton
        dataPage={{ id: "dash-1", name: "First dash" } as DataPage.T}
        hasUnsavedChanges={false}
      />,
    );

    const hook = screen.getByRole("button", { name: "Share" }).parentElement;
    expect(hook).toHaveAttribute("data-nux", "data-page-share-button");
  });
});
