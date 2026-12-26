import type { AvaDataTypeT } from "$/models/datasets/AvaDataType/AvaDataType.types.ts";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import type { UnknownObject, UUID } from "@avandar/utils";

/** Public type for query result ID. */
export type QueryResultId = UUID<"QueryResult">;

/** Public type for query result column. */
export type QueryResultColumn = {
  name: string;
  dataType: AvaDataTypeT;
  /**
   * True for a LIST column, such as a case type field that keeps every
   * value. Its `dataType` is `varchar` because a list renders as text.
   * Controls that build SQL from a column's values, like a dashboard filter,
   * leave it out. Absent means false.
   */
  isArray?: boolean;
  /**
   * The period of a per-period field read whole, known when the query was
   * built in the query builder. A results grid labels each period by it.
   * Absent for any other column, and for a raw SQL result.
   */
  bucketGrain?: ConceptAttribute.BucketGrain;
};

/** Result returned by query. */
export type QueryResult<T extends UnknownObject = UnknownObject> = {
  id: QueryResultId;
  columns: QueryResultColumn[];
  data: T[];

  /** The number of rows in the `data` array */
  numRows: number;
};

/** Public type for query result page. */
export type QueryResultPage<T extends UnknownObject = UnknownObject> =
  QueryResult<T> & {
    /**
     * The total number of rows in the data store (for the query that
     * generated this page)
     */
    totalRows: number;

    /**
     * The total number of pages in the data store (for the query that
     * generated this page)
     */
    totalPages: number;

    /** The next page number, or undefined if there is no next page */
    nextPage: number | undefined;

    /** The current page number */
    pageNum: number;

    /** The previous page number, or undefined if there is no previous page */
    prevPage: number | undefined;
  };
