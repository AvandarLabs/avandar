# Font System M9: The Classic and Curated Split Stays Inside the Text Primitives (Design)

- **Roadmap:** `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`, milestone M9.
- **Source:** `AVA-784`.
- **Branch:** `feat/fs-m9-profile-split`, cut from `c28ea4966` on `feat/video-producer-font-system`.
- **Kickoff decision applied:** branches that Classic parity needs stay, and are listed with their reason.
- **Out of scope by the roadmap:** geometry forks that Classic parity requires, and any change to what a theme draws or accepts.

Paths are relative to `apps/ava-video-producer` unless they start with `docs/`, `eslint/` or name the repository root. Preset paths in the tables are relative to `src/stock/presets`.

## Intent

A stock preset measures its text, then hands the measured layout to one painter. It does not ask whether the layout is Classic or curated, and it does not import the two painters behind that question. The few presets whose geometry really differs between the two keep their branch, with the reason written at the line. Nothing a film draws, accepts or refuses changes under any theme.

## Terms

- **Profile:** the field on a measured layout (`StockTextLayout`) that says how it was measured. `classic` means the legacy fonts with estimated widths and frozen SVG markup. `generic` means a **curated** font (Figtree Studio, Inter, JetBrains Mono) with exact glyph widths.
- **Dispatch:** the last lines of a preset's label component, which read the profile and pick one of two painters.
- **Re-anchored label:** a label measured where it lands on the canvas and painted at local coordinates, because an SVG group supplies the rest of the movement.
- **Witness:** other wording the same box can hold at another moment, checked without being painted.
- **Registry check:** `VIDEO_FONT_REGISTRY[fontId].source === "curated"`, the same question asked of the font instead of the layout.

## Live state at the start revision

Counted at `c28ea4966`, tests excluded. The profile counts match the controller's recount.

| Where | Count | Outcome |
| --- | --- | --- |
| `profile ===` or `!==` in presets | 88 branches in 85 files | 79 fold, 9 stay |
| Imports of the five painters in presets | 130 | 1 stays |
| Registry checks in presets | 39 in 39 files | 1 folds with its profile branch. See open question Q1 for the other 38 |
| Stage files | 3 branches | 1 stays, in the stage helper |
| Editor | 2 modules that hard-code curated font ids | Both read the registry |

The five painters are `ClassicFitText`, `GenericFitText`, `ClassicLiteralDataText`, `GenericLiteralDataText` and `GenericText`.

## How the design was checked

The design was built in a scratch copy of the app outside the repository, then compared with an untouched copy. Nothing from it is committed. It holds the three painters, the shared folds of decisions 2 and 4, and 21 converted branches in 18 presets that cover every dispatch shape. The editor fold was not prototyped.

| Check | Result |
| --- | --- |
| Full markup of all 170 presets, default and every declared example, under `classic`, `figtree-studio` and `inter-studio`, 19 frames each | 2,784 example and theme pairs, 52,896 frames, 0 differences |
| Full markup at all 180 frames of the 16 presets converted before the shared folds of decision 4 | 50,220 frames, 0 differences |
| Fit verdicts and issues for the same 2,784 pairs | 0 differences |
| Conversion gate, 20 presets (the 18, plus two that only reach the shared folds) | 9,261 rows, 0 failures |
| Type check of production code | Clean. Five test files and two font oracle helpers use what decision 4 removes |
| Strict lint of the shared folders | Clean after two comments are wrapped at 80 columns |
| Stage markup, captured with M5's script for every non-product shot of every shipped storyboard, three themes | 510 files, 0 differences |

The comparison found two side effects that no drawing shows:

- **Token editor filter.** Under a curated theme, 15 of the 19 literal-data presets read the whitespace highlight colour without reporting it. The shared painter reports it, so the editor's "used by this item" filter lists `color.highlight` for them, as it already does for the other four. Classic reports do not change.
- **One report entry.** Geometry Detail Budget's Classic report lists its two counts with their text instead of an empty string. No code reads that entry, and its verdict is the same.

