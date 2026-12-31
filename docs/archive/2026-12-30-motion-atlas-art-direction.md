# Motion Atlas art direction

**Phase 2 design specification · 30 December 2026 · Visual direction approved through H1**

Five themes give a producer five ways to frame an explanation. Choose a theme for the whole piece. Within that theme, give the strongest visual cue to the thing the audience needs to understand. **Daylight stays locked. Paper and Night have revised theme settings. Seven local treatments apply only to their illustrated theme and preset pairs.**

## What the audience should see

| Board and theme | When to choose it | What must survive at thumbnail size |
| --- | --- | --- |
| T01 · Avandar Daylight | A brand introduction or a clean comparison | Cobalt on white leads. The slate ground keeps related fields together. Figtree carries the hierarchy. |
| T02 · Avandar Night | A process on a dark brand background | The current step stands apart from both completed work and steps still to come. |
| T03 · Paper | A diagram with several inputs and one conclusion | Three paper groups are easy to count. One heavier outgoing path leads to the result. |
| T04 · Charcoal | A technical comparison between fields | Row bands help the eye return to the correct label. Each line has two readable endpoints. |
| T05 · Copper | A headline value in a technical story | Copper belongs to the digits. Supporting labels remain legible without enclosing the number. |

## Approved palette and type

These are **resolved roles** from the revised prototype documents in `apps/ava-video-producer/themes/`. Each filename is `<id>.theme.json`. Keep the complete documents as the source of truth for scales, text roles, surfaces and existing exceptions. The table identifies each look without trying to rebuild it from four colours.

| Theme | Ground | Surface | Text | Accent | Primary face |
| --- | --- | --- | --- | --- | --- |
| Daylight | `#eff4fb` | `#ffffff` | `#102a43` | `#0b4aea` | Figtree Studio |
| Night | `#0c2136` | `#243b53` | `#f8fafc` | `#75baff` | Figtree Studio |
| Paper | `#f5f5f1` | `#fdfdfb` | `#102a43` | `#115b48` | Figtree Studio |
| Charcoal | `#25272c` | `#2d3138` | `#e3e7ef` | `#afdb9a` | Inter |
| Copper | `#161725` | `#161725` | `#f0f0f7` | `#ffb985` | Figtree Studio |

Keep the measured `figtreeStudio` face, the existing mono family for code and the compact role in Charcoal. The theme owns its type and palette together. Retire the standalone demonstration looks from the ordinary menu. Keep the existing token editor and font registry.

### A rule for the production skill

Start with a still that proves the claim. Cover the title. Can someone identify the subject, follow a relationship and read the result? A border groups objects. A connecting line carries data. Give them different weights. Keep a band or a panel when removing it makes the answer harder to see. Pair colour with a mark, label or position. A decorative bar carries no evidence of a trend.


<div style="page-break-before: always"></div>

## What changed after D1

The revised prototype files establish the starting point for implementation. The three new names identify a surface or a colour visible in the artwork. Keep the internal IDs, filenames, saved links and draft keys stable.

| Display name | Stable ID | Change from the previous boards |
| --- | --- | --- |
| Avandar Daylight | `avandar-daylight` | None. Use it as the reference for type and corners. |
| Avandar Night | `avandar-night` | Deepen the navy background. Keep blue as the main accent. Use the H1 blend in the three E1 examples. |
| Paper | `folio` | Rename Folio, soften corners and lighten the background. |
| Charcoal | `soundings` | Rename Soundings. Keep the artwork. |
| Copper | `meridian` | Rename Meridian. Keep the artwork. |

### Paper · A whiter sheet and a slight curve

Set `other.video.atomic.multiplier.corners` to `0.30`. This matches Daylight's multiplier. Source Merge uses a base radius of 12 for Paper and 18 for Daylight. At frame 124 on a 960 × 600 canvas the input panels therefore have radii of **3.6 px** and **5.4 px** respectively. Keep that difference. A uniform pixel radius would make Paper visibly rounder.

Pablo requested a whiter sheet because the original background looked green. Use `#f5f5f1` for `ground`, `starterGround`, `starterBackground` and `productBackdrop`, `#fdfdfb` for `surface` and `starterCard`, and `#e6e8e5` for `elevated` and `starterMuted`. Keep the green accent and fine rules. The revised Paper comparison shows the new canvas and panel fills together.

### Avandar Night · Contrast on navy

Change `ground`, `starterBackground`, `starterGround` and `productBackdrop` under `other.video.atomic.swatch` from `#102a43` to `#0c2136`. These roles cover the stock canvas, scene backgrounds and the space behind a product view. Retain the other swatches, including the scrim, text and ink colours. Keep the actual interface intact.

