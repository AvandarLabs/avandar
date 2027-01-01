import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Builds the layers, columns and rows used by the inspector's grouped point
 * results tests.
 */
export const PointResultsFixtures = {
  /** A named text column for a point results table. */
  makeColumn(name: string): QueryColumn.T {
    return QueryColumn.makeFromDatasetColumn(
      Model.make("DatasetColumn", {
        id: uuid<DatasetColumn.Id>(),
        datasetId: uuid<Dataset.Id>(),
        workspaceId: uuid<Workspace.Id>(),
        createdAt: "2026-11-09T00:00:00.000Z",
        updatedAt: "2026-11-09T00:00:00.000Z",
        name,
        originalName: name,
        originalDataType: "VARCHAR",
        dataType: "varchar",
        detectedDataType: "VARCHAR",
        description: undefined,
        columnIdx: 0,
      }),
    );
  },

  /** A layer whose popup lists one column and links to `path`. */
  makeLayer(
    options: Readonly<{ name: string; column: string; path: string }>,
  ): MapLayer.T {
    const column = PointResultsFixtures.makeColumn(options.column);
    const base = MapLayer.makeEmpty(options.name);
    return {
      ...base,
      source: { ...base.source, queryColumns: [column] },
      popup: {
        columnIds: [column.id],
        action: {
          label: `Open ${options.column}`,
          urlTemplate: `https://example.test/${options.path}`,
        },
      },
    };
  },

  /** Rows numbered from zero, each carrying both layers' columns. */
  makeRows(
    options: Readonly<{ prefix: string; numRows: number }>,
  ): GeoJSON.Feature[] {
    return Array.from({ length: options.numRows }, (_, id) => {
      const value = `${options.prefix}${id}`;
      return {
        type: "Feature",
        id,
        properties: { request: value, school: value },
        geometry: { type: "Point", coordinates: [10, 10] },
      };
    });
  },
};