## Decisions

### 1. Three painters take the measured layout (M9-D1)

Each painter takes `fitted`, the value `measureSlotForPaint` returned, and holds the only dispatch for its kind of text.

| Painter | Home | Replaces | Props besides `fitted` |
| --- | --- | --- | --- |
| `PaintedFitText` | `src/stock/primitives/FitText/PaintedFitText/` | 46 dispatches in 45 files | `position?`, `color?` |
| `PaintedLiteralDataText` | `src/stock/primitives/LiteralDataText/PaintedLiteralDataText/` | 19 dispatches in 19 files | `position?`, `color?` |
| `PaintedSvgText` | `src/stock/graphics-common/PaintedSvgText/` | 8 branches in 8 files, the painting half of `MeasuredSvgText`, and `LedgerCount` | `children`, `position?`, `fill?`, `dataAttributes?`, `ariaLabel?`, `opacity?`, `xmlSpace?` |

Each has its own folder because the testing rules allow one test file per directory outside `__tests__/`.

Rules the three share:

- **`fitted` may be undefined, and then nothing is painted.** That is what preflight returns after it records a failure, so the `if (!fitted) return null` guard leaves each preset.
- **`position` replaces the slot's `x`, `y` or both.** It absorbs the 23 re-anchored labels, including the Report, Journal, Teacher, Returning Learner and Shared Reading wrappers. A caller passes only the axis it moves: `PickerResultLabel`, `TranslatedStatementLabel` and `SelectionOptionLabel` pass `x` alone.
- **`slotId`, role, text and anchor come from `fitted.slot`.** Every preset passes the slot id it already put in the slot. Measurement returns the slot it was given, changed only in `availableBounds`, which no painter reads.

Rules for one painter:

- **`PaintedFitText`:** `color` defaults to the role's colour.
- **`PaintedLiteralDataText`:** `color` is passed on unchanged, because both painters behind it already default it. It reads `color.highlight` only on the curated path. Reading it earlier would report the token under Classic for text with no whitespace mark.
- **`PaintedSvgText`:** `children` is the exact native `<text>` Classic draws, returned unchanged. The curated path never copies `fill` or `data-*` from it. `AreaSiteOrdinal` draws Classic in the accent and curated in the role's colour, and `TriageTotal` and `LedgerCount` carry a data attribute only under Classic, so a copy would change curated markup. A caller that wants either passes it.

`FitText` and `LiteralDataText` keep their own dispatch. `FitText` can be called with no slot id and then emits no `data-text-slot`, so painting through `PaintedFitText` would add an attribute. `LiteralDataText` can paint with no measured layout at all.

**Alternatives weighed**

| Option | Why not |
| --- | --- |
| A component that takes the slot, measures it and paints it | Deletes about four more lines per preset, but many presets need the collector to build the slot, measure several times, or use the measured layout for an underline or a width |
| Give `FitText` an offset and delete the wrappers | Changes the error text and the `item` a failure names, and moves every wrapper onto another code path |

### 2. The measuring helper takes witnesses, and one helper lists a layout's lines (M9-D2)

- `measureSlotForPaint` gains `witnesses?: readonly { text, slotId, fieldPath }[]`. After measuring the slot it measures each witness in the same box, skips the one that shares the slot's id, and skips all of them when the layout is Classic. It still checks them when the slot itself failed, as `EnvelopeLabel` and `SeedCaption` do today.
- `getTextLinesFromLayout` in `wrapTextToLines.ts` returns the text of each painted line for either profile. `wrapTextToLines` and `RouteSummaryCard` use it.
- `DrillRecord` reads `measured.slot.fontSize` for both profiles. A Classic layout's font size is always its slot's.
- `LedgerCount` measures its slot under both profiles with `classicValidation: { policy: "target", text: "" }`, the rule that already means "Classic never bounded this text", and paints through `PaintedSvgText`. `CuratedLedgerCount.tsx` is deleted.