| Role compared with the ground | Previous | Revised |
| --- | ---: | ---: |
| Main text | 13.99:1 | 15.60:1 |
| Muted labels | 8.84:1 | 9.86:1 |
| Accent | 7.13:1 | 7.95:1 |
| Surface | 1.27:1 | 1.42:1 |

These ratios compare solid role colours against the canvas. The surface row measures separation between two fills. It says nothing about whether text on a panel passes contrast checks. Check local fills and washes in the rendered frames as well.

### Scope of approval

D1 and the Paper follow-up set backgrounds, corner scale and names. E1 adds three local citron treatments in Night. H1 fixes their colour. C1 adds four separate local treatments. Paper’s corner scale applies throughout Paper. Its heavier outgoing line applies only in Source Merge.


<div style="page-break-before: always"></div>

## H1 · Softer citron in Avandar Night

**Use `#f0ec7c` only in the three Night presets below.** Mix 80% citron (`#f1f679`) with 20% gold in sRGB, rounding each channel once. Store the final hex value in the theme. Keep the unscoped accent sky blue (`#75baff`) and the unscoped highlight gold (`#eac589`). In particular, the approved Data Pipeline still uses blue.

| Preset | What gets the viewer's attention | What stays quiet |
| --- | --- | --- |
| `metric-counter` | The value and its attached unit sit directly on navy. | The bars and qualifier retain the existing blue accent. The background of the panel merges into the canvas. |
| `word-reveal` | The emphasized word and its arrow share citron. | Other words keep the light text colour. The eyebrow is muted. |
| `decision-fork` | The path, moving marker and outlines lead to the selected outcome. | The alternatives remain subdued. The question keeps its existing text colour. |

### How the scope works

In `themes/avandar-night.theme.json` each of the three overrides sets `other.video.atomic.swatch.orange` to `#f0ec7c`. The existing semantic highlight reads this slot. Keep the change inside the item. Setting the swatch once at document level would also recolour other examples and category keys.

Each override sets `other.video.semantic.text.graphic.eyebrow.color` to `$color.textMuted`. Decision Fork uses a question in place of an eyebrow, so that setting has no visible effect there.

| Item | Additional fields under its own override |
| --- | --- |
| Metric Counter | `other.video.semantic.text.graphic.figure.color` is `$color.highlight`. Set `components.Panel.defaultProps.fill` to `$color.ground` and `strokeWidth` to `0`. Keep the regular accent blue. |
| Word Reveal and Decision Fork | `other.video.semantic.color.accent` is `$color.highlight`. Each has its own entry. |

### Review the result

Use frame 132 at 960 × 600 and 352 × 220 for all three. Inspect an earlier frame and the settled state too. Compare the digit colour against the actual panel fill. The figure measured 5.60:1 on the old panel, 7.95:1 with the same blue on navy and 13.21:1 with the H1 blend on navy. Copper remains a separate look with a warm figure.

Across the 170 stock presets only these three Night scopes differ from the lighter Paper baseline. The other 167 Night presets retain their resolved values. Existing composition precedence still applies when a composition contains one of these three presets.


<div style="page-break-before: always"></div>

## C1 · Four other approved overrides

Each JSON block below is the **entire value** of one key in the named theme's `overrides` map. Retain every other key and every document-level setting. Use the token values as written. The renderer already scales strokes and washes. Each change is local even where a shared component such as `Panel` appears.

### T02 · Avandar Night · `data-pipeline`

Pending stages sit on navy. The current stage has a ring. Both current and completed stages have an outline. Only completed stages have the faint tint and check. An outline on its own cannot mean completion.

```json
{
  "components": {
    "Panel": { "defaultProps": {"fill": "$color.ground", "strokeWidth": 0} },
    "DataPipeline": { "defaultProps": {
      "activeTintAlpha": 0.085,
      "activeStrokeWidth": 2,
      "activeStrokeAlpha": 0.45,
      "iconFillAlpha": 0.04,
      "iconStrokeAlpha": 0
    } }
  },
  "other": { "video": { "semantic": { "text": { "graphic": {
    "eyebrow": { "color": "$color.textMuted" }
  } } } } }
}
```

### T03 · Paper · `source-merge`

Keep all three paper groups. The lines that carry data should outweigh each group's fine rule. At the approved large frame the incoming lines paint at 3.3 and the outgoing line at 4.95 after scaling. The destination rule should be easy to find.

