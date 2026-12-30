import {
  camelCaseKeysDeep,
  isPlainObject,
  isString,
  traverse,
} from "@avandar/utils";
import { Parser } from "node-sql-parser";

/** Both storage buckets checked by the copy command. */
export const PUBLISHED_BUCKETS = ["published", "published-private"] as const;

/** Storage buckets that hold published page files. */
export type Bucket = (typeof PUBLISHED_BUCKETS)[number];

/** A folder that holds published files, one folder per page inside it. */
export type FilesFolder = "dashboards" | "data-pages";

/** A page whose stored row says it is published. */
export type PublishedPage = {
  id: string;
  visibility: "public" | "workspace";
  snapshotRevision: string;
  config: unknown;
};

/** One stored file. `path` starts below its folder: `<pageId>/...`. */
export type StoredFile = {
  path: string;
  size: number;
  eTag: string;
};

/** Marks files that were stored before each publication had its own folder. */
const LEGACY_SNAPSHOT_REVISION = "00000000-0000-0000-0000-000000000000";
const UUID_REGEX = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
const QUOTED_UUID_REGEX = /"([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})"/giu;
const PARSER = new Parser();

function _getDatasetIds(sql: string): string[] {
  try {
    return PARSER.tableList(sql, { database: "PostgresQL" })
      .map((entry) => {
        return entry.split("::").at(-1) ?? "";
      })
      .filter((tableName) => {
        return UUID_REGEX.test(tableName);
      });
  } catch {
    // DuckDB reads more than this parser does. A dataset's name has hyphens,
    // so it is in double quotes, unlike an id that is only a value.
    return Array.from(sql.matchAll(QUOTED_UUID_REGEX), (match) => {
      return match[1] ?? "";
    });
  }
}

/**
 * The query a chart runs. Content in the first format holds it as `sql`, which
 * the app turns into `nlQuery` when it reads the page.
 */
function _getChartSql(props: Record<string, unknown>): string | undefined {
  const query = props["nlQuery"];
  const rawSql =
    query === undefined
      ? props["sql"]
      : isPlainObject(query)
        ? query["rawSql"]
        : undefined;
  return isString(rawSql) ? rawSql : undefined;
}

/** The files a page's content needs, such as `datasets/<id>.parquet`. */
function _getNamesInContent(config: unknown): string[] {
  const names = new Set<string>();
  // The database stores keys in snake case. The app reads them in camel case.
  const content = isPlainObject(config) ? camelCaseKeysDeep(config) : config;
  traverse(content, (node) => {
    if (!isPlainObject(node) || !isPlainObject(node["props"])) {
      return;
    }
    const props = node["props"];
    const rawSql = node["type"] === "DataViz" ? _getChartSql(props) : undefined;
    if (rawSql !== undefined) {
      _getDatasetIds(rawSql).forEach((datasetId) => {
        // Files are named in lower case, however the query spells the id
        names.add(`datasets/${datasetId.toLowerCase()}.parquet`);
      });
    }
    const mapId = node["type"] === "Map" ? props["mapId"] : undefined;
    if (isString(mapId) && UUID_REGEX.test(mapId)) {
      names.add(`maps/${mapId.toLowerCase()}.json`);
    }
  });
  return Array.from(names);
}

/** Reads which stored files belong to what a page has published now. */
export const PublishedPageFiles = {
  /** The bucket that holds a page's files. */
  getBucket: (page: Readonly<PublishedPage>): Bucket => {
    return page.visibility === "public" ? "published" : "published-private";
  },

  /** Whether a stored file is part of what the page has published now. */
  isPublishedNow: (
    options: Readonly<{ page: Readonly<PublishedPage>; path: string }>,
  ): boolean => {
    const { page, path } = options;
    return (
      path.startsWith(`${page.id}/revisions/${page.snapshotRevision}/`) ||
      (page.snapshotRevision === LEGACY_SNAPSHOT_REVISION &&
        path.startsWith(`${page.id}/datasets/`))
    );
  },

  /** Every file the page's content needs, as paths below the folder. */
  getNeededPaths: (page: Readonly<PublishedPage>): string[] => {
    // A workspace page draws its maps live: only a public one has map files
    const names = _getNamesInContent(page.config).filter((name) => {
      return page.visibility === "public" || !name.startsWith("maps/");
    });
    return names.map((name) => {
      return page.snapshotRevision === LEGACY_SNAPSHOT_REVISION &&
        name.startsWith("datasets/")
        ? `${page.id}/${name}`
        : `${page.id}/revisions/${page.snapshotRevision}/${name}`;
    });
  },
};