### 3. Nine preset branches stay (M9-D3)

This is the remaining-branch list for the report. Each gets a lint exemption at the line carrying its reason.

| File | What the branch picks | Why it stays |
| --- | --- | --- |
| `DecisionFork/ForkLabel/MeasuredForkLabel.tsx` | Refuses a Classic layout | `ForkLabel` sends only curated roles here, because Classic wraps with its own conservative widths and draws one `Text` per line. The branch narrows the type for a painter that draws one measured line at a time |
| `KernelDensitySpread/getKernelRadiusTextEnvelope/getKernelRadiusTextEnvelope.ts` | Whether to list the widest radius texts | The list is chosen by exact glyph widths. Classic has none and never checked other values |
| `legacy/getCounterEnvelopeTexts.ts` | Whether to list the widest counter texts | Same reason, for chart counters |
| `NodeTraversal/TraversalRouteSummary/TraversalRouteSummary.tsx` | The width that sizes the route pill | Classic's pill width comes from the frozen monospace estimate. A measured width would resize the pill |
| `PdfGridReconstruction/getGridLiteralCellLines.ts` | How a cell value wraps | Classic wraps at the frozen conservative width per character |
| `ProseMeasurementLedger/SentenceSpans/SentenceSpans.tsx` | Which sentence drawing to use | Classic draws one element per character at conservative positions. Curated draws measured runs with their own guides |
| `ProseMeasurementLedger/useProseSentenceLayout.ts` | Where each character sits | The positions behind the branch above, also used by the travelling copies |
| `ProvenancePeelback/CitationUnderline.tsx` | The underline's length | Classic's underline is as long as the frozen width estimate, not the text |
| `UtteranceToModelDraft/getPhrasePositionsFromSentenceParts.ts` | Where each phrase starts | Classic places phrases at conservative widths |

### 4. The stage branches and the presentation adapter (M9-D4)

`getTextPresentationFromRun` turns a measured style into font attributes and glyph spans. Its result has a Classic variant that is always empty, and all eight production callers pass a curated style. The only reader of the Classic variant is one test assertion.

- Its input narrows to `TextStyle`, its result loses `profile`, and the Classic variant and its assertion are deleted. The checks that existed only for that variant go from `GenericText`, `GenericFitTextLine`, `GenericLiteralDataGlyphs`, `CodeSpans`, `GenericSentenceTextLines` and `StageTheme.ts:95`.
- `StageTheme.ts:134` folds by calling `getGenericStageStyleFromRole`, which returns undefined for Classic. The message for a role that cannot be measured changes from "Unsupported stage text role" to that helper's "Unsupported stage text style". No test or doc quotes the old text.
- `getGenericStageStyleFromRole.ts:33` stays. It is the one stage helper that knows the profile.

Other profile checks outside presets stay where they are. They sit in the primitives and measuring code that own the split: `Text`, `Pill`, `FitText`, `LiteralDataText`, `CodeTokenText`, `useTerminalCommandPaint`, `stockTextSlots`, `getStockSlotLineBounds`, `getSharedGraphicTextSlots`, `getStockTextLayoutFromSlot` and `getIssuesFromTextStyle`.

### 5. The editor's font lists come from the registry (M9-D5)

The two places are `proposedFitFixes/buildCandidateFixesByReason.ts` and `capabilityIssues/capabilityIssueGuidance.ts`, both under `src/videoThemeEditor/FontFitStatus/`. Both list the fonts a one-click fix may switch to.

- Each font in `src/videoTheme/videoFontRegistry/videoFontRegistry.json` gains `spacing`: `"proportional"` or `"monospace"`. It is the one fact the registry lacks. Theme hashes do not read it, and the existing hash tests confirm that.
- A new module, `src/videoThemeEditor/FontFitStatus/ReplacementFonts/ReplacementFonts.ts`, derives four lists in registry order.

