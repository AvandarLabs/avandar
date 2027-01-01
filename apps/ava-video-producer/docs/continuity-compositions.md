# Continuity compositions

The Motion Atlas **Compositions** and **Sample films** sections (`/motion.html?section=compositions` and `?section=films`; the legacy `/compositions.html` link redirects there) contain ten long explainers, thirteen reusable continuity studies, and the [shot vocabulary](../storyboards/shot-vocabulary.json) sample film with twelve storyboard-scene studies drawn from it. Terms such as composition, transition, compositing and reenactment follow [the video producer nomenclature](../../../docs/nomenclature/video-producer-nomenclature.md). Each section shows a category sidebar with counts and a card per entry; a card's thumbnail is a tracked poster (`showcase/assets/atlas/<themeId>/<id>.jpg`, rendered by `pnpm atlas:posters --theme <themeId>`; a theme without one falls back to the `classic` poster with a badge), and opening it plays the live React composition in the Atlas preview modal. The MP4 button renders the selected film with the acknowledged palette, camera, blur, annotation and caption choices through the existing serial export and frame-gate pipeline. The gallery does not use prerecorded preview files. On macOS, the existing showcase supplies local scratch narration for timing review; it is not a finished voice performance.

## Editorial choices

Professional continuity gives the viewer a reason to follow an object, a direction, or a relationship. A cut is often sufficient. Use a dissolve for a gentle change of representation, a wipe for an occluded boundary, and a persistent object when its identity explains the relationship. Use a morph only when the source and destination correspond. A decorative transition cannot supply that correspondence.

| Relationship | Useful treatment | What to preserve | Avoid |
| --- | --- | --- | --- |
| Motion to motion | Cut, short dissolve, spatial continuation, aperture, shared-object handoff | Object identity, direction, reading order, color meaning | Dissolving several layers of text together; unrelated shapes morphing without a reason |
| Motion to reenactment | Conceptual frame opens onto a measured product region | The question or model being demonstrated; readable native text | Scaling the entire UI, invented controls, beginning an action during the reveal |
| Reenactment to motion | Hold the result, then reveal its data or relationship model | The result's meaning and source context | Implying that the diagram is actual backend telemetry |
| Motion over reenactment | Full native product with anchored floating artwork, a source spotlight, and timed notation | The action, its observed consequence, and one focal point | A connector that asserts an unverified data flow; tiny complete diagrams squeezed into a rail |

The authored transitions generally take 18–30 frames at 30 fps. That is a vocabulary default, not a universal rule. Native product beats stay mounted; diagrams hold their resolved pose before their stock loop reset. Diagram details depart from a measured UI source, settle in free space, and return attention to their origin. Fast diagram camera moves use temporal shutter samples; readable holds remain sharp. Captions retain a separate 160-pixel band.

A graphic match cut depends on matching the actual source and destination images. The included **Aligned-layout dissolve** keeps the editorial layout stable, but does not claim object-level graphic matching. **Frame-to-interface morph** interpolates a persistent rectangular frame and reveals the UI. It is not arbitrary SVG path morphing.

## Film collection

| Film | Composition and product sequence |
| --- | --- |
| `qetl-motion` | QETL: motion to motion |
| `qetl-to-product` | QETL: motion to reenactment, Explorer query |
| `product-to-qetl` | QETL: reenactment to motion, Import |
| `qetl-composite` | QETL: composite, Dashboard result |
| `ontology-motion` | Customizability: motion to motion |
| `ontology-to-product` | Customizability: motion to reenactment, Concept metadata |
| `product-to-ontology` | Customizability: reenactment to motion, Case record |
| `ontology-composite` | Customizability: composite, Field mapping |
| `plugin-ecosystem` | Future plugins: motion to motion |
| `right-sized-data` | Small and medium workloads: motion to motion |
| `shot-vocabulary` | Storyboard scenes: the launch-film shot vocabulary (`kind: scene`, see below) |

The ten films run approximately 51–66 seconds each. They use different stock presets and six distinct product sequences. QETL's composite traces a static dashboard result to its illustrative dependency and reuse path; it does not depict configuring or saving the dashboard. Ontology's composite shows a rule selection and manual-field configuration. The causal-signal study isolates the rule action and its explanatory consequence.

The scripts draw on the QETL, general modeling, future marketplace, and workload arguments in the Avandar business plan. Tracked examples contain sanitized fictional inputs rather than private business-plan text. A conventional batch pipeline is an example, not a claim about every ETL system. The plugin ecosystem is explicitly future vision. Local execution includes a separate remote planning step in the illustrated example. Workload proportions and resource allocation are illustrative, with no measured speed or cost claim.

