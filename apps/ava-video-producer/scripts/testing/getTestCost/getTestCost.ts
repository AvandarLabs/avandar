/**
 * The slowest test files and roughly how many processor seconds each takes.
 * The list only spreads work evenly between CI shards. A number that is out
 * of date, or a slow file that is missing, makes the shards less even and
 * changes nothing about what runs.
 */
export const SLOW_TEST_FILES: Readonly<Record<string, number>> = {
  "src/stock/textFit/__tests__/ownBoxPresets.integration.test.tsx": 110,
  "scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.edits.test.ts": 95,
  "scripts/showcase/__tests__/showcase-server-starts-and-serves-bounded-routes.integration.test.ts": 75,
  "scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.themes.test.ts": 55,
  "src/stock/presets/CommunityCoordinationTable/__tests__/coordinationPlan.integration.test.ts": 55,
  "scripts/showcase/ShowcaseFilms/__tests__/ShowcaseFilms.test.ts": 45,
  "scripts/showcase/createCaptionFilesFromRequest/createCaptionFilesFromRequest.test.ts": 40,
  "src/stock/graphics-charts/BarRace/__tests__/BarRace.crossings.test.tsx": 35,
  "src/stock/graphics-charts/BarRace/__tests__/BarRace.themes.test.tsx": 35,
  "src/stock/presets/BenefitShortfallCorrection/__tests__/paymentReconciliation.integration.test.ts": 30,
  "scripts/__tests__/render-commands-check-text-fit-once.integration.test.ts": 30,
  "scripts/MotionRequests/MotionRequests.test.ts": 25,
};

/** What a file that is not in the list takes on average. */
const USUAL_SECONDS = 2.5;

/** Estimates the processor seconds a set of test files takes. */
export function getTestCost(files: readonly string[]): number {
  return files.reduce((total, file) => {
    return total + (SLOW_TEST_FILES[file] ?? USUAL_SECONDS);
  }, 0);
}
