import { describe, expect, it } from "vitest";
import {
  isDashboardEditRequest,
  isNonMapDashboardEdit,
} from "./classifyOfflineMessageHelpers";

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
    ["Inserte un encabezado arriba del tablero", true],
    ["Fije este gráfico al panel", true],
    ["Insértame un encabezado en el tablero", true],
    ["Fijen este gráfico al panel", true],
    ["How many rows were inserted into the table?", false],
    ["How many customers reset their PIN after receiving a new card?", false],
    ["How many customers have a missing PIN?", false],
    ["Cuántos clientes tienen un PIN faltante?", false],
    ["Insert a row into the dataset", false],
    ["How many users pinned this dashboard last week?", false],
    ["How many customers entered an invalid PIN this week on the card?", false],
    ["How many PINs were reset on this card?", false],
    ["She pins this chart every morning", false],
    ["Pin the new chart", true],
    ["Pin it to the dashboard", true],
    ["Pin that at the top", true],
    ["Pin this dashboard at the top", true],
    ["Pin the sales chart to the dashboard", true],
    ["Pin the sales chart to the dashboard above the table", true],
    ["Pin the quarterly regional sales chart to the dashboard", true],
    ["Pin the big quarterly regional sales chart to the dashboard", true],
    ["How many users pin this dashboard?", false],
    ["How many users pin the sales chart to the dashboard?", false],
    ["How many users pin this dashboard? Pin this chart at the top.", true],
    ["Pin it to this dashboard", true],
    ["Pin that to my dashboard", true],
    ["Pin this to our dashboard", true],
    ["How many users pin this to our dashboard?", true],
    ["Pin the sales chart to my dashboard", true],
    ["Pin the sales chart to our dashboard", true],
    ["How many users pin the sales chart to my dashboard?", false],
    ["Pin this to the Budget dashboard", true],
    ["Pin this to the Budget dashboard above the table", true],
    ["Pin that to the Budget dashboard above the table", true],
    ["Pin that to our main sales dashboard", true],
    ["Pin the sales chart to the Budget dashboard", true],
    ["Pin this onto Budget dashboard", true],
    ["Pin this to the Q4 regional Budget review dashboard", true],
    ["How many users pin this to the Budget dashboard?", false],
    [
      "How many customers entered an invalid PIN this week on the support dashboard?",
      false,
    ],
    ["Pin this dashboard", false],
    [
      "How many users pin this dashboard? Pin this to the Budget dashboard.",
      true,
    ],
  ])("for %s, isDashboardEditRequest returns %s", (message, expected) => {
    expect(isDashboardEditRequest(message)).toBe(expected);
  });
});

describe("dashboard edits that only mention a map", () => {
  it.each([
    ['Rename this dashboard to "Map of cases"', true],
    ["Add a heading above the map", true],
    ["Add a bar chart below the map", true],
    ["Agrega un encabezado arriba del mapa", true],
    ["Add the Origins map to the dashboard", false],
    ["Add a map below the chart", false],
    ["Agrega un mapa debajo de la tabla", false],
    ["Add a chart of cases on a map", false],
    ["Pin the map to this dashboard", false],
  ])("for %s, isNonMapDashboardEdit returns %s", (message, expected) => {
    expect(isNonMapDashboardEdit(message)).toBe(expected);
  });
});