Actual product leaves come from this worktree's source and CSS. Fixture controllers determine queries, form state, navigation and results. They do not prove live persistence or backend behavior. Manual-entry controls are source-backed but feature-flagged in the live product. The visible fictional-data and architectural-illustration labels remain part of the picture.

## Reusable vocabulary

| Family | Studies |
| --- | --- |
| Transitions | Shared-object handoff; frame-to-interface morph; aperture into detail; spatial continuation; occlusion wipe; aligned-layout dissolve |
| Compositing | Action, signal, consequence; focus without a connector (individual or grouped controls); restrained teaching underline |
| Composition recipes | Model to workspace; record to relationships; controls and their meaning |
| Transitions (scenes) | Stepped column wipe; field-colour cut; fly-through into colour; whip exit |
| Composition recipes (scenes) | Tilted product window; racing pair; brand lockup and call to action; bar comparison |
| Entrances and reveals | Product window entrances; typography reveals; heading wipe; graph packets |

Each study exposes guidance, real schema paths, and its source-film link. Inputs are authored as validated storyboards, not changed through a live form editor. The gallery search and family buttons select films or studies; the existing Motion Atlas input editor continues to own individual stock-preset inputs.

Focus without a connector covers both individual controls and field groups. Existing `field-grouping` preview links and the `study-field-grouping.json` storyboard path resolve to the canonical `focus-handoff` study.

### Storyboard-scene studies

The catalog also hosts studies of plain storyboard scenes and shot transitions
(`tilted-window`, `brand-lockup`, `bar-comparison`, typography, graph and metric
headings, `stepped-column-wipe`, field-colour cuts). An entry with `kind: scene`
is a scene study; an entry without `kind` is a continuity study, and its
validation is unchanged.

| | Continuity study | Scene study (`kind: scene`) |
| --- | --- | --- |
| Plan | `storyboards/explainers/`, one `continuity` shot at 1600 by 840 | `storyboards/vocabulary/` (the parser enforces it), plain scenes at 1920 by 1080, plan `id` equal to the catalog `id` |
| Control paths | Continuity beat fields such as `beats[].transition.kind` | Shot fields rooted at `props`, `transition`, `transitionInFrames` or `theme`, such as `props.windows[].swap` or `transition.outgoingDrift` |
| Path check | `gallerySelectionReducer.test.ts`: every path is a beat schema field present in the study's first shot | `sceneStudies.test.ts`: every path is set on at least one shot of the plan, `frames` equals the plan duration, and the studies together cover every piece of shot vocabulary |
| `sourceFilm` | A continuity film | The `shot-vocabulary` sample film, itself registered with `kind: scene` |
| Atlas controls | Palette, camera preset, motion blur, annotations, roughness and captions | The player offers playback controls. The selected theme applies beneath plan and shot colors. Downloads include the theme and caption choice after the player confirms the theme, text fit and fonts. Scenes ignore continuity appearance messages and have no Design tokens tab. These plans have no narration, so the viewer omits transcript and caption-file links |

Racing Pair’s light shot and shots 4 through 6 of Shot Vocabulary play and export with hard-to-read accents under Night (1.96:1), Charcoal (1.26:1), and Copper (1.48:1). Classic measures 2.91:1. The shots retain their authored color overrides.

