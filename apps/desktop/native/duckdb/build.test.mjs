/**
 * Unit and integration tests for the native DuckDB and spatial kit builder
 * and validator.
 */
import { describe } from "node:test";
import { registerArchiveNoticeMappingTests } from "./buildTest/archiveNoticeMappingSuite.mjs";
import { registerCacheInvalidationTests } from "./buildTest/cacheInvalidationSuite.mjs";
import { registerCliAndManifestTests } from "./buildTest/cliAndManifestSuite.mjs";
import { registerLockingTests } from "./buildTest/lockingSuite.mjs";
import { registerStagingAndCacheTests } from "./buildTest/stagingAndCacheSuite.mjs";
import { registerValidationPolicyTests } from "./buildTest/validationPolicySuite.mjs";
import { registerValidationSchemaTests } from "./buildTest/validationSchemaSuite.mjs";

describe("native DuckDB kit builder and validator", () => {
  registerValidationSchemaTests();
  registerValidationPolicyTests();
  registerCacheInvalidationTests();
  registerLockingTests();
  registerStagingAndCacheTests();
  registerCliAndManifestTests();
  registerArchiveNoticeMappingTests();
});
