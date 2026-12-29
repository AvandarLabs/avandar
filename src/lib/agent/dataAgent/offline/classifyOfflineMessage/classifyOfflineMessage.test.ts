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
    ["Pin the big quarterly regional sales chart to the dashboard", false],
    ["How many users pin this dashboard?", false],
    ["How many users pin the sales chart to the dashboard?", false],
    ["How many users pin this dashboard? Pin this chart at the top.", true],
  ])("classifies %s", (message, expected) => {
    expect(isDashboardEditRequest(message)).toBe(expected);
  });
});
