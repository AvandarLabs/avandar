import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EvalDatabase } from "../runtime/EvalDatabase";
import {
  PENDING_STATUSES,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  REQUESTS_QUESTIONS,
} from "./requestsQuestions/requestsQuestions";
import { REQUESTS_DATASETS } from "./requestsWorkspace";

const DATA_DIR = resolve(
  import.meta.dirname,
  "../../../tests/data/community-requests-small",
);

/** Every non-empty choice of statuses, as lists. */
const STATUS_CHOICES = REQUEST_STATUSES.reduce<string[][]>(
  (choices, status) => {
    return [
      ...choices,
      ...choices.map((choice) => {
        return [...choice, status];
      }),
    ];
  },
  [[]],
).slice(1);

describe("the community requests workbook", () => {
  const tempDir = mkdtempSync(join(tmpdir(), "requests-eval-"));
  let database: EvalDatabase | undefined;

  beforeAll(async () => {
    database = await EvalDatabase.open({
      databasePath: join(tempDir, "requests.duckdb"),
      dataDir: DATA_DIR,
      datasets: REQUESTS_DATASETS,
    });
  });

  afterAll(() => {
    database?.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  /** The names tied for the largest count, and that count. */
  async function _getLeaders(options: {
    columnName: string;
    filterSql: string;
  }): Promise<{ names: unknown[]; total: number }> {
    const { columnName, filterSql } = options;
    const { rows } = await database!.query(
      `SELECT "${columnName}", count(*) FROM requests WHERE ${filterSql} GROUP BY 1 ORDER BY 2 DESC`,
    );
    const total = Number(rows[0]![1]);
    const names = rows
      .filter((row) => {
        return row[1] === total;
      })
      .map((row) => {
        return row[0];
      });
    return { names, total };
  }

  function _getPendingLeaders(
    statuses: readonly string[],
  ): ReturnType<typeof _getLeaders> {
    return _getLeaders({
      columnName: "Responsable",
      filterSql: `"Estado" IN ('${statuses.join("', '")}')`,
    });
  }

  it("has one person with the most pending requests", async () => {
    expect(await _getPendingLeaders(PENDING_STATUSES)).toEqual({
      names: ["Nerea Villablanca"],
      total: 10,
    });
  });

  it("never gives that person for any other choice of statuses", async () => {
    const otherChoices = STATUS_CHOICES.filter((choice) => {
      return choice.join() !== PENDING_STATUSES.join();
    });
    const leaders = await Promise.all(otherChoices.map(_getPendingLeaders));

    expect(leaders).toHaveLength(254);
    expect(
      leaders.filter(({ names }) => {
        return names.includes("Nerea Villablanca");
      }),
    ).toEqual([]);
  });

  it.each([
    ["Región", "Costa Clara", 12],
    ["Provincia", "Monte Cedro", 7],
    ["Distrito", "El Molino", 5],
  ])(
    "has one %s with the most collection points",
    async (columnName, name, total) => {
      const collectionPoints = `"Tipo" = '${REQUEST_TYPES[0]}'`;

      expect(
        await _getLeaders({ columnName, filterSql: collectionPoints }),
      ).toEqual({ names: [name], total });
    },
  );

  it.each([
    ["Región", "Costa Clara"],
    ["Provincia", "Monte Cedro"],
    ["Distrito", "El Molino"],
  ])(
    "gives another %s when every kind of request is counted",
    async (columnName, name) => {
      const leaders = await _getLeaders({ columnName, filterSql: "true" });

      expect(leaders.names).not.toContain(name);
    },
  );

  it("uses exactly the labels the questions grade by", async () => {
    const statuses = await database!.query(
      `SELECT DISTINCT "Estado" FROM requests`,
    );
    const types = await database!.query(`SELECT DISTINCT "Tipo" FROM requests`);

    expect(statuses.rows.flat().sort()).toEqual([...REQUEST_STATUSES].sort());
    expect(types.rows.flat().sort()).toEqual([...REQUEST_TYPES].sort());
  });

  it("returns more than one row for every question's truth query", async () => {
    const queries = REQUESTS_QUESTIONS.flatMap((question) => {
      return Object.values(question.truth);
    });
    const results = await Promise.all(queries.map(database!.query));

    expect(
      results.every((result) => {
        return result.rows.length > 1;
      }),
    ).toBe(true);
  });
});
