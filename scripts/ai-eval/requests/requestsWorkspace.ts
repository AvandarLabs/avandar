import type { CovidDataset } from "../covid/covidWorkspace";

/**
 * An invented workbook of community requests, as Avandar imports a sheet:
 * every column is text, dates are Excel serial numbers, and three columns
 * are empty. Every person, address, phone number, and description in it is
 * made up.
 */
export const REQUESTS_DATASETS: readonly CovidDataset[] = [
  {
    id: "3d6b0c7e-52a1-4f7d-9c84-7e1a2b90f6d3",
    name: "Solicitudes de la comunidad.xlsx",
    fileName: "community-requests-small.csv",
    truthViewName: "requests",
    columns: [
      { name: "Código", dataType: "varchar" },
      { name: "Fecha de registro", dataType: "varchar" },
      { name: "Tipo", dataType: "varchar" },
      { name: "Estado", dataType: "varchar" },
      { name: "Responsable", dataType: "varchar" },
      { name: "Solicitante", dataType: "varchar" },
      { name: "Teléfono", dataType: "varchar" },
      { name: "Región", dataType: "varchar" },
      { name: "Provincia", dataType: "varchar" },
      { name: "Distrito", dataType: "varchar" },
      { name: "Dirección", dataType: "varchar" },
      { name: "Descripción", dataType: "varchar" },
      { name: "Fecha de cierre", dataType: "varchar" },
      { name: "Observaciones", dataType: "varchar" },
      { name: "Adjuntos", dataType: "varchar" },
    ],
  },
];
