import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FileUploadForm } from "./FileUploadForm";

function _renderForm(onSubmit: (file: File | undefined) => void): void {
  render(
    <MantineProvider>
      <FileUploadForm accept="text/csv" label="Cases" onSubmit={onSubmit} />
    </MantineProvider>,
  );
}

function _pickFile(file: File): void {
  const fileInput =
    document.querySelector<HTMLInputElement>('input[type="file"]');
  fireEvent.change(fileInput!, { target: { files: [file] } });
}

function _getUploadButton(): HTMLElement {
  return screen.getByRole("button", { name: "Upload" });
}

describe("FileUploadForm", () => {
  it("enables upload once a file is picked", () => {
    _renderForm(vi.fn());
    expect(_getUploadButton()).toBeDisabled();

    _pickFile(new File(["id"], "cases.csv", { type: "text/csv" }));

    expect(_getUploadButton()).toBeEnabled();
  });

  it("submits the picked file and disables upload until another is picked", () => {
    const onSubmit = vi.fn();
    const casesFile = new File(["id"], "cases.csv", { type: "text/csv" });
    _renderForm(onSubmit);
    _pickFile(casesFile);

    fireEvent.click(_getUploadButton());

    expect(onSubmit).toHaveBeenCalledWith(casesFile);
    expect(_getUploadButton()).toBeDisabled();
    _pickFile(new File(["id"], "deaths.csv", { type: "text/csv" }));
    expect(_getUploadButton()).toBeEnabled();
  });
});
