import { describe, expect, it } from "vitest";
import { getColumnNameWords } from "@/lib/agent/dataAgent/getColumnNameWords/getColumnNameWords";

describe("getColumnNameWords", () => {
  it.each([
    ["Fecha de Registro", ["fecha", "de", "registro"]],
    ["fechaDeRegistro", ["fecha", "de", "registro"]],
    ["FECHA_DE_REGISTRO", ["fecha", "de", "registro"]],
    ["Dirección", ["direccion"]],
    ["  Tipo (sub-tipo) ", ["tipo", "sub", "tipo"]],
    ["المسؤول", ["المسوول"]],
    ["负责人", ["负责人"]],
  ])("reads the words of %s", (columnName, words) => {
    expect(getColumnNameWords(columnName)).toEqual(words);
  });
});
