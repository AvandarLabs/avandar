import { fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import {
  apiPostMock,
  mockSavedReplicaWithOrders,
  pickSelectOption,
  renderWithProviders,
  resetPostgresConnectorImportViewMocks,
} from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/__tests__/PostgresConnectorImportView.fixtures";
import { PostgresConnectorImportView } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorImportView";

describe("PostgresConnectorImportView - accordion disclosure", () => {
  beforeEach(() => {
    resetPostgresConnectorImportViewMocks();
  });

  it("starts collapsed with a Connect to a database trigger when there are no saved databases", () => {
    renderWithProviders(<PostgresConnectorImportView />);

    const trigger = screen.getByRole("button", {
      name: /connect to a database/i,
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    const regionId = trigger.getAttribute("aria-controls");
    expect(regionId).toBeTruthy();
    expect(document.getElementById(regionId ?? "")).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /use a database/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^host$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^username$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
  });

  it("expands the connection form and replaces the trigger with Collapse when Connect to a database is clicked", async () => {
    renderWithProviders(<PostgresConnectorImportView />);

    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );

    const hostInput = await screen.findByLabelText(/^host$/i);
    expect(hostInput).toBeInTheDocument();
    expect(screen.getByLabelText(/^username$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /connect to a database/i }),
    ).not.toBeInTheDocument();

    const collapseButton = screen.getByRole("button", { name: /^collapse$/i });
    expect(collapseButton).toHaveAttribute("aria-expanded", "true");
    const region = document.getElementById(
      collapseButton.getAttribute("aria-controls") ?? "",
    );
    expect(region).toContainElement(hostInput);
  });

  it("collapses the connection form back to Connect to a database when Collapse is clicked", async () => {
    renderWithProviders(<PostgresConnectorImportView />);

    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );
    expect(await screen.findByLabelText(/^host$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^collapse$/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole("textbox", { name: /^host$/i }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /connect to a database/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses the connection form when Cancel is clicked", async () => {
    renderWithProviders(<PostgresConnectorImportView />);

    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );
    expect(await screen.findByLabelText(/^host$/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /^cancel$/i, hidden: true }),
    );

    await waitFor(() => {
      expect(screen.queryByLabelText(/^host$/i)).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /connect to a database/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses and re-expands the saved database panel when the header toggle is clicked", async () => {
    mockSavedReplicaWithOrders();

    renderWithProviders(<PostgresConnectorImportView />);
    expect(
      await screen.findByRole("combobox", { name: /table or view to import/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /collapse postgres/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("combobox", { name: /table or view to import/i }),
      ).not.toBeInTheDocument();
    });

    const expandButton = screen.getByRole("button", {
      name: /expand postgres/i,
    });
    expect(expandButton).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expandButton);

    expect(
      await screen.findByRole("combobox", { name: /table or view to import/i }),
    ).toBeInTheDocument();
  });

  it("returns to the saved database picker when Cancel is clicked from the new database form", async () => {
    mockSavedReplicaWithOrders();

    renderWithProviders(<PostgresConnectorImportView />);
    expect(
      await screen.findByRole("combobox", { name: /table or view to import/i }),
    ).toBeInTheDocument();

    await pickSelectOption({
      selectName: "Database",
      optionLabel: "+ New database",
    });
    expect(await screen.findByLabelText(/^host$/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /^cancel$/i, hidden: true }),
    );

    await waitFor(() => {
      expect(screen.queryByLabelText(/^host$/i)).not.toBeInTheDocument();
    });
    expect(screen.getByRole("combobox", { name: "Database" })).toHaveValue(
      "Prod reporting replica - db.example.org:5432/reporting",
    );
    expect(
      await screen.findByRole("combobox", { name: /table or view to import/i }),
    ).toBeInTheDocument();
  });

  it("preserves connection errors and entered fields across Collapse", async () => {
    apiPostMock.mockResolvedValue({
      error: { code: "auth_failed", message: "bad credentials" },
    });

    renderWithProviders(<PostgresConnectorImportView />);
    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );
    fireEvent.change(await screen.findByLabelText(/^host$/i), {
      target: { value: "db.example.org" },
    });
    await act(async () => {
      screen.getByRole("button", { name: /^connect$/i, hidden: true }).click();
    });
    expect(
      await screen.findByText(/username or password was not accepted/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^collapse$/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("textbox", { name: /^host$/i }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );
    expect(
      await screen.findByText(/username or password was not accepted/i),
    ).toBeInTheDocument();
    expect(await screen.findByRole("textbox", { name: /^host$/i })).toHaveValue(
      "db.example.org",
    );
  });

  it("clears entered fields and connection errors when Cancel is clicked", async () => {
    apiPostMock.mockResolvedValue({
      error: { code: "auth_failed", message: "bad credentials" },
    });

    renderWithProviders(<PostgresConnectorImportView />);
    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );
    fireEvent.change(await screen.findByLabelText(/^host$/i), {
      target: { value: "db.example.org" },
    });
    await act(async () => {
      screen.getByRole("button", { name: /^connect$/i, hidden: true }).click();
    });
    expect(
      await screen.findByText(/username or password was not accepted/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /^cancel$/i, hidden: true }),
    );
    await waitFor(() => {
      expect(screen.queryByLabelText(/^host$/i)).not.toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /connect to a database/i }),
    );
    expect(await screen.findByLabelText(/^host$/i)).toHaveValue("");
    expect(
      screen.queryByText(/username or password was not accepted/i),
    ).not.toBeInTheDocument();
  });
});
