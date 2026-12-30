/* oxlint-disable typescript/no-namespace */
import type {
  QueryResultColumnBindingRegistry,
  QueryResultColumnBindings as QueryResultColumnBindingsT,
} from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types.ts";

/**
 * Result-column identities for callers that save chart bindings or reconcile
 * a new query result with its preceding columns.
 */
export namespace QueryResultColumnBindings {
  /** Binds query result columns to stored field names. */
  export type T = QueryResultColumnBindingsT;
  /** Stores result column bindings by query identity. */
  export type Registry = QueryResultColumnBindingRegistry;
}
