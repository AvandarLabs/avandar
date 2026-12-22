import { describe, expect, it } from "vitest";
import { isDashboardEditRequest } from "./classifyOfflineMessage";

describe("dashboard layout intent", () => {
  it.each([
    ["Insert a heading at the top of the dashboard", true],
    ["Pin this chart to the dashboard", true],
    ["Show these dashboard charts in two columns", true],
    ["Mostrar estos gráficos del tablero en dos columnas", true],
    ["Show null counts side by side", false],
    ["Muestra valores nulos lado a lado", false],
    ["Show charts side by side", true],
    ["Muestra gráficos lado a lado", true],
    ["Show null counts in two columns", false],
    ["Mostrar valores nulos en dos columnas", false],
    ["Cuántos nulos hay en dos columnas", false],
    ["How many customers set their PIN after June?", false],
    ["Muestra estos gráficos del tablero en dos columnas", true],
    ["Muéstrame los gráficos en dos columnas", true],
    ["Inserta un encabezado arriba del tablero", true],
    ["Fija este gráfico al panel", true],
    ["How many customers have a missing PIN?", false],
    ["Cuántos clientes tienen un PIN faltante?", false],
    ["Insert a row into the dataset", false],
  ])("classifies %s", (message, expected) => {
    expect(isDashboardEditRequest(message)).toBe(expected);
  });
});
