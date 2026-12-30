import { describe, expect, it } from "vitest";
import { nameCountedLabels } from "@/lib/agent/dataAgent/columnLabels/nameCountedLabels/nameCountedLabels";

const PENDING = {
  columnName: "Estado",
  groups: [["En revisión", "Recibida", "Requiere información"]],
};

function _name(text: string): string {
  return nameCountedLabels({ text, columns: [PENDING] });
}

describe("nameCountedLabels", () => {
  it("adds nothing when the text names every label", () => {
    const text =
      "Conté como pendientes: en revision, RECIBIDA y Requiere información.";

    expect(_name(text)).toBe(text);
  });

  it("adds one line with every label when the text leaves one out", () => {
    expect(_name("Conté las que están en revisión o recibida.")).toBe(
      "Conté las que están en revisión o recibida.\n\nEstado: En revisión, Recibida, Requiere información",
    );
  });

  it("does not take part of a word for a label", () => {
    expect(
      nameCountedLabels({
        text: "Solicitudes recibidas.",
        columns: [{ columnName: "Estado", groups: [["Recibida"]] }],
      }),
    ).toBe("Solicitudes recibidas.\n\nEstado: Recibida");
  });

  it("adds a line per column, and separates two groups", () => {
    expect(
      nameCountedLabels({
        text: "Resumen.",
        columns: [
          { columnName: "Estado", groups: [["Recibida "], ["Cerrada"]] },
          { columnName: "Tipo", groups: [["Consulta"]] },
        ],
      }),
    ).toBe("Resumen.\n\nEstado: Recibida / Cerrada\n\nTipo: Consulta");
  });

  it("finds a Chinese label inside running text", () => {
    const text = "统计了待处理的请求。";

    expect(
      nameCountedLabels({
        text,
        columns: [{ columnName: "状态", groups: [["待处理"]] }],
      }),
    ).toBe(text);
  });

  it("adds nothing when no column is narrowed", () => {
    expect(nameCountedLabels({ text: "Todo.", columns: [] })).toBe("Todo.");
  });
});
