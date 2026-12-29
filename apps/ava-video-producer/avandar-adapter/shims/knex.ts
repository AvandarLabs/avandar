import { sqlBuilder } from "./sqlBuilder";

/**
 * Offline Knex shim for the video-producer product bundle, where product query
 * modules import Knex at top level while film previews render from fixtures.
 * Returns the throwing `sqlBuilder` proxy so imports succeed while accidental
 * query execution fails loudly.
 */
export default function knex(): typeof sqlBuilder {
  return sqlBuilder;
}
