/* oxlint-disable typescript/no-namespace */
import type {
  QueryResultColumnBindingRegistry,
  QueryResultColumnBindings as QueryResultColumnBindingsT,
} from "./QueryResultColumnBindings.types.ts";

/**
 * Result-column identities for callers that save chart bindings or reconcile
 * a new query result with its preceding columns.
 */
export namespace QueryResultColumnBindings {
  export type T = QueryResultColumnBindingsT;
  export type Registry = QueryResultColumnBindingRegistry;
}