| List | Rule | Today's value, which does not change |
| --- | --- | --- |
| `compact` | Curated and proportional | Figtree Studio, Inter |
| `broadCoverage` | Every curated font | Figtree Studio, Inter, JetBrains Mono |
| `measured` | `compact`, then measured legacy proportional fonts | Figtree Studio, Inter, Arial |
| `measuredMono` | Measured monospace fonts, then the first compact font | Courier New, JetBrains Mono, Figtree Studio |

Order matters, because the editor offers at most three fixes. The help copy that says "such as Figtree Studio or Inter" stays as written: it gives examples, not a list.

### 6. Two lint rules keep the split out of presets (M9-D6)

`eslint/video-theme-restrictions.js` already holds the producer's import and syntax bans. It gains two rules that apply to non-test files in `src/stock/presets/`:

- `video-theme/no-preset-painter-imports`: no import of the five painters.
- `video-theme/no-preset-profile-branches`: no comparison of a `profile` member with `"classic"` or `"generic"`.

They are separate from the existing two rules, so exempting a line does not also turn off the ban on theme literals there.

The selectors were tried on the start revision and report exactly the 88 branches and 130 imports.

A branch that stays carries `// oxlint-disable-next-line video-theme/no-preset-profile-branches -- <reason>`. The repository already fails lint on an unused disable, so an exemption that stops being needed is reported. `MeasuredForkLabel` also needs one of the other rule for its `GenericText` import.

While the conversion runs, the plugin holds a list of preset folders not yet converted. Each batch removes its folders first, sees lint fail, then converts them and writes the exemption for any branch in them that stays. The last batch deletes the list.

A test that compares a list of file names was the alternative. It would keep each reason away from the branch it explains, and it would run later than lint.

## Batches

Every batch is one review and one gate run. The gate takes about 20 seconds a preset. A preset is converted whole, in one batch.

| Batch | Adds | Presets | Branches |
| --- | --- | --- | --- |
| B1 | `PaintedFitText`, the two lint rules with their pending list | 5: `outreach-household-revisits`, `report-page-bind`, `journal-receipts`, `chart-focus-edit`, `provenance-peelback` | 7 |
| B2 | Nothing new | 14: `actor-attribution-split`, `classroom-access-rearrangement`, `classroom-day-presence`, `cold-chain-custody`, `convoy-route-detour`, `fraction-material-translation`, `gis-layer-intersection-tally`, `kernel-density-spread`, `linked-parameter-rehearsal`, `location-uncertainty-boundary`, `population-normalized-map`, `practice-to-work-sample`, `qualify-apparent-conflict`, `referral-return-acknowledgement` | 15 |
| B3 | `witnesses` | 15: `reject-and-replace`, `returning-learner-worktable`, `saved-seed-season-return`, `schedule-buffer`, `school-cost-satchel`, `school-lunch-tray-composition`, `scope-aperture`, `sealed-handoff`, `shared-experiment-predictions`, `shared-reading-circles`, `spatial-grid-binning`, `specimen-aliquot-balance`, `teacher-learning-cover`, `term-limited-revenue-share`, `tradeoff-pivot` | 17 |
| B4 | `PaintedLiteralDataText` | 17: `charge-reference-alignment`, `document-region-drift-check`, `expectation-overlay-check`, `field-conflict-choice`, `grouped-value-picker`, `invalid-table-quarantine`, `keyed-row-zipper`, `late-type-evidence`, `ordered-lock-acquisition`, `pdf-grid-reconstruction`, `pdf-nearest-label-review`, `pooled-donor-allocation`, `predicate-pushdown-boundary`, `query-column-cache-growth`, `resumable-byte-transfer`, `schema-plan-local-execution`, `state-preserving-source-refresh` | 23 |
| B5 | `PaintedSvgText`, with `MeasuredSvgText` painting through it | 10: `coordinate-quality-triage`, `distance-buffer-envelope`, `geometry-detail-budget`, `household-market-choice`, `map-cluster-unfold`, `nested-drilldown-window`, `proportional-symbol-area`, `readiness-latch`, `release-repair-obligations`, `utterance-to-model-draft` | 14 |
| B6 | `getTextLinesFromLayout`, the narrowed adapter, the stage fold, and the end of the pending list | 2: `node-traversal`, `prose-measurement-ledger`. The `DecisionFork` and `legacy` folders only gain exemptions | 3 |
| B7 | `ReplacementFonts` | None | 0 |

