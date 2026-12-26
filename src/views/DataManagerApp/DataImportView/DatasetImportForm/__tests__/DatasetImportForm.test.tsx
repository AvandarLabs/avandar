// Register the mocks before importing the form and its harness.
import "./DatasetImportForm.mocks";
import { notifications } from "@mantine/notifications";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { act, fireEvent, screen, waitFor, within } from "@/test-utils";
import { ControlledMetadataHarness } from "./ControlledMetadataHarness";
import {
  makeCsvDataSourceMetadata,
  makeDeferredPromise,
  makeXlsxDataSourceMetadataFromSheetNames,
  renderDatasetImportForm,
  renderWithQueryClient,
  saveDatasetMock,
} from "./DatasetImportForm.fixtures";
import type { CsvDataSourceMetadata } from "../DatasetImportForm.types";

describe("DatasetImportForm", () => {
  beforeEach(() => {
    notifications.clean();
    saveDatasetMock.mockReset();
  });

  it("focuses the first invalid field when the form is submitted", () => {
    const { maxDatasetNameLength, maxDatasetDescriptionLength } =
      GlobalAppConfig.dataManagerApp;
    renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={makeCsvDataSourceMetadata()}
        onRequestDataReparse={vi.fn()}
      />,
    );
    const nameInput = screen.getByLabelText(/Dataset name/);
    const descriptionInput = screen.getByLabelText("Description");
    fireEvent.change(nameInput, {
      target: { value: "n".repeat(maxDatasetNameLength) },
    });
    fireEvent.change(descriptionInput, {
      target: { value: "d".repeat(maxDatasetDescriptionLength) },
    });

    fireEvent.submit(nameInput);
    expect(nameInput).toHaveFocus();

    fireEvent.change(nameInput, { target: { value: "cities" } });
    fireEvent.submit(nameInput);
    expect(descriptionInput).toHaveFocus();
    expect(saveDatasetMock).not.toHaveBeenCalled();
  });

  it("reparse uses parse options edited immediately before the click", () => {
    const onRequestDataReparse = vi.fn();
    const initialMetadata = makeCsvDataSourceMetadata();
    const metadataWithColonDelimiter: CsvDataSourceMetadata = {
      ...initialMetadata,
      parseOptions: { type: "csv_file", numRowsToSkip: 0, delimiter: ":" },
    };

    renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={metadataWithColonDelimiter}
        onRequestDataReparse={onRequestDataReparse}
      />,
    );

    fireEvent.change(screen.getByLabelText("Delimiter"), {
      target: { value: "," },
    });
    fireEvent.change(screen.getByLabelText("Number of rows to skip"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Process data again" }));

    expect(onRequestDataReparse).toHaveBeenCalledWith({
      type: "csv_file",
      numRowsToSkip: 1,
      delimiter: ",",
    });
    expect(saveDatasetMock).not.toHaveBeenCalled();
  });

  it("renders CSV parse controls and updates metadata", () => {
    const onDataSourceMetadataChange = vi.fn();
    renderDatasetImportForm({
      metadata: makeCsvDataSourceMetadata(),
      onDataSourceMetadataChange,
    });

    expect(
      screen.queryByText("Data processed successfully"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("First 1 rows", { exact: false }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Delimiter"), {
      target: { value: ";" },
    });
    expect(onDataSourceMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({
        parseOptions: expect.objectContaining({ delimiter: ";" }),
      }),
    );
  });

  it("disables sheet picker when xlsx has one sheet", () => {
    renderDatasetImportForm({
      initialDatasetName: "cities.xlsx",
      metadata: makeXlsxDataSourceMetadataFromSheetNames(["Sheet1"]),
    });

    expect(
      screen.getByLabelText("Sheet name", { selector: "input" }),
    ).toBeDisabled();
  });

  it("renders xlsx parse controls and updates header option", () => {
    const onDataSourceMetadataChange = vi.fn();
    renderDatasetImportForm({
      initialDatasetName: "cities.xlsx",
      metadata: makeXlsxDataSourceMetadataFromSheetNames(["Sheet1", "Sheet2"]),
      onDataSourceMetadataChange,
    });

    expect(
      screen.getByLabelText("Sheet name", { selector: "input" }),
    ).not.toBeDisabled();
    fireEvent.click(screen.getByLabelText("The sheet has a header row"));
    expect(onDataSourceMetadataChange).toHaveBeenCalledWith(
      expect.objectContaining({
        parseOptions: expect.objectContaining({ hasHeader: false }),
      }),
    );
  });

  it("blocks a direct XLSX submit while a reparse is pending", async () => {
    const { container } = renderDatasetImportForm({
      metadata: makeXlsxDataSourceMetadataFromSheetNames(["Sheet1"]),
      isProcessing: true,
    });
    expect(screen.getByRole("button", { name: "Save Dataset" })).toBeDisabled();
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
    expect(saveDatasetMock).not.toHaveBeenCalled();
  });

  it("blocks a stale XLSX submit while a reparse is pending", async () => {
    saveDatasetMock.mockRejectedValueOnce(new Error("network timeout"));
    const { container } = renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={makeXlsxDataSourceMetadataFromSheetNames(["Sheet1"])}
        onRequestDataReparse={vi.fn()}
      />,
    );
    const form = container.querySelector("form")!;
    const saveButton = screen.getByRole("button", { name: "Save Dataset" });
    fireEvent.click(saveButton);
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "network timeout",
    );
    fireEvent.click(screen.getByLabelText("The sheet has a header row"));
    expect(saveButton).toBeDisabled();
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(saveDatasetMock).toHaveBeenCalledOnce();
  });

  it("keeps save feedback until a reparse is requested", async () => {
    saveDatasetMock.mockRejectedValueOnce(new Error("network timeout"));
    const onRequestDataReparse = vi.fn();
    const { container } = renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={makeXlsxDataSourceMetadataFromSheetNames(["Sheet1"])}
        onRequestDataReparse={onRequestDataReparse}
      />,
    );
    const form = container.querySelector("form")!;
    const saveButton = screen.getByRole("button", { name: "Save Dataset" });
    fireEvent.click(saveButton);
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "network timeout",
    );
    fireEvent.click(screen.getByLabelText("The sheet has a header row"));
    expect(within(form).getByRole("alert")).toHaveTextContent(
      "network timeout",
    );
    fireEvent.click(screen.getByRole("button", { name: "Process data again" }));
    await waitFor(() => {
      expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(onRequestDataReparse).toHaveBeenCalledOnce();
  });

  it("blocks a second XLSX form submit during a pending save", async () => {
    const saveDeferred = makeDeferredPromise<undefined>();
    saveDatasetMock.mockReturnValue(saveDeferred.promise);
    const { container } = renderDatasetImportForm({
      metadata: makeXlsxDataSourceMetadataFromSheetNames(["Sheet1"]),
    });
    const saveButton = screen.getByRole("button", { name: "Save Dataset" });
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(saveButton).toBeDisabled();
      expect(saveDatasetMock).toHaveBeenCalledOnce();
    });
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
    expect(saveDatasetMock).toHaveBeenCalledOnce();
    saveDeferred.resolve(undefined);
  });

  it("shows and hides offline-only warning while updating online storage metadata", () => {
    const onDataSourceMetadataChange = vi.fn();
    const metadata = makeCsvDataSourceMetadata();

    renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={metadata}
        onRequestDataReparse={vi.fn()}
        onMetadataChange={onDataSourceMetadataChange}
      />,
    );

    const warningRegex = /it will live only on this computer/i;
    const onlineStorageCheckbox = screen.getByLabelText(
      /This dataset can be stored in the cloud/i,
    );

    expect(screen.queryByText(warningRegex)).not.toBeInTheDocument();

    fireEvent.click(onlineStorageCheckbox);

    expect(screen.getByText(warningRegex)).toBeInTheDocument();
    expect(onDataSourceMetadataChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ onlineStorageAllowed: false }),
    );

    fireEvent.click(onlineStorageCheckbox);

    expect(screen.queryByText(warningRegex)).not.toBeInTheDocument();
    expect(onDataSourceMetadataChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ onlineStorageAllowed: true }),
    );
  });

  it("renders an inline alert with error details when saving fails", async () => {
    saveDatasetMock.mockRejectedValueOnce(
      new Error("row-level security policy violation"),
    );
    const { container } = renderDatasetImportForm({
      metadata: makeCsvDataSourceMetadata(),
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));

    const alert = await within(container.querySelector("form")!).findByRole(
      "alert",
    );
    expect(alert).toHaveTextContent("Error saving dataset");
    expect(alert).toHaveTextContent(
      "An error occurred while saving the dataset",
    );
    expect(alert).toHaveTextContent("row-level security policy violation");
  });

  it("renders the inline save alert without a details line when the error message is blank", async () => {
    saveDatasetMock.mockRejectedValueOnce(new Error("   "));
    const { container } = renderDatasetImportForm({
      metadata: makeCsvDataSourceMetadata(),
    });

    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));

    const alert = await within(container.querySelector("form")!).findByRole(
      "alert",
    );
    expect(alert).toHaveTextContent("Error saving dataset");
    expect(alert).not.toHaveTextContent("Details:");
  });

  it("hides the inline save alert when retrying submit", async () => {
    const retryDeferred = makeDeferredPromise<undefined>();
    saveDatasetMock
      .mockRejectedValueOnce(new Error("network timeout"))
      .mockReturnValueOnce(retryDeferred.promise);
    const { container } = renderDatasetImportForm({
      metadata: makeCsvDataSourceMetadata(),
    });
    const form = container.querySelector("form")!;

    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "network timeout",
    );

    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));

    await waitFor(() => {
      expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(saveDatasetMock).toHaveBeenCalledTimes(2);
    retryDeferred.resolve(undefined);
  });

  it("hides the inline save alert when requesting a data reparse", async () => {
    saveDatasetMock.mockRejectedValueOnce(new Error("network timeout"));
    const onRequestDataReparse = vi.fn();
    const { container } = renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={makeCsvDataSourceMetadata()}
        onRequestDataReparse={onRequestDataReparse}
      />,
    );
    const form = container.querySelector("form")!;

    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "network timeout",
    );

    fireEvent.click(screen.getByRole("button", { name: "Process data again" }));

    await waitFor(() => {
      expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(onRequestDataReparse).toHaveBeenCalledOnce();
  });

  it("hides the inline save alert when a subsequent submit fails validation", async () => {
    const { maxDatasetNameLength } = GlobalAppConfig.dataManagerApp;
    saveDatasetMock.mockRejectedValueOnce(new Error("network timeout"));
    const { container } = renderDatasetImportForm({
      metadata: makeCsvDataSourceMetadata(),
    });
    const form = container.querySelector("form")!;

    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "network timeout",
    );

    fireEvent.change(screen.getByLabelText(/Dataset name/), {
      target: { value: "n".repeat(maxDatasetNameLength) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Dataset" }));

    await waitFor(() => {
      expect(
        within(form).queryByText("Error saving dataset"),
      ).not.toBeInTheDocument();
    });
    expect(within(form).queryByText("network timeout")).not.toBeInTheDocument();
    expect(within(form).getByRole("alert")).toHaveTextContent(
      "Fix these issues before saving",
    );
    expect(saveDatasetMock).toHaveBeenCalledOnce();
  });

  it("keeps a pending save loading and observed when requesting a data reparse", async () => {
    const saveDeferred = makeDeferredPromise<undefined>();
    saveDatasetMock.mockReturnValueOnce(saveDeferred.promise);
    const onRequestDataReparse = vi.fn();
    const { container } = renderWithQueryClient(
      <ControlledMetadataHarness
        initialMetadata={makeCsvDataSourceMetadata()}
        onRequestDataReparse={onRequestDataReparse}
      />,
    );
    const form = container.querySelector("form")!;
    const saveButton = screen.getByRole("button", { name: "Save Dataset" });

    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(saveButton).toHaveAttribute("data-loading", "true");
    });

    fireEvent.click(screen.getByRole("button", { name: "Process data again" }));
    // Flush TanStack Query's scheduled observer notifications before checking
    // that the pending state was not cleared by the reparse click.
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    expect(onRequestDataReparse).toHaveBeenCalledOnce();
    expect(saveButton).toHaveAttribute("data-loading", "true");
    expect(saveButton).toBeDisabled();

    saveDeferred.reject(new Error("late save failure"));

    const alert = await within(form).findByRole("alert");
    expect(alert).toHaveTextContent("late save failure");
  });
});
