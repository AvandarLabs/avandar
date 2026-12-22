import { describe, expect, it } from "vitest";
import { isDashboardEditRequest } from "./classifyOfflineMessage";

describe("dashboard layout intent", () => {
  it.each([
    ["Insert a heading at the top of the dashboard", true],
    ["Pin this chart to the dashboard", true],
    ["Show these dashboard charts in two columns", true],
    ["Mostrar estos gráficos del tablero en dos columnas", true],
    ["How many customers have a missing PIN?", false],
    ["Cuántos clientes tienen un PIN faltante?", false],
    ["Insert a row into the dataset", false],
  ])("classifies %s", (message, expected) => {
    expect(isDashboardEditRequest(message)).toBe(expected);
  });
});