B1 to B6 convert 79 branches in 63 presets. B7 touches no drawing and can run at any point. If Q1 is answered as recommended, its work is batch B8, after B6.

### The 79 branches that fold

| Shape | Files |
| --- | --- |
| Fitted label, painted where it was measured: 22 files, 23 branches | `ClassroomDayPresence/ClassroomAttendanceTotal/AttendanceValue`, `ConvoyRouteDetour/ConvoyLabel`, `KernelDensitySpread/KernelDensitySpreadLabels/KernelRadius`, `LinkedParameterRehearsal/RehearsalValue`, `NestedDrilldownWindow/DrillCompartments/DrillContextHeading`, `OrderedLockAcquisition/LockStateHeading`, `OutreachHouseholdRevisits/HouseholdOrdinal`, `OutreachHouseholdRevisits/OutreachLedgerValue`, `PopulationNormalizedMap/PopulationLegendValue`, `PopulationNormalizedMap/ZoneFraction/ZoneRate`, `ProseMeasurementLedger/ObservationSlot/ObservationTravelLabel`, `ProvenancePeelback/SourcePassageCopy/SourcePassageCopy`, `QueryColumnCacheGrowth/CacheColumnLabel`, `ReferralReturnAcknowledgement/ReferralLedger/ReferralLedgerValue`, `SavedSeedSeasonReturn/SeedCaption` (2, one for witnesses), `ScheduleBuffer/ScheduleValue`, `SchoolCostSatchel/SceneText`, `SpatialGridBinning/GridCellCount`, `SpecimenAliquotBalance/AliquotVolume`, `StatePreservingSourceRefresh/RefreshStateHeading`, `StatePreservingSourceRefresh/RefreshWriteCountLabel`, `TradeoffPivot/TradeoffLeafLabel` |
| Fitted label, re-anchored: 23 files, 25 branches | `ActorAttributionSplit/AttributionStampLabel`, `ChartFocusEdit/CategoryLabel` (2, one per painter), `ClassroomAccessRearrangement/LearnerOrdinal`, `ColdChainCustody/ContainerIdentityLabel`, `FractionMaterialTranslation/FractionMaterialTranslationFitText`, `GisLayerIntersectionTally/GisBadgeNumber`, `GroupedValuePicker/PickerDerivedResult/PickerResultLabel`, `JournalReceipts/JournalFitText`, `LocationUncertaintyBoundary/DistrictLabel`, `PracticeToWorkSample/MeasurementMark/MeasurementLabel`, `QualifyApparentConflict/TranslatedStatementLabel`, `RejectAndReplace/SelectionOptionLabel`, `ReportPageBind/ReportPageCopy/ReportSectionLabel`, `ReturningLearnerWorktable/ReturningLearnerWorktableFitText`, `SchemaPlanLocalExecution/PlannerExchange/PlannerCardLabel`, `SchoolLunchTrayComposition/TrayFitText`, `ScopeAperture/TopicLabel`, `SealedHandoff/EnvelopeLabel` (2, one for witnesses), `SharedExperimentPredictions/FlagOrdinal`, `SharedReadingCircles/SharedReadingCirclesFitText`, `TeacherLearningCover/TeacherLearningCoverFitText`, `TermLimitedRevenueShare/PeriodLabel`, `UtteranceToModelDraft/PositionedDraftLabels` |
| Literal data: 19 files, 19 branches | `ChargeReferenceAlignment/SourceContextValue`, `DocumentRegionDriftCheck/ComparisonTags/DocumentComparisonValue`, `ExpectationOverlayCheck/StationLiteralValue`, `FieldConflictChoice/ConflictLiteral`, `GroupedValuePicker/PickerLiteral`, `InvalidTableQuarantine/QuarantineRowValue`, `KeyedRowZipper/JoinLiteral`, `LateTypeEvidence/EvidenceLiteralValue`, `MapClusterUnfold/PointId`, `NestedDrilldownWindow/DrillLiteralLabel`, `OrderedLockAcquisition/LockLiteral`, `PdfGridReconstruction/GridLiteralLine`, `PdfNearestLabelReview/ReviewLiteral`, `PooledDonorAllocation/DonorToken/DonorMark`, `PredicatePushdownBoundary/PushdownLiteral`, `QueryColumnCacheGrowth/CacheLiteral`, `ResumableByteTransfer/ByteChunk/ByteOffsetLabel`, `SchemaPlanLocalExecution/ExecutionLiteral`, `StatePreservingSourceRefresh/RefreshLiteral` |
| Native Classic `<text>`: 8 files, 8 branches | `CoordinateQualityTriage/TriageTotal`, `DistanceBufferEnvelope/BufferNumeral`, `HouseholdMarketChoice/MarketAmount`, `MapClusterUnfold/LocationCounts/LocationBadgeValue`, `ProportionalSymbolArea/AreaSiteOrdinal`, `ReadinessLatch/ReadinessRibbonLabels/ReadinessWorkValue`, `ReleaseRepairObligations/ReleaseOrdinalText`, `UtteranceToModelDraft/SourceSentence/SourceFragmentText` |
| One of a kind: 4 files, 4 branches | `GeometryDetailBudget/DetailLedger/LedgerCount`, `NestedDrilldownWindow/DrillRecord`, `NodeTraversal/TraversalRouteSummary/RouteSummaryCard` (decision 2), `ProseMeasurementLedger/SentenceSpans/GenericSentenceTextLines` (decision 4) |

