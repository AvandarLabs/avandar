import { sqlBuilder } from "./sqlBuilder";

/**
 * Inert Knex shim for the offline video-producer product bundle. Product query
 * modules import Knex at top level, while film previews render from fixtures.
 */
export default function createOfflineKnex(): typeof sqlBuilder {
  return sqlBuilder;
}