Scene studies sit in the `transitions` and `compositions` categories next to the
continuity studies, plus an `entrances-and-reveals` category ("Entrances and
reveals"). The sidebar filters by category and shows each category's count;
each card labels its entry "Continuity" or "Storyboard scenes" with its
duration. Add a poster for a new entry with `pnpm atlas:posters <id>`;
`atlasPosters.test.ts` fails until every catalog entry has one. Keep one category's
entries adjacent in `studyCatalog.yaml`; a test checks it.

To add one, write a short focused plan in `storyboards/vocabulary/`, run
`pnpm video validate` and `pnpm video preview` on it and read the contact sheet,
then add its catalog entry with real `goodFor`, `creativeDirection`, `avoid`,
three or more distinct `tags`, and `controls` that name the shot fields a reuser
would change. Keep **Fictional demonstration data** visible under product stills
(tilted-window `footnote`) and figures (bar-comparison `footnote`). Scene-plan
copy is not extracted into the continuity catalog; only the catalog metadata is.

## Authoring contract

### Retrieval metadata

`src/continuity/vocabulary/studyCatalog.yaml` is the source of reusable composition
metadata. Each entry includes `title`, `description`, `goodFor`, `tags`,
`creativeDirection`, and `avoid`, plus `kind: scene` for a storyboard-scene
study. Tags provide keyword phrases. Creative direction
describes the visual treatment, attention sequence, and intended feel of the
authored study. The Atlas searches these semantic fields and displays the guidance
and tags in the reuse guide.

Edit this YAML directly. The Atlas, CLI, and renderer load
the same source and validate its structure. Sample-film metadata lives alongside
it in `src/continuity/films/filmCatalog.yaml`. There is no catalog export step or
generated JSON copy to synchronize. Normal showcase rebuilds consume YAML edits.
Future embedding jobs can read the same authored files; the shared composition
search helper produces normalized semantic text without source paths or playback
settings. Embeddings are not generated by the Atlas.

### Storyboards

`src/continuity/continuitySchema/continuitySchema.ts` defines the `continuity` scene. Start from a plan in `storyboards/explainers/`. A scene has 2–12 beats. Each beat has its duration, incoming transition, title, subtitle, and one content kind: `stock`, `product`, `composite`, or `thesis`.

| Input | Meaning |
| --- | --- |
| `beats[].duration` | Total local beat length, including overlaps |
| `beats[].transition.kind` | `cut`, `dissolve`, `wipe`, `aperture`, `spatial`, `handoff`, or `morph` |
| `beats[].transition.frames` | Incoming overlap; cut is zero, animated transitions are 1–300 frames |
| `beats[].transition.origin` | Aperture origin, in native 1600 × 840 stage coordinates. An aperture needs either this or `focus` |
| `beats[].transition.focus`  | The subject an aperture pauses on, in the outgoing stock diagram's own 960 × 600 units: `on` (its middle), `radius` (up to 300) and `from`/`until`, the parts of the overlap between which it holds. An optional `ring` (`radius`, `before`) draws an accent ring around the subject ahead of the overlap. Omit it to open without a pause |
| `beats[].transition.opensOn` | Stage bounds a `morph` opens on, measured around the matching content in the incoming scene. Omit it for the outgoing object's bounds |
| `beats[].transition.band`   | `width` (40–800 stage pixels) of an opaque band that crosses with a `wipe` and hides its seam. Omit it for a bare edge |
| `beats[].transition.scope` | `body` moves only the diagrams under a still title. The previous beat clears its title first, or the incoming one holds it. Omit it to move the whole frame |
| `beats[].transition.title` | `held` keeps one title still over a `body` transition. Both beats need the same title and subtitle. Omit it to swap titles |
| `beats[].transition.titleFrom` | Part of the overlap after which this beat's title starts to appear. Omit it for a title that appears with its beat         |
| `beats[].titleClearBefore` | Frames between the title's last visible frame and the outgoing overlap. A `body` transition needs it on the previous beat unless the title is held |
| `beats[].transition.ink` | `outBy` and `inFrom`, parts of the overlap. The old words are gone by the first and the new ones appear from the second, so two sets are never read at once. Shapes keep to the transition. Omit it to change words with their layer |
| `beats[].transition.blurWindow` | Part of a `spatial` move's time that is blurred, above 0 and up to 1, around its fastest stretch. Omit it to blur the whole move |
| `beats[].token` | Shared label, authored/measured rectangle and label/outline appearance; handoff and morph require matching identity |
| `beats[].token.followsCamera` | `true` reads `anchor` in the stock diagram's own units, so the object follows the camera and the theme's layout     |
| `beats[].token.appearBefore`, `labelFadeOutBy`, `outlineClearBy` | Frames before the outgoing overlap at which the object starts to appear, and the beat frames from which its label and its outline are no longer drawn. Omit them for the shared fades |
| `content.request` | Complete typed StockGraphic request; labels and data remain illustrative |
| `content.settleFrame` | Stock resolved pose, restricted to frames 120–165 before the loop reset |
| `content.clock`       | `holdFrame` and `releaseAt` for a stock beat. It shows that frame still until the beat frame `releaseAt`, or until a longer overlap has finished, then plays on to `settleFrame`. Omit it to start with the beat |
| `content.presentation` | `routeSummary: "deferred"` shows a `node-traversal` route summary whole, once the walk has reached the last node. Other presets reject it |
| `content.segment` | Feature, mode, start/end product frames and a lead-in; the beat must reach its declared end state |
| `content.segment.nativeInput` | Explorer only. `true` drops a dataset into the SQL editor in one step, as the product does, instead of typing it out |
| `content.source` | Measured product region in native stage coordinates |
| `content.signalAt` | Earliest causal connector timing after the relevant source state becomes visible |
| `content.effect` | `signal` permits a causal connector; `bracket` and `focus` suppress it. Notation is independently authored below |
| `content.diagrams[].at` | Ordered diagram cue within a composite beat |
| `content.diagrams[].detail` | Optional detail rectangle in the 960 × 600 stock stage, enlarged only within the floating artwork |
| `content.diagrams[].overlay` | Required `at`, `until`, and settled native-stage `target` rectangle. Leave room for the label and product controls |
| `content.diagrams[].pose` | `still` keeps the picture on its own card in `overlay.target`, label included. It only fades, over `entryFrames` and `exitFrames`. Omit it for a picture that travels out of its source |
| `content.diagrams[].clock` | `holdFrame` and `releaseAt`, counted from the diagram's `at`. Hold 150 with release 0 shows the finished picture throughout |
| `content.diagrams[].source` | The measured rectangle this diagram marks, or `null` for none. Omit it for `content.source` |
| `content.diagrams[].focusAt` | Beat frame from which the source is marked, before the picture arrives |
| `content.diagrams[].connector` | `to` (the port's rectangle across the card's left or right edge), `at` and `by`. A line grows from the source to the port of a `still` picture. Omit it for a line that fades in |
| `content.diagrams[].payloadAt` | Beat frame on which a `still` picture shows on its empty card |
| `content.diagrams[].result` | `words`, `tile` and `at`. A tile beside the card, empty until `at`; the amount and unit are calculated from the picture's inputs |
| `content.diagrams[].labelSide` | `left` puts the label beside the picture, for a low card. Omit it for a label above |
| `content.annotations[]` | `kind`, `at`, `until`, measured `target`, deterministic `seed`. Box, circle, bracket, underline or highlight |
| `content.annotations[].exitFrames` | Frames the line takes to retract. Omit it for the theme's draw-in length |
| `content.lines`, `content.emphasis` | A `thesis` beat: 2–4 supporting lines and one takeaway, up to 120 characters each. The takeaway is underlined from beat frame 95 |
| `content.settled` | `true` shows a thesis beat's title and words whole from its first frame, or from `ink.inFrom`. Omit it for lines that enter one after another |
| `content.leads` | `emphasis` gives the takeaway the large type of the lines, and the lines its smaller type. Omit it for lines that are larger than the takeaway |
| `content.underline` | `drawFrames`, the length of the underline's drawing at normal tempo. Leave 12 frames after it at the slowest tempo (0.8). Omit it for the theme's length |
| `content.camera[]` | Ordered `at`, `x`, `y`, `zoom`, `ease` keys in diagram coordinates. Duplicate poses create reading holds |
| `content.flight` | Optional diagram-only rectangle, start, duration and departure vector |
| `accent`, `background` | Rejected in a plan. The editorial palette comes from the video theme's overrides for the composition. Native product theme is preserved |
| `cameraMotion`, `motionBlur`, `annotations` | Preview and export appearance flags. They do not retime the authored argument |
| `evidenceRail`                              | Stage bounds reserved for the evidence and title badges. Omit it for the shared row along the bottom of the stage |
| `annotationRoughness` | Rejected in a plan. The sketch settings come from the video theme's overrides for the composition    |
| `boxRoughness` | Rejected in a plan. The sketch settings come from the video theme's overrides for the composition |

A thesis beat with `settled`, `leads` or `underline` is set in measured rows. One line runs under every row of the takeaway in reading order, as thick as the letters and clear of the ones that hang low. With `settled` or `underline`, text too long for its part of the stage is drawn smaller. A thesis beat without these options keeps the theme's own sizes, and its line goes there and back.

The outer StoryFilm shot order remains additive. `getContinuityTimeline()` subtracts the incoming overlaps inside a continuity scene. The shot duration must equal the final nested end frame. Adjacent overlaps must leave a readable interval.

Narration uses `shotId`, optional `beatId`, and start/end frames. With `beatId`, cue frames are relative to that beat. `absoluteCues()` resolves the same overlap schedule used by the picture. Changing an earlier overlap therefore shifts downstream captions, speech and SRT/VTT together. Cue lengths still need review when shortening a beat. Manual SRT alignment explicitly replaces beat-relative timing with recording-aligned shot timing.

Product features include Import, Explorer, Dashboards, Cases, Map, Ontology, and Attribute Mapping. Existing native `avandar` scenes keep their original feature set; the two new adapters are exposed through continuity. Product scenes require a 1600 × 840 stage, typically a 1600 × 1000 film with single-line captions. The CLI detects product and map requirements inside continuity scenes and includes the product build in preview fingerprints.

Use `pnpm video validate <plan>` and `pnpm video preview <plan>` from the producer app. Preview frames include nested boundaries and resolved poses. Inspect the frames and playback after editing. `pnpm showcase` watches source changes. A successful rebuild refreshes the gallery and live player while preserving the selected film and the player's saved state.

## Copy

Film, study and gallery copy is plain English authored in the catalog YAML and the plan JSON. Components render it as written. There are no message catalogs, locale folders or translation providers for it.

## Remotion implementation

- [TransitionSeries](https://www.remotion.dev/docs/transitions/transitionseries) owns overlap timing. Custom presentations keep opaque grounds and apply clips, translation, or an incoming opacity ramp. See [transition presentations](https://www.remotion.dev/docs/transitions/).
- [Animation utilities](https://www.remotion.dev/docs/animation-utils/) supply `makeTransform`, `translateX`, and `interpolateStyles` for ordered transforms and shared-frame geometry. Existing producer easing remains authoritative.
- [Rough notation](https://www.remotion.dev/docs/rough-notation/api) supplies deterministic `Underline`, `Box`, `Bracket`, `Circle`, and `Highlight`. A fixed seed and frame-derived progress prevent jitter. Draw once and hold; reserve the hand-drawn treatment for teaching emphasis.
- [Camera motion blur](https://www.remotion.dev/docs/motion-blur/camera-motion-blur) samples diagram subframes only while the camera or an isolated object travels. Ten samples and a 180-degree shutter avoid a long echo trail. Native product components are never duplicated for blur.
- [Effects](https://www.remotion.dev/docs/effects/) can decorate scene boundaries, but are not automatically transitions or explanations. These films favor explicit continuity over flashes or light leaks. Existing narration and sound-effect tracks remain available for audio continuity without changing picture timing.

Dependencies are pinned to the producer's existing Remotion version, 4.0.516. Documentation may show newer APIs, so implementation uses the installed exports.

## Appearance and camera direction

The Compositions section reuses Motion Atlas swatches and color pickers. Camera motion, motion blur, annotations and captions can be toggled independently without seeking the playhead. Speed and loop are synchronized to the active player. Downloads use its acknowledged appearance snapshot. Palette changes affect editorial graphics; actual product components keep their native theme.

Camera paths establish a wide diagram, push into one relevant detail, travel quickly to the next, and reopen the context. Align the travel with the caption or spoken change of subject. Stock objects can depart independently through an authored mask. Use these moves to direct attention, and leave the explanation still long enough to read. The product stage stays at 1600 by 840; a dedicated stacking context keeps native application layers underneath explanatory overlays.


## Sketch settings

The video theme sets how rough sketched lines are. A theme can override them for one
composition under `overrides.<composition id>`. Plans and export options do not accept
roughness levels. The Annotations switch controls visibility independently of the sketch.

Annotation roughness applies to UI marks and teaching underlines. Box roughness
applies to shared identity tokens, floating labels, common stock panels/pills,
and the boxed cards/tables in the explainer vocabulary. Product components keep
their native appearance. StockRect uses Rough.js 4.6.6, the same version used by
Remotion's rough-notation package, with a fixed seed. It draws sketch edges as
SVG paths and leaves text unchanged. Zero returns the original SVG rectangle.
The ground, clip masks, and fill-only diagram glyphs retain their geometry.
Roughness does not vary with the animation frame, so held outlines do not boil.

The dashboard adapter isolates its native Puck canvas from frame prop updates.
Its configuration's render functions are React component identities. They stay
mounted while the chart's fixture context advances the bar-reveal clipping.
This preserves native responsive chart geometry during long composite holds.

## Reusable motion controls

All camera and transition implementations now live in the public
[reusable motion library](reusable-motion.md). Stock content accepts
`cameraOptions`; departures accept `flight.motion`; composite overlays accept
`overlay.motion` plus entry/return/fade frame durations; boundaries accept
`transition.motion`. Each supports semantic presets or numeric speed and named
or custom cubic Bezier easing. Existing plans keep their authored timing.
Slowed camera travel preserves holds; transition speed changes overlap and
must be included when recalculating shot duration. Validation checks the
resolved times.