All are `.tsx`.

## Test strategy (red/green)

Each test fails before its code exists.

| Subject | Tests |
| --- | --- |
| `PaintedFitText` | For a Classic and for a curated role, a measured layout paints the same markup `FitText` paints for the same label. A label measured at a canvas position and given its local `position` paints the markup `FitText` paints at that position. An undefined layout paints nothing |
| `PaintedLiteralDataText` | The same three against `LiteralDataText`, with spaces and a tab in the value. Classic text without whitespace does not report `color.highlight` |
| `PaintedSvgText` | Classic returns the authored element unchanged. Curated paints the measured run at `position` with the given `fill`, and carries no `data-*` the caller did not pass |
| `measureSlotForPaint` | A curated witness that does not fit is reported under its own slot id, also when the slot itself fails. The witness that shares the slot's id is not measured again. Classic measures no witness |
| `getTextLinesFromLayout` | Covered by the existing `wrapTextToLines` and Node Traversal tests, which stay green |
| `ReplacementFonts` | Each list equals today's value. The existing tests that pin the order of offered fixes stay green |
| Lint rules | Each batch first removes its presets from the pending list, records the lint failure, then converts |
| Narrowed adapter | The type check is the test. Four test files and two font oracle helpers stop reading `profile` from the adapter's result, and one test file drops its assertion on the Classic variant |

`FitText` and `LiteralDataText` are fair oracles, because they keep their own dispatch. Conversions add no per-preset test: the existing preset suites and the checks below cover them.

## Verification plan

1. **Before any edit, at the start revision:**
   - Copy the 170 recorded baselines to a scratch folder, then replace Schema Column Evolution, Work Decomposition and Nested Drilldown Window with the copies M8 re-recorded. Only those three differ between the two sets. Never edit either source in place.
   - Capture full markup for all 170 presets with `markup.mts` (about 5 minutes) and stage markup with M5's `captureStageMarkup.mts`.
   - Run `pnpm theme:parity capture --theme classic <ids>` for the 63 presets, `decision-fork`, `code-focus` and the stage targets except `product-to-qetl`, which cannot be captured for a reason that predates this work.
