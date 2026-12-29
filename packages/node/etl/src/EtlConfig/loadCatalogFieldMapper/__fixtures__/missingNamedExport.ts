/**
 * Test fixture: a module with no function exported under its file's base
 * name, so a loader that reads `missingNamedExport` finds nothing.
 */
export function otherName(): unknown {
  return undefined;
}
