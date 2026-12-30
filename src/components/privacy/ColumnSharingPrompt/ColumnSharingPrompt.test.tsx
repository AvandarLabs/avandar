import { describe, expect, it, vi } from "vitest";
import { ColumnSharingPrompt } from "@/components/privacy/ColumnSharingPrompt/ColumnSharingPrompt";
import { fireEvent, render, screen } from "@/test-utils";

const LISTS = [
  { columnName: "Estado", labels: ["Cerrada", "En revisión"] },
  { columnName: "Tipo", labels: ["Consulta", "Queja"] },
];

function _renderPrompt(): ReturnType<typeof vi.fn> {
  const onAnswer = vi.fn();
  render(
    <ColumnSharingPrompt
      datasetName="Requests"
      lists={LISTS}
      onAnswer={onAnswer}
    />,
  );
  return onAnswer;
}

function _click({
  role,
  name,
}: {
  role: "button" | "checkbox";
  name: string;
}): void {
  fireEvent.click(screen.getByRole(role, { name }));
}

describe("ColumnSharingPrompt", () => {
  it("names the dataset and shows every value that would be sent", () => {
    _renderPrompt();

    expect(screen.getByText("Requests")).toBeInTheDocument();
    expect(screen.getByText("Cerrada, En revisión")).toBeInTheDocument();
    expect(screen.getByText("Consulta, Queja")).toBeInTheDocument();
  });

  it("shares every column unless one is unticked", () => {
    const onAnswer = _renderPrompt();

    _click({ role: "button", name: "Share" });

    expect(onAnswer).toHaveBeenCalledWith({
      kind: "shared",
      columnNames: ["Estado", "Tipo"],
    });
  });

  it("leaves out an unticked column", () => {
    const onAnswer = _renderPrompt();

    _click({ role: "checkbox", name: "Tipo" });
    _click({ role: "button", name: "Share" });

    expect(onAnswer).toHaveBeenCalledWith({
      kind: "shared",
      columnNames: ["Estado"],
    });
  });

  it("cannot share with nothing ticked", () => {
    _renderPrompt();

    _click({ role: "checkbox", name: "Estado" });
    _click({ role: "checkbox", name: "Tipo" });

    expect(screen.getByRole("button", { name: "Share" })).toBeDisabled();
  });

  it("answers no for Don't share", () => {
    const onAnswer = _renderPrompt();

    _click({ role: "button", name: "Don't share" });

    expect(onAnswer).toHaveBeenCalledWith({ kind: "refused" });
  });
});