2. **Every batch:** the batch's own tests and its presets' suites, type check, lint, the gate for its presets at `"failures":0`, and `markup.mts` for its presets with 0 markup, verdict and issue differences. B1 also runs theme parity for its five presets.
3. **On the final head:**
   - The gate for all 170 presets, because shared primitives change. It takes about an hour.
   - `markup.mts` for all 170 presets and the stage markup capture, both with 0 differences.
   - `pnpm theme:parity compare --theme classic` with the ids captured in step 1. A difference of 1 to 4 colour levels can be rasteriser noise. Settle one by drawing both revisions with the software rasteriser and comparing bytes.
   - `pnpm type-check:video-producer` from the repository root, strict lint, and the full producer suite.
   - `pnpm fonts:oracle`, because two of its helpers change.
4. **Report** the line change against `c28ea4966`, the final branch counts, and the table in decision 3.

The full-markup comparison is needed because the gate hashes whole markup under Classic only. Under the Studio themes it records where text sits, so a changed colour, slot id or data attribute would pass it.

The scripts, the prototype as a patch, the logs and the start revision's markup hashes for all 170 presets are in the run's evidence folder, `font-system-roadmap-run/m9-spec-evidence/`, beside the other milestones' evidence.

### Acceptance mapping

| Acceptance criterion | Covered by |
| --- | --- |
| Remaining branches listed with reasons | Decision 3, and Q1 for the registry checks |
| Classic markup identical, gate at zero failures | Steps 2 and 3 |
| Curated output unchanged for every built-in example | `markup.mts`, steps 2 and 3 |
| Type checks, lint and full suite pass | Step 3 |
| Measured line change reported | Step 4 |

## Docs

| File | Change |
| --- | --- |
| `docs/shared-scene-library.md` | Rows for the three painters. "Measured runs for drawing" says a measured label is painted through them |
| `docs/font-system/paint-measured-conversion.md` | A preset that measures its own text paints through a painter and does not read the profile. It says how to exempt a real geometry fork |
| `docs/video-theme.md`, `docs/theme-coverage/README.md` | The lint row gains the two preset bans |
| `docs/specs/` at the repository root | This spec moves to `docs/archive/` in the change that implements it |

## Size

The target is at least 600 net deleted lines of production code under `src/`, with tests and lint configuration excluded. The expected figure is about 680. The prototype deletes a net 101 lines (307 added, 408 removed) with 21 of the 79 branches converted and the shared additions of batches B1 to B6 paid for. At the savings measured per shape, the other 58 branches delete about 620 more, and the exemption comments and `ReplacementFonts` add back about 40. If the result falls short, the report says why. No code is compressed to reach it.

## Risks

| Risk | Guard |
| --- | --- |
| A caller drops a colour that differed from the role's | Full-markup comparison per batch |
| A re-anchored label loses its `position` and is drawn twice as far | Gate positions, full markup, and the `position` test |
| A witness is measured in another order, so a failure names another field | Verdict and issue comparison. The order in `measureSlotForPaint` matches the two presets' |
| Conflict with other work on presets | M7 and M8 are merged, and M12 starts after M9 |

## Decided question

### Q1. Should M9 also remove registry checks that change nothing?

**Decided: option A.** The 25 no-effect checks are removed in batch B8, after B6.

The 39 registry checks ask the same question of the font instead of the layout. `AVA-784` does not count them. `LedgerCount`'s goes in B5. The other 38 split in two.

**25 change nothing.** They withhold a container, or skip a check, under Classic. Classic layout never reads a container, so the check has no effect. A second scratch copy forced all 25 to their curated side:

