import path from "node:path";

const PRESETS_DIRECTORY = "src/stock/presets/";

/**
 * Preset folders whose labels still pick a text painter themselves. Remove a
 * folder here when its labels paint through the `Painted*` components.
 */
const UNCONVERTED_PRESET_FOLDERS = [
  "ChargeReferenceAlignment",
  "CoordinateQualityTriage",
  "DecisionFork",
  "DistanceBufferEnvelope",
  "DocumentRegionDriftCheck",
  "ExpectationOverlayCheck",
  "FieldConflictChoice",
  "GeometryDetailBudget",
  "GroupedValuePicker",
  "HouseholdMarketChoice",
  "InvalidTableQuarantine",
  "KeyedRowZipper",
  "LateTypeEvidence",
  "legacy",
  "MapClusterUnfold",
  "NestedDrilldownWindow",
  "NodeTraversal",
  "OrderedLockAcquisition",
  "PdfGridReconstruction",
  "PdfNearestLabelReview",
  "PooledDonorAllocation",
  "PredicatePushdownBoundary",
  "ProportionalSymbolArea",
  "ProseMeasurementLedger",
  "QueryColumnCacheGrowth",
  "ReadinessLatch",
  "RejectAndReplace",
  "ReleaseRepairObligations",
  "ResumableByteTransfer",
  "ReturningLearnerWorktable",
  "SavedSeedSeasonReturn",
  "ScheduleBuffer",
  "SchemaPlanLocalExecution",
  "SchoolCostSatchel",
  "SchoolLunchTrayComposition",
  "ScopeAperture",
  "SealedHandoff",
  "SharedExperimentPredictions",
  "SharedReadingCircles",
  "SpatialGridBinning",
  "SpecimenAliquotBalance",
  "StatePreservingSourceRefresh",
  "TeacherLearningCover",
  "TermLimitedRevenueShare",
  "TradeoffPivot",
  "UtteranceToModelDraft",
];

/** Import patterns banning the painters behind a font profile dispatch. */
export const PRESET_PAINTER_IMPORT_PATTERNS = [
  {
    group: [
      "**/ClassicFitText",
      "**/GenericFitText",
      "**/ClassicLiteralDataText",
      "**/GenericLiteralDataText",
      "**/GenericText",
      "**/ClassicFitText.tsx",
      "**/GenericFitText.tsx",
      "**/ClassicLiteralDataText.tsx",
      "**/GenericLiteralDataText.tsx",
      "**/GenericText.tsx",
    ],
    message:
      "Paint measured text through PaintedFitText, PaintedLiteralDataText or PaintedSvgText, which pick the painter from the layout.",
  },
];

/** Selectors banning a preset from asking which font profile measured text. */
export const PRESET_PROFILE_SELECTORS = [
  {
    selector:
      "BinaryExpression[operator=/^[!=]==$/][right.value=/^(classic|generic)$/]:has(:matches(MemberExpression[property.name='profile'], ChainExpression > MemberExpression[property.name='profile']))",
    message:
      "Pass the measured layout to a Painted* component instead of reading its profile. A geometry fork Classic needs takes an exemption with its reason.",
  },
];

/**
 * True for a preset file that is not a test and is outside the folders above.
 * `no-preset-painter-imports` and `no-preset-profile-branches` check these
 * files.
 */
export function isGuardedPresetFile(appRelativeFile) {
  return (
    appRelativeFile.startsWith(PRESETS_DIRECTORY) &&
    !path.matchesGlob(appRelativeFile, "**/*.test.*") &&
    !path.matchesGlob(appRelativeFile, "**/__tests__/**") &&
    !UNCONVERTED_PRESET_FOLDERS.includes(
      appRelativeFile.slice(PRESETS_DIRECTORY.length).split("/")[0],
    )
  );
}