```json
{
  "components": {
    "Panel": { "defaultProps": {"fill": "$color.surface", "strokeWidth": 1.3} },
    "Edge": { "defaultProps": {"strokeWidth": 3} },
    "SourceMerge": { "defaultProps": {
      "chipFillAlpha": 0.08,
      "edgeAlpha": 0.9,
      "outEdgeAlpha": 1,
      "outEdgeWidth": 4.5,
      "barHeight": 8,
      "barAlpha": 1
    } }
  }
}
```


<div style="page-break-before: always"></div>

### T04 · Charcoal · `schema-mapping`

Keep both bands, both channel colours and the mono field names. The stronger path crosses the gap cleanly. The check and ring confirm a connection when the existing animation reaches it. A viewer should be able to follow the first row without mistaking another row's check for its target.

```json
{
  "components": {
    "Edge": { "defaultProps": {"strokeWidth": 3} },
    "SchemaMapping": { "defaultProps": {
      "edgeAlpha": 1,
      "dividerWidth": 1.6,
      "checkSize": 11,
      "ringAlpha": 0.8,
      "ringStrokeWidth": 1.5
    } }
  }
}
```

### T05 · Copper · `metric-counter`

The figure uses copper against ink. The panel and pill outlines disappear. Keep the value, unit, source qualifier and supporting text. Preserve the existing bars and their timing. Do not infer a trend from them.

```json
{
  "components": {
    "Panel": { "defaultProps": {"fill": "$color.ground", "strokeWidth": 0} },
    "Pill": { "defaultProps": {"strokeAlpha": 0, "fillAlpha": 0} }
  },
  "other": { "video": { "semantic": { "text": { "graphic": {
    "eyebrow": { "color": "$color.textMuted" },
    "figure": { "color": "$color.accent" }
  } } } } }
}
```

Replace Copper's previous item entry, including its explicit accent stroke. Deep-merging leaves a hidden accent on the zero-width panel. The approved trial inherits the line colour there. The same accent still belongs on the figure.

### T01 · Avandar Daylight · locked control

Keep the entire document byte-for-byte. Its parent stays `figtree-studio`. The other four keep `avandar` as their parent. Compare the controls after resolving the parents so an inherited change cannot slip past a file check.

| Size | Left control | Right control |
| --- | --- | --- |
| 960 × 600 | `metric-counter` at frame 132 | `schema-mapping` at frame 112 |
| 352 × 220 | `data-pipeline` at frame 75 | `source-merge` at frame 124 |


<div style="page-break-before: always"></div>

## How the themes reach the Atlas

**Proposed integration.** Present the five themes in T01 to T05 order as read-only built-ins. Use the existing save-as-new action for edits. Append the producer's custom themes. A fresh Atlas opens in Daylight. This choice concerns the gallery only.

| Situation | Expected behaviour |
| --- | --- |
| First visit or the theme service is unavailable | The five ship with the editor. The menu and preview agree immediately. |
| Valid URL or remembered preference | Prefer an explicit valid URL, then a remembered official or custom choice, then Daylight. A late custom selection can take effect until the viewer actively picks a theme. |
| Old shared link | Honour an explicit old ID. Show only that extra legacy choice while active. It disappears when the viewer switches away. A remembered old ID alone starts in Daylight. Preserve draft storage. |
| Saved film, preview or export | Resolve the authored ID and original defaults. A selected official theme must agree across editor, player and export. Generate matching composition and sample-film posters for all five with the existing still renderer. Retain the labelled fallback for a missing image. |
| Extending or drafting a theme | Keep existing inheritance and save rules. A child inherits theme-level settings. Parent item overrides apply only on the parent. A composition's own override still wins over a nested preset's. |

Keep `classic`, `avandar`, `starter`, `figtree-studio` and `inter-studio` resolvable. The first is the foundation for every theme. The approved files depend on two of the other four. Retiring all five from ordinary choices is possible without deleting any dependency or changing old work. Keep full discovery and snapshot semantics. No gallery redesign, new schema, new font assets or changes to product UI.

## Acceptance

Use default content, the same frame and viewport, loaded fonts and the existing renderer. Compare with the revised stills for Night and Paper. Use the approved right-hand trials for Charcoal and Copper. The smaller comparison uses a different moment on purpose. Check both frames at both widths as a further stress test.

| Board | 960 × 600 | 352 × 220 | Reject if |
| --- | ---: | ---: | --- |
| T02 | 75 | 170 | Pending and reached stages look alike, or a check is hard to see. |
| T03 | 124 | 64 | The source count becomes ambiguous or the result path disappears. |
| T04 | 112 | 65 | A path loses an endpoint, a check arrives early or field labels collide. |
| T05 | 132 | 65 | A label disappears or a frame draws more attention than the value. |