| Check | Result |
| --- | --- |
| Full markup, verdicts and issues of the 23 presets involved, three themes | 363 pairs, 6,897 frames, 0 differences |
| Conversion gate for the same presets | 11,295 rows, 0 failures |
| Fit report | 115 Classic entries change. They now carry the container, which no code reads under Classic |

They are in `ActorAttributionSplit/ActorAttributionSplit`, `AquiferAllocationBalance/AquiferOwnershipKey`, `ArgumentBridge/ArgumentConclusion`, `BatchRelease/BatchTitle`, `CoordinateFrameRegistration/RegistrationLedgerCoordinatePair/RegistrationLedgerCoordinatePair`, `DisclosureAperture/DisclosureFieldText`, `EntitySpineAssembly/EntitySpineRowLabels/EntitySpineRowLabels`, `ExceptionDetour/ExceptionOutcome`, `GisLayerIntersectionTally/GisBadgeNumber`, `InterpretedCaseDialogue/DialogueWording`, `JournalReceipts/JournalFitText`, `LocationUncertaintyBoundary/AssignmentRow/AssignmentRow`, `OfflineLedger/LedgerCopy`, `OfflineLedger/LedgerEntryText`, `OutreachHouseholdRevisits/HouseholdOrdinal`, `PeerContributionRecognition/RecognitionExchange/RecognitionResponse/AcknowledgmentBox`, `PocketInference/PocketFitText`, `PrivateCaseConversation/useConversationRoomFit`, `QueryColumnCacheGrowth/fitTextInsideCacheGrid`, `ReturningLearnerWorktable/ReturningLearnerWorktableFitText`, `SchemaPlanLocalExecution/LocalQueryResult`, `SchemaPlanLocalExecution/PlannerExchange/PlannerCardLabel`, `SchoolLunchTrayComposition/TrayFitText`, `SharedReadingCircles/SharedReadingCirclesFitText` and `TeacherLearningCover/TeacherLearningCoverFitText`.

**13 change a drawing or a verdict, and stay either way.**

| File | What differs under Classic |
| --- | --- |
| `CapabilityMatrix/getCapabilityColumnFocusBox.ts` | Where the focus frame's top edge sits |
| `ComputeCapacityConsolidation/HostBay/HostBay.tsx` | How tall the folded bay is |
| `ConvoyRouteDetour/ConvoyLabel.tsx` | The label's height |
| `DecisionFork/ForkLabel/ForkLabel.tsx` | Which label component draws, as in decision 3 |
| `FeedbackRefinement/FeedbackNoteLabel.tsx` | The note keeps its pose on motion curves that curated text refuses |
| `LinkedParameterRehearsal/LinkedParameterRehearsal.tsx` | No list of extreme values to check |
| `LinkedParameterRehearsal/RehearsalValue.tsx` | Which of those values are measured |
| `NestedDrilldownWindow/DrillRecord.tsx` | The record label's layout |
| `PooledDonorAllocation/DonorToken/useDonorTokenPresentation.ts` | The earmark tag's shape |
| `PopulationNormalizedMap/PopulationLegendValue.tsx` | Which field a failure names |
| `QualifyApparentConflict/QuestionMark.tsx` | Where opacity and accessibility attributes sit in the markup |
| `ReleaseRepairObligations/ReleaseArtifact/getReleaseNotchTipXFromFontId.ts` | Where the notch's tip sits |
| `TradeoffPivot/TradeoffLeafLabel.tsx` | No check of the label's travel |

| Option | Effect |
| --- | --- |
| **A. Remove the 25 in a batch B8, after B6 (recommended)** | The second lint rule also bans the registry comparison. Only the 13 here and the 9 of decision 3 still ask, each with its reason at the line. One more gate run of 23 presets |
| B. List the 38 in the report and change none | M9 covers exactly what the issue counted. Presets keep 25 checks with no effect, and the next author is likely to copy them |

A is recommended because the checks were measured to have no effect, and because a ban on only one form leaves the other open. B1 to B7 do not depend on the answer.