The H1 prototype includes the approved blend. Applying C1 changes four more of the 850 theme and preset pairs. Against the pre-citron baseline, seven pairs differ. All five unscoped results and all motion, camera and blur settings remain identical. Check every text role against its ground with the existing AA checker and test default content fit. Check actual labels on their local fills at delivery size. A passing token check cannot certify a busy frame.

Keep existing content, geometry logic, draw order, timing, easing, camera, transitions and composition sources. Log any sequencing issue for choreography. Keep outside media and identifying research details out of project files.


<div style="page-break-before: always"></div>

## Decision record

**A1 · First comparison.** Pablo chose written revisions over the recommended set of five contrasting looks.

| Candidate | Direction recorded from A1 | Effect |
| --- | --- | --- |
| Avandar Daylight | Keep it. | Lock the file and use it as the control. |
| Classic comparison | Start with the existing dark Avandar look instead. | Avandar Night takes this role. |
| Rosewood | Keep its character. Rose and red did not fit the brand. | Folio uses paper and green. |
| Soundings | Keep the design. The earlier palette felt too familiar. | Move to graphite, sage and blue. |
| Waybill | Drop it. Pablo disliked the look. | Remove it from the set. |
| Ultramarine | Keep the idea and reconsider the colours using dark editor palettes as inspiration. | Meridian uses ink and copper. |

**B1 · Revised set.** With Daylight locked, Pablo tentatively accepted Night, Folio, Soundings and Meridian as recommended. He chose research before specification over immediate approval or another design round.

Pablo excluded the human demo. Product walkthroughs informed future framing only. Diagram trials showed where grouping preserves input counts and row relationships.

**C1 · Static trials.** Pablo accepted all four recommended right-hand treatments for the illustrated presets only. They improve subject clarity without changing shared styles. Keeping round two, selecting a subset and another pass were set aside. No further rationale was stated.

**D1 · Revise before execution.** Pablo deferred the recommended start with testable gallery defaults. He wanted softer Folio corners, deeper Night navy and new names for Folio, Soundings and Meridian because the names felt overused. Keep Meridian’s artwork.

**E1 · Paper and Night.** The recommendation to start protected saved IDs and hierarchy. Pablo approved lighter Paper and asked why Copper stood out more than Night.

Pablo chose the recommended citron for Metric Counter, Word Reveal and Decision Fork. It distinguishes the subject from navy and Copper. He set aside gold and starting unchanged. No further rationale was stated.

**F1 · Implementation.** The recommendation was to start because the seven local changes had been verified. Pablo requested a comparison first. The E1 citron looked too stark. He deferred the start.

**G1 · Night accent.** The 60/40 mix was recommended for brighter lines. Pablo ruled out 50/50 and asked for ten-point steps.

**H1 · Citron share.** Pablo chose the recommended 80% citron and 20% gold (`#f0ec7c`) over 60%, 70%, 90% and 100% citron. It softens large text and keeps the path clear. No further rationale was stated. This replaces E1’s colour for the same three presets.

<div style="page-break-before: always"></div>

## Implementation decisions

**I1 · Start implementation.** Pablo requested the recommended start after a routing review, with a new worktree and GPT-6.2 Sol Medium coordinating. He did not request further design edits. The recommendation followed successful scope checks and a match with the approved comparison boards.

**J1 · Routing and transfer.** We recommended copying the approved inputs and handing off because the plan is ready and the staged work would be missing in a fresh checkout. Pablo chose the transfer and handoff with the corrections below. He set aside a pause for edits and the original roster with a single implementer choice across tasks. No other rationale was stated.

| Responsibility | Model | Reasoning |
| --- | --- | --- |
| Coordinator and separate implementation controller | GPT-6.2 Sol | Medium |
| Each implementer | GPT chosen per task | Chosen per task |
| Independent reviewer 1 | GPT-6.3 Astra | XHigh |
| Independent reviewer 2 | Opus 5.6 | XHigh |
| Independent judge | Opus 5.6 | XHigh |
| Final technical review | GPT-6.3 Astra | High |
| Conventions and review preparation, separate sessions | GPT-6.2 Sol | Medium |
| PR lint fixes, once a PR exists | Muse Wonder Full | Max |
| PR watcher, once a PR exists | Muse Wonder | High |

### Who chooses the implementers

The coordinator retains responsibility for reviews and verification. The separate controller evaluates each task independently through `/help-me-pick-a-model` before assignment. It chooses a GPT model and reasoning level for that particular task. Use GPT for any additional roles and choose the effort to suit the work.

### Approval boundaries

The coordinator receives the existing specification and implementation plan. Keep the approved visual decisions, scoped exceptions, compatibility requirements and original evidence. The post-PR assignments take effect when a PR exists. Publishing and merging require separate authorization.
