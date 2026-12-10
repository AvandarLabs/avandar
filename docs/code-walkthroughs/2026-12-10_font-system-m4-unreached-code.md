# Video producer: the theme editor picks the red card and one-click fixes for a font problem from a reason code on the problem instead of its message text, and duplicate or unreached code is deleted (font system roadmap, milestone M4)

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>73</td><td>Insertions (+)</td><td>1,128</td></tr>
> <tr><td>Added</td><td>4</td><td>Deletions (-)</td><td>1,327</td></tr>
> <tr><td>Deleted</td><td>5</td><td>Net change</td><td>-199</td></tr>
> </table>

</small>

## 1. Purpose

A theme author edits a video theme in the Motion Atlas<sup>G30</sup>, the producer's local gallery of 170 stock motions<sup>G47</sup>, by changing design tokens in a motion's dialog. When the author's unsaved draft<sup>G17</sup> asks a font for something it cannot draw, such as a label at a weight Figtree Studio<sup>G19</sup> has no font file for, the dialog shows a red card<sup>G36</sup> with a headline, the error message itself, a how-to-fix line and up to three one-click fixes<sup>G32</sup>. The theme editor chose that card's headline, and whether fixes that change the weight came before fixes that switch the font, by searching the English message for words: `measured glyph widths` picked the card for a font whose character widths the producer has not recorded, and any message containing `weight` picked the weight card<sup>G61</sup>. Rewording a message to make it clearer would have changed what the author was told and which fixes they were offered. Existing tests pinned only the card for a font without measured glyph widths<sup>G28</sup>, so rewording any message that mentions a weight would have changed the guidance and the fixes with no test failing. Separately, a review of the font system branch<sup>G23</sup> (pull request 338, which this change is cut from) found code that production did not need. The Atlas's background check<sup>G3</sup> of whether every built-in example's<sup>G6</sup> text fits the draft theme had a shortcut that re-checked only the edited motions, and it ran only where `Worker` is undefined, which is never the case in a browser. The stock request<sup>G48</sup>, continuity<sup>G14</sup> and storyboard<sup>G49</sup> shot schemas each had a duplicate that accepted exactly the same input and differed only in how it reported a bad field. Options no caller set and fields nothing read remained too. Each one still had to be read and kept true, and the background check's own documentation described the shortcut as if the Atlas used it.

This change:

- Gives each font problem a reason code<sup>G35</sup>, and has the theme editor choose its red card<sup>G36</sup> and one-click fixes<sup>G32</sup> from codes and token paths<sup>G56</sup>, never message wording (§4).
- Deletes duplicate schemas for stock motion<sup>G47</sup> requests and the storyboard<sup>G49</sup> shots that hold them, so a request checked outside a storyboard reports each bad field separately (§5).
- Deletes a shortcut in the Atlas<sup>G30</sup>'s background fit check<sup>G3</sup> that re-checked only the edited motions and never ran in a browser (§6).
- Deletes options, modules, fields and tests that no production code reached, none of which changes anything a film or motion draws (§7).

## 2. Background technical context

```text
apps/ava-video-producer/src/
├── videoTheme/
│   ├── makeResolvedVideoThemeFromLibrary/ (changed)
│   └── videoFontRegistry/                 (changed)
├── videoThemeEditor/                      (changed)
├── stock/
│   ├── registry/
│   │   └── stockContracts.ts
│   └── textFit/                           (changed)
├── storyboard/                            (changed)
├── continuity/
│   └── continuitySchema/                  (changed)
├── scenes/                                (changed)
└── textMetrics/                           (changed)
apps/ava-video-producer/scripts/
├── stock/
│   └── buildStockContracts/               (changed)
└── showcase/                              (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `makeResolvedVideoThemeFromLibrary` | The theme resolver: turns a theme and its unsaved edits into the values renderers draw with, or throws the issues it finds. Its token resolver<sup>G57</sup> is `makeResolvedTokenTiersFromMergedTheme`. |
| `videoFontRegistry` | Every font a theme may name: bundled with the app (Figtree), a system font (Arial) or curated<sup>G16</sup>, and whether its glyph widths are measured. |
| `videoThemeEditor` | The theme editor in each Atlas<sup>G30</sup> dialog's Design tokens tab: the red card's<sup>G36</sup> copy and fixes (`FontFitStatus/`) and the background fit check<sup>G3</sup> (`catalogFitReport/`). |
| `stockContracts` | The contract<sup>G15</sup> of each of the 170 stock presets, one per stock motion<sup>G47</sup>: the schema a stock request's<sup>G48</sup> `input` must pass, the default input, and the declared fixture<sup>G21</sup> inputs. |
| `textFit` | The stock fit check<sup>G46</sup>: renders a stock request's<sup>G48</sup> frames and reports, as a `TextFitReport`, whether each text box fits. |
| `storyboard` | Storyboards<sup>G49</sup>, the JSON plans of films: `schema/` validates a plan and its shots, and `StoryFilm/` draws it with Remotion. |
| `continuitySchema` | Validates a `continuity` shot: 2 to 12 beats<sup>G4</sup> played in turn, such as stock motions<sup>G47</sup> and product reenactments<sup>G37</sup>. |
| `scenes` | The scene library: `CaptionOverlay` draws a film's captions, and `layout/` fits scene text (`TextLayout`) and sizes the captions at the bottom of the frame (`CaptionLayout`). |
| `textMetrics` | Measures and wraps text from recorded font metrics, for scene layouts and the stock fit check<sup>G46</sup>. |
| `buildStockContracts` | Builds the generated stock bundle, a Node module with `stockRequestSchema` that the `motion` CLI and the showcase server load. |
| `showcase` | The local web server `pnpm showcase` starts, which serves the Motion Atlas<sup>G30</sup>; `ShowcaseFilms/` builds each film a page plays or downloads. |

</small>


## 3. Shape of the solution

The change has four strands, and they are independent: each touches a different part of the producer, and none depends on another. §4 adds one field to theme issues<sup>G54</sup> and one function that reads it. §5 deletes duplicate schemas and leaves one stock request<sup>G48</sup> schema that every caller shares. §6 deletes a branch of the Atlas<sup>G30</sup>'s background fit check<sup>G3</sup>. §7 deletes code with no production caller, one subsection per item. Figures 1 and 2 place the three strands that change a flow of data; §7 changes none.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 500}}}%%
flowchart TD
  subgraph G4["§4 Font guidance in the theme editor"]
    direction TB
    A1["A theme author edits a design token<br/>in a motion dialog"] --> A2["makeResolvedVideoThemeFromLibrary checks<br/>each text role's font and sets a reason code<br/>on each font problem it finds"]
    A2 --> A3["_getCapabilityKind classifies each issue<br/>as unmeasured-font, weight or other:<br/>from its reason code, or from its token path<br/>when it has none"]
    A3 --> A4["formatCapabilityDiagnostic picks<br/>the card's headline and how-to-fix line"]
    A3 --> A5["createProposedCapabilityFixesFromIssues<br/>puts weight fixes before font fixes<br/>for a weight problem"]
  end
```

> *Figure 1. §4 changes how a font problem becomes a card, and shares no changed code with §5 or §6.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **text role<sup>G51</sup>** | A named text style in the theme, such as the labels inside motion graphics. |
> | **reason code<sup>G35</sup>** | A tag on a font problem that says which kind of problem it is. |
> | **unmeasured-font, weight or other** | The three kinds of problem the card has its own copy for: graphic text in a font without measured glyph widths<sup>G28</sup>, a weight problem, or any other problem. |
> | **token path<sup>G56</sup>** | The dotted name of the design token a problem sits at, such as `text.graphic.label.weight`. |
> | **card** | The red card<sup>G36</sup> a motion dialog shows when the draft<sup>G17</sup> has a problem: a headline, a detail line, a how-to-fix line and up to three one-click fixes<sup>G32</sup>. |

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 500}}}%%
flowchart TD
  subgraph G5["§5 Stock request validation"]
    B1["A storyboard stock shot, a continuity beat,<br/>Remotion stock composition props,<br/>a showcase server stock film,<br/>a film a showcase page fetches,<br/>or a motion CLI request"] --> B2["stockRequestSchema checks the request's<br/>own fields, refusing unknown ones,<br/>then checks its input against<br/>the preset's input schema"]
    B2 --> B3["One issue per bad input field,<br/>at input.field"]
  end
  subgraph G6["§6 Atlas background fit check"]
    C1["Any change to the theme draft"] --> C2["useCatalogFitReport waits 250 ms,<br/>then starts a pass over<br/>all 647 built-in examples"]
    C2 --> C3["The catalog summary above<br/>the Atlas's motion cards<br/>counts the examples that fit"]
  end
  B3 ~~~ C1
```

> *Figure 2. §5 changes which schema validates a stock request<sup>G48</sup>, and §6 when the background check<sup>G3</sup> runs a full pass. Neither shares changed code with the other or with §4.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **continuity<sup>G14</sup> beat<sup>G4</sup>** | One segment of a storyboard<sup>G49</sup> shot that plays several motions in turn. |
> | **input.field** | The issue's path: `input`, then the bad field's path inside the input, such as `input.prompt`. |
> | **Atlas<sup>G30</sup>** | The Motion Atlas<sup>G30</sup>, the producer's local gallery of its stock motions<sup>G47</sup>. |
> | **built-in examples<sup>G6</sup>** | Sample content for the 170 stock motions<sup>G47</sup>, each checked for whether its text fits its boxes under the draft<sup>G17</sup> theme. |

## 4. The theme editor chooses the red card and one-click fixes for each problem in a draft from the problem's reason code and token path, never from its message text

This strand is the change's one addition: an optional `reason` field, which the theme resolver sets on each capability issue<sup>G10</sup>, and one function in the theme editor that reads it.

### 4.1 A capability issue says a text style in the theme asks its font for something the font cannot draw, and a motion dialog shows it as a red card with one-click fixes

This subsection shows what the strand's code produces before showing the code. Every draft<sup>G17</sup> is resolved<sup>G41</sup> by `makeResolvedVideoThemeFromLibrary`, which checks each text role<sup>G51</sup> a renderer draws against its font. A text role is a named text style such as `text.graphic.label`, the labels inside motion graphics. A role fails this check in one of two ways, which the code and this document call capability issues<sup>G10</sup>: a role drawn inside a motion graphic uses a font whose glyph widths the producer has not measured, so it cannot place that text, or a role asks a curated font<sup>G16</sup> (Figtree Studio<sup>G19</sup>, Inter or JetBrains Mono) for a weight, style or figure feature<sup>G50</sup> that none of its generated font files has. The second kind also covers a size, line height or letter spacing that the resolver's font style check, `getTextStyleFromTypeStyle`, rejects as invalid, in any font, curated or not. The resolver reports each one as a `VideoThemeIssue`, a token path<sup>G56</sup> and a message. Resolving a draft stops at the first step that fails, so the editor receives the issues of one step only: schema errors, or an error Mantine raises while the resolver builds the theme's Mantine theme (reported at `primaryColor`), or the token resolver's<sup>G57</sup> value and reference<sup>G38</sup> errors, or the capability issues together with any camera curve<sup>G7</sup> errors (a camera easing curve whose control points leave the range 0 to 1).

![A motion dialog under the Figtree Studio theme with a draft whose label role asks for weight 900. The preview shows a red card with a headline, the resolver's message, a how-to-fix line and three suggested weight fixes, and the Design tokens tab repeats the same card under its edit scope switch.](2026-12-10_font-system-m4-unreached-code-assets/capability-weight-card.png)

> *Figure 3. The same guidance appears twice in a motion dialog: over the preview (A to D) and at the top of the Design tokens tab (E). Only the detail line (B) shows the resolver's message; the headline, the how-to-fix line and the fixes depend on the kind of issue.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | Headline, one of three fixed sentences. |
> | **B** | Detail line: the resolver's message, shown as written. |
> | **C** | How-to-fix line, fixed copy that goes with the headline. |
> | **D** | One-click fixes<sup>G32</sup>, shown as **Suggested fixes**, each with an **Apply fix** button. |
> | **E** | The same card in the Design tokens tab, in the alert for the current draft<sup>G17</sup>. |
> | **F** | Edit scope: **Whole theme** changes the theme, **This motion only** saves an item override<sup>G26</sup> for this one motion. |

The draft<sup>G17</sup> in Figure 3 sets `atomic.fontWeight.unsupported` to 900 and points the Figtree Studio<sup>G19</sup> theme's `text.graphic.label` weight at it. Figtree Studio ships files at 400, 500, 600 and 700 only, so the resolver reports a capability issue<sup>G10</sup> at `text.graphic.label`.

### 4.2 The theme resolver sets a reason code on each of the two kinds of capability issue

The resolver creates both kinds of capability issue<sup>G10</sup> in one function, and this change adds one line where each is built.

**File: `apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.ts`**

```typescript {12,22}
function _getRoleIssues(...): VideoThemeIssue[] {
  const font = VIDEO_FONT_REGISTRY[style.fontId];
  if (
    definition.surface === "graphic" &&
    font.source !== "curated" &&
    !font.measured
  ) {
    return [
      {
        path,
        message: `Graphic text needs a font with measured glyph widths, such as Arial or Courier New. ${font.label} has none.`,
        reason: "unmeasured-graphic-font",
      },
    ];
  }
  const result = getTextStyleFromTypeStyle({ ... });
  ...
  return result.issues.map((issue) => {
    return {
      path,
      message: `${font.label}: ${issue.reason} (${issue.field ?? "font"}). Select a normal instance at weight ${weights.join(", ")} and normal or admitted tabular figures.`,
      reason: "unsupported-curated-style",
    };
  });
}
```

These two `return` statements are the only places that create capability issues<sup>G10</sup>, and each sets one code. `result` is what `getTextStyleFromTypeStyle` returns for the role<sup>G51</sup>. Inside the message, `issue.reason` is that check's own name for the failure, such as `unsupported-instance`, which the message has always shown; the new reason code<sup>G35</sup> is the `reason` field below it. Every failure of that check gets `unsupported-curated-style`, whether it reported an unsupported weight or style, an unsupported figure feature<sup>G50</sup>, or an invalid size, line height or letter spacing. The size, line height and letter spacing checks run for every font before the check asks whether the font is curated<sup>G16</sup>, so a role in Arial at size 0 also gets this code, with the message `Arial: invalid-input (fontSize). Select a normal instance at weight  and normal or admitted tabular figures.` Each of those messages ends with "Select a normal instance at weight ...", so under the old wording match<sup>G63</sup> each of them already got the weight card<sup>G61</sup>; one code per site keeps that mapping (§9). The messages are unchanged.

`reason` is optional on `VideoThemeIssue`, and every other issue has none: schema errors, the token resolver's<sup>G57</sup> value and reference<sup>G38</sup> errors, and camera curve<sup>G7</sup> errors. It exists only on issue objects passed from the resolver to the editor. No theme file stores it, and when a live film player embedded in an Atlas<sup>G30</sup> page refuses a theme, the shortened copy of the issues it posts back to the page keeps only `path` and `message` (`filmThemeMessageHelpers.ts`); nothing that receives that copy picks a card.

### 4.3 One function classifies each issue as an unmeasured-font, weight or other problem, and that answer picks the card's copy and whether weight fixes are offered before font fixes

On the editor's side, one new function reads the code, and the card's copy and the order of its fixes both come from its answer.

**File: `apps/ava-video-producer/src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts`**

```typescript {10-11}
function _getCapabilityKind(issue: Readonly<VideoThemeIssue>): CapabilityKind {
  return match(issue.reason)
    .returnType<CapabilityKind>()
    .with("unmeasured-graphic-font", () => {
      return "unmeasured-font";
    })
    .with("unsupported-curated-style", () => {
      return "weight";
    })
    .with(undefined, () => {
      return issue.path.endsWith(".weight") ? "weight" : "other";
    })
    .exhaustive();
}
```

The two reason codes<sup>G35</sup> map straight to two kinds. The highlighted rule covers issues that carry no code: an issue whose token path<sup>G56</sup> ends in `.weight` is a weight problem. The token resolver<sup>G57</sup> reports a value of the wrong kind in a weight field, such as a font name, a reference<sup>G38</sup> to a missing token, and a reference loop<sup>G39</sup>, each at the field where it finds it, and for a broken weight that field is the role<sup>G51</sup>'s `weight` (§4.4). `.exhaustive()` makes a third reason code a compile error until this function classifies it.

`formatCapabilityDiagnostic` maps the kind to one of three fixed copy blocks with `matchLiteral`. The weight and other blocks show `issue.message` as their detail line (B in Figure 3), so the message still reaches the author; it no longer chooses anything.

**File: `apps/ava-video-producer/src/videoThemeEditor/FontFitStatus/capabilityIssues/capabilityIssueGuidance.ts`**

```typescript {3-5}
export function createProposedCapabilityFixesFromIssues(...): ProposedFitFix[] {
  ...
  const isWeightError = issues.some((issue) => {
    return _getCapabilityKind(issue) === "weight";
  });
  const candidates = isWeightError
    ? [
        ..._buildWeightCapabilityCandidates(candidateInput),
        ..._buildFontCapabilityCandidates(candidateInput),
      ]
    : _buildFontCapabilityCandidates(candidateInput);
  return _verifyCapabilityCandidates({ ... });
}
```

When any issue in the draft<sup>G17</sup> is of the weight kind, weight candidates<sup>G8</sup> (rewrite the affected roles' `weight` to 400, 600 or 700) go before font candidates (switch the affected roles to a measured font<sup>G28</sup>). Each candidate is a whole draft, and `_verifyCapabilityCandidates` keeps one only when the theme resolves<sup>G41</sup> without issues under it, then keeps the first three. So the kind decides the order of the offered fixes, and verification keeps off the card any fix that would leave the draft broken.

### 4.4 Worked example: seven drafts, the issue each produces, and the card that the old wording match and the new function choose

This subsection traces real drafts<sup>G17</sup> through §4.3, so a reader can check the rule against the messages the resolver writes. Each draft starts from a built-in theme. Rows 2 to 5 and 7 set the whole label role<sup>G51</sup>, copying the theme's `family`, `size`, `weight` and `color` and changing one of them: `weight` in rows 2 to 5, `size` in row 7.

Each draft<sup>G17</sup>, and the message the resolver writes for its issue:

| # | Draft | Message |
| --- | --- | --- |
| 1 | `avandar` with `atomic.fontFamily.arial` set to `figtree`, the stage-only<sup>G45</sup> Figtree | `Graphic text needs a font with measured glyph widths, such as Arial or Courier New. Figtree has none.` |
| 2 | `figtree-studio`, label weight `$atomic.fontWeight.unsupported` (900) | `Figtree Studio: unsupported-instance (weight/style). Select a normal instance at weight 400, 500, 600, 700 and normal or admitted tabular figures.` |
| 3 | `figtree-studio`, label weight `$atomic.fontFamily.primary`, a font name | `Expected a fontWeight, found "figtreeStudio"` |
| 4 | `figtree-studio`, label weight `$atomic.fontWeight.missing` | `$atomic.fontWeight.missing does not point at a token` |
| 5 | `figtree-studio`, label weight `$text.graphic.label.weight`, itself | `Reference cycle: $text.graphic.label.weight → $text.graphic.label.weight` |
| 6 | `figtree-studio` with `atomic.fontWeight.regular` set to `"heavy"` | `Invalid input: expected number, received string` |
| 7 | `figtree-studio`, label size `$atomic.fontWeight.missing` | `$atomic.fontWeight.missing does not point at a token` |

Where each issue sits, and its reason code<sup>G35</sup>:

| # | Issue path | Reason |
| --- | --- | --- |
| 1 | each graphic role<sup>G24</sup> that uses it, such as `text.graphic.body` | `unmeasured-graphic-font` |
| 2 | `text.graphic.label` | `unsupported-curated-style` |
| 3 | `text.graphic.label.weight` | none |
| 4 | `text.graphic.label.weight` | none |
| 5 | `text.graphic.label.weight` | none |
| 6 | `atomic.fontWeight.regular` | none |
| 7 | `text.graphic.label.size` | none |

The card the wording match<sup>G63</sup> chose, and the card and fixes offered now:

| # | Card by wording | Card now | Fixes offered now |
| --- | --- | --- | --- |
| 1 | unmeasured font | unmeasured font | Switch font to Figtree Studio<sup>G19</sup>, Inter, Arial |
| 2 | weight | weight | Use weight 400 (Regular), 600 (Semibold), 700 (Bold) |
| 3 | weight | weight, by path | the same three |
| 4 | weight | weight, by path | the same three |
| 5 | weight | weight, by path | the same three |
| 6 | other | other | none |
| 7 | weight | other | none |

Rows 1 and 2 are the capability issues<sup>G10</sup>, and their codes give the cards the wording gave. Rows 3 to 5 are not font problems. They are value and reference<sup>G38</sup> errors from the token resolver<sup>G57</sup> that happen to sit in a weight field, and the weight card's<sup>G61</sup> fixes repair them, because each fix rewrites that field to a supported weight token. The wording match<sup>G63</sup> gave them the weight card only because their messages mention a weight; the path rule gives it to them because of where they are. Row 6 shows why the rule matches only paths that end in `.weight`, not every path under `atomic.fontWeight.` as the spec<sup>G44</sup> first proposed (§9): atomic<sup>G1</sup> weight tokens are integers from 100 to 900 in the theme schema, so a bad atomic weight is a schema error at its own path, no text role<sup>G51</sup> is wrong, and a weight fix<sup>G62</sup> has nothing to rewrite. It keeps the other card<sup>G33</sup>, as it did before.

Row 7 is the one draft<sup>G17</sup> of the seven whose card changes. The wording match<sup>G63</sup> saw `fontWeight` in a reference<sup>G38</sup> held by a size field and chose the weight card<sup>G61</sup>; the new function sees a `.size` path and chooses the other card<sup>G33</sup>. Neither version offers a fix, since every candidate<sup>G8</sup> still carries the broken size reference and fails verification. More generally, an issue with no reason code<sup>G35</sup> changes card whenever its message and its path disagree about a weight. The opposite case is not among the seven, and it also changes the fixes: a label weight set to `$atomic.size.missing`, a token that does not exist, reports `$atomic.size.missing does not point at a token` at `text.graphic.label.weight`. The wording match gave it the other card and no fix; the new function gives it the weight card and the three weight fixes<sup>G62</sup>, which pass verification.

### 4.5 A test rewords every resolver message and checks that the cards and fixes stay the same

`capabilityGuidanceIgnoresWording.integration.test.ts` runs rows 1 to 6. For each draft<sup>G17</sup> it resolves<sup>G41</sup> the theme, then records every issue's headline and how-to-fix line, and the ids and titles of the offered fixes. It records the detail line too for the unmeasured-font card<sup>G60</sup>, the only card whose detail line is fixed copy. It pins the expected headline and fix ids, so the cases cannot drift from the tables above. It then replaces every message with `Reworded resolver message 1`, `2` and so on, keeping each `path` and `reason`, records the same values again and asserts that they are equal. Written before `_getCapabilityKind` existed, the test failed for rows 1 to 5 and passed for row 6, because the reworded messages contain neither `measured glyph widths` nor `weight`. No test covers row 7: no test in the producer builds a size field that holds a weight reference<sup>G38</sup>.

## 5. One schema each for stock requests, continuity shots and storyboard shots, so a stock request checked outside a storyboard reports each bad input field at its own path

This strand is independent of §4. It changes how a failed stock request<sup>G48</sup> is reported when it is checked outside a storyboard<sup>G49</sup>, and the change comes from deleting duplicate schemas rather than writing anything new.

### 5.1 A stock request names a stock motion and its content, and six places in the producer check one against a request schema

A stock request<sup>G48</sup> is the JSON that asks for one stock motion<sup>G47</sup>: a `preset` id such as `decision-fork`, an optional `input` holding the motion's content (its prompt, labels and values), an optional `schemaVersion`, and optional `accent` and `background` colours. Each preset has a contract<sup>G15</sup> whose `inputSchema` validates its input, and whose default input is used when `input` is left out. Before this change the code had two stock request schemas that differed only in how they reported a bad input, and a shot schema and a continuity<sup>G14</sup> schema built on each of them. This document calls each such pair twins<sup>G59</sup>:

| Schema before this change | Reported a bad input field | After this change |
| --- | --- | --- |
| `stockRequestStructureSchema` | One issue per field, at `input.<field>` | Deleted; its body is now `stockRequestSchema` |
| `stockRequestSchema` | One issue at `input` joining every field's message, through `parseStockInput` | Keeps its name, with the per-field body |
| `shotStructureSchema`, `continuityStructureSchema`, built on `stockRequestStructureSchema` | Per field | Deleted |
| `shotSchema`, `continuitySchema`, built on `stockRequestSchema` | Joined; no production code parsed with them (two continuity<sup>G14</sup> tests parsed with `continuitySchema`), and the rest of the code read only their TypeScript types | Keep their names, now built on the per-field `stockRequestSchema` |

The callers, and which schema each one used:

| Caller | Schema before | Schema now |
| --- | --- | --- |
| A storyboard<sup>G49</sup> stock shot: `storyboardStructureSchema` composed `shotStructureSchema` | `stockRequestStructureSchema`, passed to `makeStockShotSchemaFromRequestSchema` | `stockRequestSchema`, through `stockShotSchema` |
| A stock or composite beat<sup>G4</sup> of a continuity shot<sup>G14</sup> in a storyboard<sup>G49</sup> | `stockRequestStructureSchema`, through `continuityStructureSchema` | `stockRequestSchema`, through `continuitySchema` |
| `motion` CLI requests (`MotionRequests.ts`) and the showcase server's stock films (`ShowcaseFilms.ts`), through the generated stock bundle | `stockRequestStructureSchema`, per field | `stockRequestSchema` |
| Remotion stock compositions<sup>G40</sup> (`StockCompositions.tsx`) and a film a showcase page fetches from the showcase server (`parseFilm.ts`) | `stockRequestSchema`, one joined message | `stockRequestSchema`, per field |

Only the last row reports errors differently. Now `shotSchema` and `continuitySchema` are the one schema of their kind, and `storyboardStructureSchema` composes `shotSchema`.

### 5.2 Both stock request schemas checked the same input with the same preset input schema, so they accepted the same requests and returned the same data

The two request schemas of §5.1 shared every step except the last, which reports a bad input.

**File: `apps/ava-video-producer/src/stock/contracts/stockRequestSchema/stockRequestSchema.ts`**

```typescript {9,14}
export const stockRequestSchema = stockRequestEnvelopeSchema.transform(
  (request, context): ResolvedStockRequest => {
    const contract = stockContracts[request.preset];
    const candidate =
      request.input === undefined
        ? makeStockDataFromContract(contract).defaultInput
        : request.input;
    const schema = contract.inputSchema;
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        context.addIssue({
          code: "custom",
          path: ["input", ...issue.path],
          message: issue.message,
        });
      });
      return z.NEVER;
    }
    // Runtime validation establishes the dependent preset/input relationship.
    return { ...request, input: parsed.data } as ResolvedStockRequest;
  },
) satisfies z.ZodType;
```

This is the body `stockRequestStructureSchema` had, now under the name `stockRequestSchema`. `stockRequestEnvelopeSchema` first checks the request's own fields strictly: `preset` must name a preset, `schemaVersion` must be 1, `accent` and `background` must be six-digit hex colours, and any other field is refused. The deleted body passed the request to `parseStockInput`, which builds the same input to check (the contract's<sup>G15</sup> default input when `input` is left out), runs the same highlighted `safeParse` and returns `parsed.data` on success. On failure it throws one `Error` that joins every issue as a `<preset>: <path>: <message>` line, and the deleted body turned that into a single issue at `["input"]`. Both bodies decide success with the same call on the same value and return the same data, so they accept the same requests; only the list of issues differs. An issue at the root of the input, such as `input: null`, lands at `["input"]` in both, because spreading an empty path adds nothing.

| | Before (`parseStockInput` body) | Now |
| --- | --- | --- |
| Issue paths for a `decision-fork` request whose `prompt` and `scenarioLabel` are empty | `["input"]` | `["input","prompt"]`, `["input","scenarioLabel"]` |
| Messages | one: `decision-fork: prompt: Too small: expected string to have >=1 characters` and the same line for `scenarioLabel`, joined by a line break | one per issue: `Too small: expected string to have >=1 characters` |

`parseStockInput` itself stays, with its joined message, for the callers that use it directly: `makeStockRendererFromComponent.ts`, which parses each stock motion's<sup>G47</sup> input before its renderer draws it, and `ContentDraftModule.ts`, which takes a preset's default input from it to start the content an author edits in a motion dialog. The author's edits are then checked against the preset's `inputSchema` directly, not through `parseStockInput`.

### 5.3 A test written before the duplicate schemas were deleted pins which stock requests and storyboards they accept and refuse

`storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts` landed and passed before any twin<sup>G59</sup> was deleted, and the deletion commit did not change it; the code review<sup>G13</sup> later split one of its tests in two. Its cases, in `storyboard-and-stock-request-schemas.fixtures.ts`:

- **Accepted requests:** every preset's default and every declared fixture<sup>G21</sup> and binding example<sup>G5</sup>, 1,098 requests across all 170 presets, plus one request with an explicit version and both colours.
- **Refused requests:** an unknown preset, an unknown envelope<sup>G18</sup> field, `schemaVersion: 2`, a three-digit hex accent such as `#fff`, where six digits are required, a `url(...)` background, `input` set to `null`, a string or `{}`, an extra input field, a `decision-fork` input whose `selectedBranchId` names no branch, and another preset's input. Each refusal must be reported at or under the path the case names.
- **Storyboards<sup>G49</sup>:** all 45 shipped storyboards parse, with their 3 stock shots and 23 continuity shots<sup>G14</sup>; a plan whose stock shot sets a title, a kicker<sup>G27</sup> and an explicit input parses; and bad stock, continuity and title shots are refused at paths such as `shots.0.props.input.prompt` and `shots.0.props.beats.1.content.request.input.prompt`.
- **Continuity shots<sup>G14</sup> checked without a storyboard<sup>G49</sup>:** the 23 continuity shots' props parse with `continuitySchema`, and the bad beats<sup>G4</sup> and a shot that sets its own `accent`, which a continuity shot must take from the theme, are refused.

A rule that a refusal sits "at or under" a path lets one test hold for both error shapes: a joined issue at `input` and per-field issues under `input` both satisfy a case that names `input`. A separate test in `stockRequestSchema.test.ts` pins the new shape exactly.

### 5.4 The stock input check inside storyboard validation could fail only for a preset whose input schema rejects its own output, so it is deleted

Deleting the twins<sup>G59</sup> also removes a check in storyboard<sup>G49</sup> validation that parsed each stock shot's input a second time.

**File: `apps/ava-video-producer/src/storyboard/schema/storyboardSchema/storyboardSchema.ts`**

```typescript {2-4}
export function makeStoryboardSchemaFromOptions(...): z.ZodType<Storyboard> {
  return storyboardStructureSchema.superRefine((plan, context) => {
    validateStoryboard(plan, context, options);
  });
}
```

Storyboard<sup>G49</sup> validation runs in two parts: `storyboardStructureSchema` parses the document, then the highlighted refinement, `validateStoryboard`, runs cross-field checks such as whether the captions at the bottom of the frame leave the scenes enough height, and the fit of each scene's text. `validateStageShotGeometry`, one of those checks, began by passing every stock shot's input to `parseStockInput` again and reporting a failure. That check could not fail on any shipped input:

1. Zod runs a refinement only when the parse before it produced no non-continuable issue<sup>G31</sup> [1].
2. A stock shot whose request fails adds its issues inside a `.transform()`, and zod 4.4.3, the version the lockfile pins, marks an issue added there as non-continuable<sup>G31</sup>. So when any stock request<sup>G48</sup> in a storyboard<sup>G49</sup> fails, `validateStoryboard` does not run at all.
3. When it does run, every stock shot's `props.input` is the output of its preset's `inputSchema`. Parsing that output again fails only if a preset's schema rejects its own output.

No shipped preset does so for its shipped requests. Two contract<sup>G15</sup> tests, `legacy-authored-contracts-preserve-rendering.integration.test.ts` and `integrated-stock-contracts-retain-authored-input.integration.test.ts`, assert that `parseStockInput` returns every declared fixture<sup>G21</sup> and binding example<sup>G5</sup> unchanged, and a one-off check while writing this walkthrough found that all 1,098 shipped requests, defaults included, parse to data that parses again unchanged. The 3 stock shots in the shipped storyboards<sup>G49</sup> use their presets' default inputs, so they are among those 1,098. Nothing requires it of other inputs, to a shipped preset or a new one, which §11 asks about.

## 6. Deleting a shortcut that never ran in a browser leaves the Atlas re-checking that every built-in example's text fits after every theme edit

This strand is independent of §4 and §5. It deletes a branch of the background fit check<sup>G3</sup>, the part of the Atlas<sup>G30</sup> that checks, under the draft<sup>G17</sup> theme, whether the text of every built-in example<sup>G6</sup> fits its boxes, and its tests show that an edit to one motion starts a full pass.

### 6.1 The background fit check lays out the text of 647 built-in examples in a Web Worker and reports how many fit in one summary line

Above the motion cards, the Atlas<sup>G30</sup> shows a catalog summary<sup>G12</sup> (Figure 4). `useCatalogFitReport`, whose one caller is `MotionWorkspace`, the Atlas's motion list, builds the 647 examples to check under the draft<sup>G17</sup> theme: each stock preset<sup>G47</sup>'s default and every declared fixture<sup>G21</sup> except the CJK, Greek and emoji stress fixtures, across all 170 presets. It hands them to `createCatalogWorkerRunner`, which checks them in a Web Worker, or on the page's own thread when no worker can be created or an example cannot be sent to one.

![The Atlas's motion list with the catalog summary line ringed above the first motion card: Checking built-in animation examples: 144 of 647 checked (all fitting so far).](2026-12-10_font-system-m4-unreached-code-assets/catalog-summary-checking.png)

> *Figure 4. The catalog summary<sup>G12</sup> while a pass runs. When the pass ends it reads `All 647 built-in animation examples fit this theme.` or, when some do not fit, `Built-in animation examples: k of 647 fit · n don't fit this theme yet.`*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The catalog summary<sup>G12</sup>, which counts the examples checked so far out of all 647. |
> | **B** | A motion card, one per stock motion<sup>G47</sup>. |

### 6.2 Every draft change cancels the running pass and starts a full one 250 ms later

The hook starts every pass through one scheduling function, so that function shows what a draft<sup>G17</sup> change does.

**File: `apps/ava-video-producer/src/videoThemeEditor/catalogFitReport/useCatalogFitReport.ts`**

```typescript {6-15}
function _scheduleCatalogCheckPass(
  options: Readonly<ScheduleCatalogCheckOptions>,
): () => void {
  const { runner, revision, library, themeId, draft, setSnapshot } = options;
  const timerId = window.setTimeout(() => {
    const initialSnapshot = runner.start({
      revision,
      fixtures: makeCatalogFitFixturesFromContracts({
        library,
        themeId,
        draft,
        revision,
        excludeLegacyScriptStressFixtures: true,
      }),
    });
    startTransition(() => {
      setSnapshot(initialSnapshot);
    });
  }, CATALOG_CHECK_DEBOUNCE_MS);
  return () => {
    window.clearTimeout(timerId);
    runner.cancel();
  };
}
```

The hook calls this from an effect that re-runs whenever the draft<sup>G17</sup>, the selected theme or the theme library<sup>G55</sup> (every loaded theme, built-in and saved) changes, and the cleanup cancels the previous pass first. The highlighted call always passes every example. Each pass carries a revision<sup>G42</sup> string, `<theme id>:<resolved theme hash>:<1 for an edited built-in theme, else 0>:<every item override, sorted, as JSON>`, and the hook shows the runner<sup>G11</sup>'s snapshot<sup>G43</sup> only while its revision matches the current one. Otherwise it returns an idle snapshot, which the summary shows as `Waiting to check the built-in examples.` A draft with capability issues<sup>G10</sup>, or one that does not resolve<sup>G41</sup>, has no revision, so no pass starts. The revision string is byte for byte the one the hook built before this change.

```mermaid
stateDiagram-v2
  state "Waiting: a pass is scheduled, and the summary reads Waiting to check the built-in examples" as Waiting
  state "Checking: the runner<br/>checks all 647 examples,<br/>and the summary<br/>counts them" as Checking
  state "Complete: the summary reports how many of the 647 fit" as Complete
  [*] --> Waiting: a draft that resolves without capability issues
  Waiting --> Checking: 250 ms go by<br/>with no further change
  Checking --> Complete: the last example is checked
  Checking --> Waiting: the draft changes,<br/>so the runner is cancelled
  Complete --> Waiting: the draft changes
```

> *Figure 5. No transition carries results from one pass into the next. The deleted shortcut was a Complete-to-Complete transition for an edit that changed only stock motions<sup>G47</sup>' item overrides<sup>G26</sup>, and it was taken only where `Worker` was undefined.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **resolves<sup>G41</sup>** | The theme resolver turns the draft<sup>G17</sup> into the values renderers draw with. |
> | **capability issues<sup>G10</sup>** | Problems where a text style in the theme asks its font for something the font cannot draw. |

### 6.3 The deleted shortcut merged a one-motion result into the last finished pass, and it ran only where `Worker` is undefined, so never in the Atlas

The deleted branch ran before the runner<sup>G11</sup>, and only when `typeof Worker !== "undefined"` was false: with no `Worker`, after a finished pass under the same theme, and when only stock motions<sup>G47</sup>' item overrides<sup>G26</sup> had changed, it re-checked those motions' examples on the spot and merged the results into the finished snapshot<sup>G43</sup>. Every browser defines `Worker`, so the Atlas<sup>G30</sup> always took the full pass; only Node lacks it, and there tests render the hook, such as `catalogProgressIsolation.integration.test.tsx`, which renders the Atlas's motion list with its inputs replaced by stubs. The hook's documentation nevertheless said that it "re-checks only that item's fixtures<sup>G21</sup> and merges the result" when a single item's override changes. Deleting the branch removes the bookkeeping only it read: `completedRef`, `activeRunMetaRef`, and `RevisionInfo.themeBaseKey`, a separate copy of the revision<sup>G42</sup> string's first three parts that only the shortcut compared. It also removes two helpers in `catalogIncrementalHelpers.ts`, `getChangedOverrideItemIds` and `buildIncrementalCatalogSnapshot`, and their test. In a browser the hook behaves exactly as before.

### 6.4 Verifying a proposed fit fix now selects the failed examples' preset contracts inside its own function, a change the code review made

When the summary reports failures, the Atlas<sup>G30</sup> proposes fit fixes<sup>G20</sup>, such as reducing a text role's<sup>G51</sup> size, and verifies each one by re-checking only the failed examples under the candidate<sup>G8</sup> draft<sup>G17</sup>. The helper that picked those presets' contracts<sup>G15</sup>, `selectChangedStockContracts`, lived in `catalogIncrementalHelpers.ts`, the file §6.3 deletes; the implementation first moved it to a module of its own, and the code review<sup>G13</sup> then folded it into its one caller:

**File: `apps/ava-video-producer/src/videoThemeEditor/catalogFitReport/useCatalogProposedFitFixes.ts`**

```typescript {6-7,12}
function _buildCandidateFixtures(options: Readonly<CandidateFixturesOptions>) {
  const { library, themeId, report, candidates } = options;
  const presetIds = [...new Set(report.failedExamples.map(prop("presetId")))];
  if (
    presetIds.length === 0 ||
    !presetIds.every((presetId): presetId is StockPresetId => {
      return presetId in stockContracts;
    })
  ) {
    return undefined;
  }
  const contracts = pick(stockContracts, presetIds);
  ...
}
```

The type guard narrows `presetIds` to known preset ids, so `pick` needs no cast. The result is the one the helper returned: `undefined` when no example failed or a failed example names an unknown preset, otherwise the contracts<sup>G15</sup> of the failed presets.

### 6.5 A hook test and an end-to-end test show that an edit to one motion starts a full pass

- **`catalogReportRechecksEveryExample.integration.test.tsx`** renders the hook in JSDOM with only `createCatalogWorkerRunner` replaced by a stub that records the example ids each pass starts with. The first draft<sup>G17</sup> already holds an item override<sup>G26</sup> for one motion, so the built-in flag in the revision<sup>G42</sup> is `1` before and after the edit under test; an empty first draft would flip that flag on the first edit, which started a full pass even before this change. The test then edits another motion's accent, or the theme's accent, and asserts two passes over identical example ids covering every preset. Before the deletion the item edit failed it, because under Node the shortcut merged a result instead of starting a second pass.
- **`after an item override, the Atlas catalog summary reports a finished check of every built-in example`** in `design-tokens.editing.spec.ts` sets an accent with **This motion only** (F in Figure 3) in the first motion's dialog, waits until the edited motion card shows it, then calls `expectCatalogSummaryCoversEveryExample`. That helper counts the examples by running `makeCatalogFitFixturesFromContracts` in a `tsx` child process, and waits up to 30 seconds for a finished summary that names the same total. Against a showcase server that has just started, the first run can exceed the 45-second test limit while the summary is still checking; on a warm server the test takes about 21 seconds.

## 7. Code that no production caller reached is deleted, and nothing a film or motion draws changes

This strand is pure deletion and is independent of the others. Each subsection names what had no production caller, why deleting it changes nothing drawn or accepted, and what shows it.

### 7.1 Storyboard caption overrides: no production caller ever passed `captionOptions`, so the space kept for captions and the caption boxes already came from the theme alone

`captionOptions` (a caption `fontSize`, `bottom` and `borderWidth`) ran from `video validate` and the storyboard<sup>G49</sup> schema's options through the storyboard validators and `getSafeSceneHeight`, through the storyboard text fit report, and through `StoryFilm`, `FilmFrame` and `_FilmCaptions` into `CaptionOverlay`. `validate`'s three callers (`runVideoCommand.ts`, `alignRecording.ts` and `scratchTts.ts`) never passed it, `ThemedStoryFilm.tsx` and `StoryboardFilmPicture.tsx` render `StoryFilm` without it, and no Remotion composition takes `StoryFilm` props from its input props. With every override undefined, `CaptionLayout.getCaptionOptionsFromTheme` returned the theme's caption values, which is what storyboard validation now keeps free for captions at the bottom of the frame and what `CaptionOverlay` now draws.

The change deletes the option, `StoryboardCaptionOptions`, `StoryFilmCaptionOptions` and the override fields of `SceneHeightOptions`, and `CaptionOverlay`'s `borderWidth` prop, which the font system branch<sup>G23</sup> added only to carry the override. `CaptionOverlay` keeps its documented `bottom` and `fontSize` props (`apps/ava-video-producer/docs/scene-api.md`), and `CaptionLayout` keeps its own options. `themedCaptionGeometry.integration.test.ts` keeps its claims with theme-only geometry: the overlay test still passes `bottom` to the component, and the test that compares the validator, `StoryFilmShared` and `StoryFilmPicture` heights now parses its plan without overrides.

### 7.2 Two text metrics modules that only their own test imported: one picked the largest allowed font size at which a text fits, the other measured the box that holds one text laid out in several styles

`getFittedTextLayoutFromText.ts` and `getTextEnvelopeFromStyles.ts` were imported only by `textLayoutFittingAndEnvelopes.integration.test.ts`, and no barrel re-exported them. The change deletes both, the test, the `TextEnvelope` type and the `sizes` and `styles` keys of `TEXT_METRICS_LIMITS`. It keeps `TextIssue.knownBounds`, which looks like part of the same feature but is read by `getTextLayoutFromText`.

### 7.3 One font id list: every curated font had the flag that lets the font picker offer it, so the filtered list equalled the full one

`VideoFonts.ts` kept two lists: `VIDEO_FONT_SCHEMA_IDS`, every registered font, and `VIDEO_FONT_IDS`, the same list without curated<sup>G16</sup> families whose `admitted` flag was false (the list the font picker offered by default). All three curated entries in `videoFontRegistry.json` had `"admitted": true`, and a test asserted that the two lists were equal. Now `VIDEO_FONT_IDS` is `objectKeys(registry)`, and the flag, the second list and that assertion are gone. The readers of `VIDEO_FONT_SCHEMA_IDS` (the theme schema's font enum in `makeValueSchemaFromDefinition.ts`, the font stack list and stack lookup in `VideoFonts.ts` itself, the font picker and a test helper) now read `VIDEO_FONT_IDS`, in the same registry order, so the theme schema and its JSON Schema are unchanged. Removing the key changes no font digest and no theme hash<sup>G53</sup>: the registry file is not listed in the font manifest<sup>G22</sup>, and no theme hash reads the flag. It does change every preview fingerprint<sup>G34</sup>, which hashes the bytes of every source file under the producer's `src/`, as every other source edit in this change also does.

### 7.4 One way to center a label vertically: the only caller asked for cap-height centering, so `getBaselineOffset(run)` returns the same `run.capHeight / 2` as before

`TextLayout` offered three ways to place a label's baseline, and its one caller used one.

**File: `apps/ava-video-producer/src/scenes/layout/TextLayout.ts`**

```typescript {4-6}
export const TextLayout = {
  ...
  /** The cap-centered baseline offset of a measured run in a box or pill. */
  getBaselineOffset: (run: Readonly<TextRun>): number => {
    return run.capHeight / 2;
  },
  ...
};
```

`getBaselineOffset` took a text run<sup>G52</sup> (one measured piece of text) and a mode, one of `"cap-centered"`, `"ink-centered"` and `"line-box"`. Its one caller, `GraphEdgeText`, the label on a graph edge, always passed `"cap-centered"`, which returned `run.capHeight / 2`. The change deletes the `StageBaselineMode` type, the two other branches and the test of the ink-centered branch, and keeps the cap-centered<sup>G9</sup> test. The spec<sup>G44</sup> kept an options object, `getBaselineOffset({ run })`; the code review<sup>G13</sup> made the run the only parameter, so `GraphEdgeText` now calls `TextLayout.getBaselineOffset(run)`. The value is unchanged, so no edge label moves.

### 7.5 The test that Figtree Studio's font tokens reach a renderer keeps only the two checks that no other test makes

`every-token-has-a-reader.integration.test.tsx` had a test that resolved<sup>G41</sup> the Figtree Studio<sup>G19</sup> theme, read its raw theme document back and asserted that renderers read seven token paths<sup>G56</sup>. Other tests cover most of it: `studioFontAdmission.integration.test.ts` asserts the resolved Figtree Studio fonts and tabular figures<sup>G50</sup>, and the audit<sup>G2</sup> test in the same file, which checks that a renderer reads every semantic and component token, covers every `text.*` path. The audit skips every path that starts with `atomic.`, so two assertions are covered nowhere else, `atomic.fontFamily` and `atomic.fontWeight`. They stay, as a test named `atomic font family and weight tokens are read through the roles that reference them`; a role<sup>G51</sup> that stopped referencing<sup>G38</sup> those tokens would make it fail.

### 7.6 The stock fit report's `revision` was always `"0"` in production, and nothing read it

`TextFitReport.revision` was written as `"0"` by the stock fit check<sup>G46</sup> and read by nothing. The Atlas<sup>G30</sup>'s catalog report keys its passes on `CatalogFitSnapshot.revision`, a different field, and film reports (`FilmTextFitReport`) have no `revision` field. The change deletes the field, the `revision` option and its default in `getRenderedTextFitReport`, and the argument of `toReport` (now `toReport()`) on the text fit collector, which gathers the measurement of every text box a stock motion<sup>G47</sup> draws while its frames render. Test call sites drop the argument.

## 8. Interface changes

On screen, only the card for an issue with no reason code<sup>G35</sup> can change, and only where its message and its path disagree about a weight (§4.4): a size field holding a reference<sup>G38</sup> to a token under `atomic.fontWeight.` that does not exist now gets the other card<sup>G33</sup> instead of the weight card<sup>G61</sup> (row 7), and a weight field holding a reference that names no weight and points at no token, such as `$atomic.size.missing`, now gets the weight card and three weight fixes<sup>G62</sup> instead of the other card and none. The card in Figure 3 shows the same copy and fixes for every other draft<sup>G17</sup> in §4.4, and the summary in Figure 4 already behaved as §6 describes in every browser.

![The red card for a label role whose size holds a reference to a missing weight token: the headline A font or theme setting cannot be used here, the message $atomic.fontWeight.missing does not point at a token, and the generic how-to-fix line, with no suggested fixes.](2026-12-10_font-system-m4-unreached-code-assets/card-size-holds-weight-reference.png)

> *Figure 6. Row 7 of §4.4 on screen: a size field that holds `$atomic.fontWeight.missing` now gets the other card<sup>G33</sup>, because its token path<sup>G56</sup> ends in `.size`. The wording match<sup>G63</sup> chose the weight card<sup>G61</sup>, since the message names `fontWeight`; neither version offers a fix.*

![The red card for a label role whose weight holds a reference to a missing token named atomic.size.missing: the headline This font does not support the chosen weight, the message, the weight how-to-fix line, and three suggested weight fixes.](2026-12-10_font-system-m4-unreached-code-assets/card-weight-holds-size-reference.png)

> *Figure 7. The opposite case to Figure 6: a weight field that holds `$atomic.size.missing` now gets the weight card<sup>G61</sup> and three weight fixes<sup>G62</sup> that pass verification, because its token path<sup>G56</sup> ends in `.weight`. The wording match<sup>G63</sup> chose the other card<sup>G33</sup> with no fix, since the message never says weight.*

The changes a developer or a tool can observe:

| Surface | Before | After |
| --- | --- | --- |
| A stock request<sup>G48</sup> checked outside a storyboard<sup>G49</sup> with `stockRequestSchema`: Remotion stock composition<sup>G40</sup> props, a film a showcase page fetches | One issue at `input` that joins `<preset>: <path>: <message>` lines | One issue per bad field, at `input.<path>` (§5.2) |
| `VideoThemeIssue` | `path`, `message` | Adds an optional `reason` (§4.2) |
| The generated stock bundle (`buildStockContracts`) | Exports `stockRequestSchema` and `stockRequestStructureSchema` | Exports `stockRequestSchema` only (§5.1) |
| Storyboard<sup>G49</sup> validation, `video validate` and `StoryFilm` | Accept `captionOptions` | Option removed (§7.1) |
| `CaptionOverlay` props | Accept `borderWidth` | Prop removed; `bottom` and `fontSize` unchanged (§7.1) |
| `videoFontRegistry.json` | Curated<sup>G16</sup> entries carry `"admitted": true` | Key removed (§7.3) |
| `TextLayout.getBaselineOffset` | `({ run, mode })` | `(run)` (§7.4) |
| `TextFitReport` and the text fit collector | `revision` field; `toReport(revision)` | No `revision`; `toReport()` (§7.6) |

Removed exports: `stockRequestStructureSchema`, `continuityStructureSchema`, `shotStructureSchema`, `makeStockShotSchemaFromRequestSchema` (now the constant `stockShotSchema`), `StoryboardCaptionOptions`, `StoryFilmCaptionOptions`, `VIDEO_FONT_SCHEMA_IDS`, `StageBaselineMode`, `TextEnvelope`, `getFittedTextLayoutFromText`, `getTextEnvelopeFromStyles`, and `getChangedOverrideItemIds`, `buildIncrementalCatalogSnapshot` and `selectChangedStockContracts` from the deleted `catalogIncrementalHelpers.ts`.

## 9. Decisions

- **Each theme issue's<sup>G54</sup> reason code<sup>G35</sup> is optional, and each of the two places in the theme resolver that create capability issues<sup>G10</sup> sets a single code.** The rejected alternatives were a required field, and finer codes per curated<sup>G16</sup> failure. An optional field leaves every other place that creates theme issues untouched: the theme schema, the token resolver<sup>G57</sup> and the theme editor's theme writer. One code per site reproduces the old wording match<sup>G63</sup> exactly, and finer codes would only matter if some curated failures got a card other than the weight card<sup>G61</sup>, which would change today's guidance. A curated failure that needs different guidance from the weight card would reverse it.
- **An issue with no reason code<sup>G35</sup> whose token path<sup>G56</sup> ends in `.weight` gets the weight card<sup>G61</sup> and weight fixes<sup>G62</sup>.** Two alternatives were rejected. A reason code alone would have dropped the weight card and its working fixes for rows 3 to 5 of §4.4. A rule that also matched paths under `atomic.fontWeight.`, as the spec<sup>G44</sup> first proposed, would have relabelled schema range errors on atomic<sup>G1</sup> weights as a font that lacks a weight; the prefix existed for a weight loop at an atomic path, which the theme schema makes impossible, and it was dropped when the implementation plan<sup>G25</sup> was approved. A token resolver<sup>G57</sup> message about a weight reported at a path without that suffix would reverse it.
- **A stock request<sup>G48</sup> checked outside a storyboard<sup>G49</sup> now reports one issue per bad input field, because the schema body storyboards used survives under the name `stockRequestSchema`.** The rejected alternative kept the joined message. No consumer read the joined text: a Remotion stock composition<sup>G40</sup> only throws it, the film loader shows a generic load error instead, no test asserted it, the CLI and the showcase server's films already used the per-field body, and `ContentDraftModule.ts` calls `parseStockInput` directly. A consumer that needs one string would reverse it, and `parseStockInput` still offers one.
- **The stock shot schema becomes a constant, `stockShotSchema`, in `stockShotSchema.ts` (renamed from `makeStockShotSchemaFromRequestSchema.ts`), and the one shot union keeps the name `shotSchema`.** The rejected alternatives kept the builder and the name `shotStructureSchema`. A builder named "from request schema" with no request schema argument would mislead, and the rest of the code infers its types from `shotSchema`. `storyboardStructureSchema` keeps the name it had before the font system branch<sup>G23</sup>, where "structure" means the storyboard's<sup>G49</sup> shape before the cross-field checks `storyboardSchema` adds.
- **The background fit check's<sup>G3</sup> shortcut that re-checked only the edited motions' examples is deleted rather than moved into the Web Worker.** It never ran in a browser, so deleting it leaves the behaviour users had. A full pass too slow for interactive edits would reverse it.
- **Verifying a proposed fit fix<sup>G20</sup> selects the failed presets' contracts<sup>G15</sup> inside its own function, with a type guard and `pick`, instead of calling a `selectChangedStockContracts` module.** The spec<sup>G44</sup> gave the helper a module of its own, because its old file was being deleted and its name described the deleted shortcut. The code review<sup>G13</sup> folded it into its one consumer, which also removed a cast and a hand-written pick. A second consumer would reverse it.
- **`getBaselineOffset` keeps its name and takes the measured text run<sup>G52</sup> as its only parameter.** The rejected alternatives were an options object `{ run }`, the spec's<sup>G44</sup> shape, and writing `capHeight / 2` at the caller. A single parameter needs no wrapper, and a named function keeps the cap-centered<sup>G9</sup> test meaningful. A second baseline mode would reverse it.
- **`CaptionOverlay` loses its `borderWidth` prop.** The rejected alternative kept it. The font system branch<sup>G23</sup> added it only to carry the override, and `apps/ava-video-producer/docs/scene-api.md` never documented it.
- **The Figtree Studio<sup>G19</sup> font-token test keeps its two checks that atomic<sup>G1</sup> font family and weight tokens reach a renderer.** The rejected alternative deleted the whole test. The audit<sup>G2</sup> skips `atomic.` paths, so these are the only checks that the Figtree Studio font family and weight tokens reach a renderer. An audit that covers atomic paths would reverse it.
- **The end-to-end check that the catalog summary<sup>G12</sup> counts every built-in example<sup>G6</sup> is its own test, run after an edit that applies to one motion only.** The spec<sup>G44</sup> put the check in two existing tests, the item override<sup>G26</sup> test and the accent test. In the accent test the 30-second wait for a finished pass expired on its first run, and the code review<sup>G13</sup> then moved the check out of the item override test so each test states one claim. A pass fast enough for both tests would reverse it.
- **The stock fit report's unread `revision` field is deleted in this change, and the asset list that `getFallbackAssetsFromCuratedInstance` returns stays.** The rejected alternatives were to leave the `revision` deletion to a later milestone<sup>G29</sup>, and to remove the asset list too. Deleting `revision` removes a field nothing reads and changes nothing else (§7.6). The function computes from the asset list the digests its caller does read, so dropping the list would also mean renaming the function, which makes it more than a pure deletion (§10). A reader of `revision` would reverse the first half, and a change that already renames the function would reverse the second.
- **The background fit check's<sup>G3</sup> runner<sup>G11</sup> keeps its main-thread fallback and its idle-callback branch.** The review that prompted this change counted them with the shortcut, and the rejected alternative deleted them with it. The fallback also serves examples that cannot be sent to a worker, and neither branch was in the milestone's<sup>G29</sup> scope.

## 10. Deliberately not handled

- **The Design tokens tab still picks the sentence on a token's row from the message wording.** `TokenRows.describeRowIssue`, which predates the font system branch<sup>G23</sup>, picks the sentence shown on a token row<sup>G58</sup> for a missing reference<sup>G38</sup> or a reference loop<sup>G39</sup> by matching `does not point at a token` and `Reference cycle:` (Figure 8). Rewording either message changes that sentence. The design spec<sup>G44</sup>, `docs/superpowers/specs/2026-12-10-font-system-m4-unreached-code-design.md`, leaves it out of scope (decision M4-D6); the follow-up is a reason code<sup>G35</sup> for each of those two problems at the token resolver<sup>G57</sup>, about eight lines.

![The Font face primary token row in the Design tokens tab with two lines lettered: the sentence This value is missing. Pick another., and below it the resolver's message $atomic.fontWeight.missing does not point at a token.](2026-12-10_font-system-m4-unreached-code-assets/token-row-sentence.png)

> *Figure 8. The token row<sup>G58</sup> for the Figtree Studio<sup>G19</sup> theme's primary font family under the draft<sup>G17</sup> of §4.4, row 4. The red card<sup>G36</sup> above it now chooses its copy without reading the message; this row's sentence (A) still comes from matching the message (B).*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The row's sentence, chosen by `TokenRows.describeRowIssue` from the message wording. |
> | **B** | The resolver's message, shown as written. |

- **The font picker's `admittedFontIds` option stays,** although only a test sets it; it is not the flag or the list this change removes.
- **`getFallbackAssetsFromCuratedInstance` still returns an asset list its one caller does not read.** The function computes the digests its caller does read from that list, so dropping the list would also mean renaming the function, which makes it more than a pure deletion.
- **The JetBrains Mono test in `design-tokens.fit.spec.ts` still fails on its `data-catalog-fit-report` assertion,** which predates this change and is not touched here.
- **No pixel comparison was run.** Every deleted path was unreachable in production or returned the value already used: the cap-centered<sup>G9</sup> offset, and caption overrides that were always undefined.

## 11. Open questions

1. Should every preset's input schema be required to accept its own output for any input, not only its declared examples? The deleted storyboard<sup>G49</sup> check (§5.4) could only fire on a preset that does not, the contract<sup>G15</sup> tests cover declared fixtures<sup>G21</sup> and binding examples<sup>G5</sup> only, and a contract-level property test over all 170 presets would cover the rest.
2. Is a `.weight` path suffix the right long-term key for the three token resolver<sup>G57</sup> errors of §4.4, or should the token resolver set reason codes<sup>G35</sup> for missing references<sup>G38</sup> and loops, which would also let `TokenRows.describeRowIssue` stop reading wording (§10)?
3. The end-to-end coverage test of the catalog summary<sup>G12</sup> can exceed its 45-second limit against a showcase server that has just started. Should it warm the server first, or is a second run acceptable?

## 12. Sources

[1] Zod, "Refinements: `when`", *Zod API documentation*. https://zod.dev/api#when

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. No database is needed. From `apps/ava-video-producer`, confirm Node 24, and switch to a Node 24 install first if this prints v26.

   ```sh
   node --version
   ```

2. If `src/gallery/theme-colors.json` is missing, build the test prerequisites once. This checks the Remotion licence, builds the product components, writes the gallery palette (`src/gallery/theme-colors.json`) and runs one test file. The licence check needs the producer's Remotion licence keys in the workspace root's `.env.video-producer.local`; without them it stops the command, and so does step 6.

   ```sh
   pnpm test --test-shard=1/100000
   ```

3. Run the schema test of §5.3 and the per-field request test. Every test passes, and the per-field test expects issues at `["input","prompt"]` and `["input","scenarioLabel"]`.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/__tests__/storyboard-and-stock-request-schemas-keep-their-accept-sets.integration.test.ts src/stock/contracts/stockRequestSchema/stockRequestSchema.test.ts
   ```

4. Run the rewording test of §4.5. All six cases pass.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/capabilityGuidanceIgnoresWording.integration.test.ts
   ```

5. Run the catalog test of §6.5. Both cases pass.

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/__tests__/catalogReportRechecksEveryExample.integration.test.tsx
   ```

6. Start a showcase on port 4183, the end-to-end config's address, and wait for `Live showcase: http://localhost:4183`. The showcase needs no sign-in.

   ```sh
   pnpm showcase --port 4183
   ```

7. In a second terminal in `apps/ava-video-producer`, run the end-to-end coverage test. If the first run fails while the summary is still checking, run it again on the now warm server; it passes.

   ```sh
   pnpm exec playwright test -c playwright.motion.config.ts tests/e2e/design-tokens/design-tokens.editing.spec.ts -g "after an item override"
   ```

8. Open `http://localhost:4183/motion.html?theme=figtree-studio`, open the browser console, run the line below and reload.

   ```js
   localStorage.setItem("video-theme-draft:v1:figtree-studio", JSON.stringify({ baseHash: "", draft: {"patch":{"other":{"video":{"atomic":{"fontWeight":{"unsupported":900}},"semantic":{"text":{"graphic":{"label":{"family":"$atomic.fontFamily.primary","size":"$fontSizes.xl","weight":"$atomic.fontWeight.unsupported","color":"$color.text"}}}}}}},"overrides":{}} }));
   ```

9. Click the first **Explore** button and open **Design tokens**. The card of Figure 3 appears over the preview and in the tab: **This font does not support the chosen weight**, the resolver's message, **How to fix:**, and **Use weight 400 (Regular)**, **Use weight 600 (Semibold)** and **Use weight 700 (Bold)** under **Suggested fixes**. Click **Apply fix** on the first; the card disappears.
10. Replace the draft<sup>G17</sup> with the one below, reload, click the first **Explore** button and open **Design tokens**.

    ```js
    localStorage.setItem("video-theme-draft:v1:figtree-studio", JSON.stringify({ baseHash: "", draft: {"patch":{"other":{"video":{"semantic":{"text":{"graphic":{"label":{"family":"$atomic.fontFamily.primary","size":"$fontSizes.xl","weight":"$atomic.size.missing","color":"$color.text"}}}}}}},"overrides":{}} }));
    ```

    - **Before this change:** the card read **A font or theme setting cannot be used here** and offered no fix, because the message `$atomic.size.missing does not point at a token` never says weight.
    - **Now:** the card reads **This font does not support the chosen weight** and offers the three weight fixes<sup>G62</sup> of Figure 7, because the issue's token path<sup>G56</sup> ends in `.weight`.

11. Clear the draft<sup>G17</sup> by running the line below in the console.

    ```js
    localStorage.removeItem("video-theme-draft:v1:figtree-studio");
    ```

12. Open `http://localhost:4183/motion.html`, click the first **Explore** button, open **Design tokens**, choose **This motion only**, click **Custom value** on the **Accent** row at the top of **Look and feel**, type the value below and press Enter.

    > #00ff00

13. Close the dialog. The catalog summary<sup>G12</sup> above the motion cards (Figure 4) counts up through `Checking built-in animation examples: ... of 647 checked`, and about 15 seconds later ends on a count of all 647 examples.
14. Stop the showcase with Ctrl+C.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Atomic token (atomic) | The bottom tier of a theme's design tokens: plain values in a scale, under paths that start with `atomic.`, such as `atomic.fontWeight.bold`, which is 700. Text roles<sup>G51</sup> point at them by reference<sup>G38</sup>. |
| **G2** Audit | The test in `every-token-has-a-reader.integration.test.tsx` that checks that a renderer reads every semantic and component token. It skips every token path<sup>G56</sup> that starts with `atomic.`. |
| **G3** Background fit check (background check) | The Atlas<sup>G30</sup>'s check, after every theme edit, of whether the text of every built-in example<sup>G6</sup> fits its boxes under the draft<sup>G17</sup> theme; one run over all the examples is a pass. It runs in a Web Worker when it can, and the catalog summary<sup>G12</sup> reports it. |
| **G4** Beat | One segment of a continuity shot<sup>G14</sup>, such as a stock motion<sup>G47</sup>, a reenactment<sup>G37</sup>, or a composite beat that lays stock motions over a reenactment. |
| **G5** Binding example | A worked example in a contract<sup>G15</sup> that pairs a sentence describing a fictional situation with the content the motion would show for it. |
| **G6** Built-in example | One sample content input the background fit check<sup>G3</sup> tries under the draft<sup>G17</sup> theme: a stock motion's<sup>G47</sup> default input or one of its declared fixtures<sup>G21</sup>, other than the CJK, Greek and emoji stress fixtures. There are 647, covering all 170 stock motions. |
| **G7** Camera curve | A curve in the theme that sets how the film's virtual camera eases between two framings. The theme resolver reports one whose control points leave the range 0 to 1. |
| **G8** Candidate | A one-click fix<sup>G32</sup> before it is offered: a copy of the whole draft<sup>G17</sup> with that fix applied. The editor checks the theme under each candidate and offers only those that pass. |
| **G9** Cap-centered | Centered vertically on the height of capital letters: the text's baseline sits half a cap height below the middle of its box. |
| **G10** Capability issue | A theme issue<sup>G54</sup> saying that a text role's<sup>G51</sup> font cannot draw it as asked: graphic text in a font without measured glyph widths<sup>G28</sup>, a curated font<sup>G16</sup> asked for a weight, style or tabular figures<sup>G50</sup> it has no file for, or, in any font, an invalid size, line height or letter spacing, such as a size of 0. Only capability issues carry a reason code<sup>G35</sup>, and a draft<sup>G17</sup> with one cannot be saved. |
| **G11** Catalog runner (runner) | The part of the background fit check<sup>G3</sup> that checks a pass's examples, in a Web Worker or on the page's own thread, and reports a snapshot<sup>G43</sup> as it goes (`createCatalogWorkerRunner`). |
| **G12** Catalog summary | The line above the motion cards in the Atlas<sup>G30</sup> that reports the background fit check<sup>G3</sup>: how many built-in examples<sup>G6</sup> it has checked and how many fit (A in Figure 4). |
| **G13** Code review | The review of this branch's own commits before this walkthrough was written; the changes it asked for are in commit `9ac51e5af`. |
| **G14** Continuity shot (continuity) | A storyboard<sup>G49</sup> shot that plays 2 to 12 beats<sup>G4</sup> in turn, such as stock motions<sup>G47</sup> and reenactments<sup>G37</sup>, with transitions between them. |
| **G15** Contract | A stock motion's<sup>G47</sup> definition of its content: the schema its `input` must pass, its default input, its fixtures<sup>G21</sup> and binding examples<sup>G5</sup>, and its editor controls. |
| **G16** Curated font (curated) | One of three font families, Figtree Studio<sup>G19</sup>, Inter and JetBrains Mono, for which the producer generates and ships its own font files at weights 400, 500, 600 and 700 in normal style. A curated font can draw only what those files contain. |
| **G17** Draft | The edits a theme author has made to a theme and not yet saved. The Atlas<sup>G30</sup> previews every motion with them, and the theme resolver checks them. |
| **G18** Envelope | A stock request's<sup>G48</sup> top-level fields: `preset`, `schemaVersion`, `input`, `accent` and `background`. The request schema checks them strictly, refusing any other field and any colour that is not a six-digit hex, before checking `input` against the preset's input schema. |
| **G19** Figtree Studio | A curated font<sup>G16</sup> whose files the producer generates from the Figtree typeface, and the built-in theme, `figtree-studio`, that uses it. Plain Figtree, a separate font, has no measured glyph widths<sup>G28</sup> and is stage-only<sup>G45</sup>. |
| **G20** Fit fix | A one-click fix<sup>G32</sup> the Atlas<sup>G30</sup> proposes when built-in examples<sup>G6</sup>' text does not fit, such as reducing a text role's<sup>G51</sup> size or increasing its line spacing. The Atlas re-checks the failed examples under each one before offering it. |
| **G21** Fixture | A named sample input a contract<sup>G15</sup> declares beside the default, such as `dense` or `changed`, so tests and the Atlas<sup>G30</sup> can try a motion with other content. |
| **G22** Font manifest | `apps/ava-video-producer/src/textMetrics/data/manifest.json`, the record of the digest of every committed curated font<sup>G16</sup> file and its measurements, which tests check those files against. |
| **G23** Font system branch | `feat/video-producer-font-system`, the branch of pull request 338, which adds the producer's curated fonts<sup>G16</sup> and the text checks built on them. This change is cut from it. |
| **G24** Graphic role | A text role<sup>G51</sup> for text drawn inside a stock motion's<sup>G47</sup> graphic, named `text.graphic.*`, such as the labels on a network diagram. The producer places this text from measured glyph widths<sup>G28</sup>, so a graphic role needs a font that has them. |
| **G25** Implementation plan | The step-by-step plan for this change, `docs/superpowers/plans/2026-12-10-font-system-m4-unreached-code.md`, written from the spec<sup>G44</sup>. |
| **G26** Item override | Art direction a theme keeps for one Atlas<sup>G30</sup> entry, such as one motion, keyed by that entry's id. A theme author makes one by editing with **This motion only** (F in Figure 3). |
| **G27** Kicker | A short line of text above a title in a shot's heading. |
| **G28** Measured glyph widths (measured font, measured widths) | Recorded widths of every character in a font, which the producer uses to place and fit text inside motion graphics. Arial, Courier New and the curated fonts<sup>G16</sup> have them; plain Figtree and the system monospace font do not. |
| **G29** Milestone | One step of the font system roadmap, `docs/roadmaps/2026-12-08-video-producer-font-system-roadmap.md`. This change is its milestone M4. |
| **G30** Motion Atlas (Atlas) | The producer's local gallery of its 170 stock motions<sup>G47</sup>, compositions and sample films, served by `pnpm showcase`; the code also calls it the catalog. Each motion has a card, and its dialog has a live preview. |
| **G31** Non-continuable issue (non-continuable) | A zod validation issue that stops zod from running any later custom check, such as a `superRefine`, on the same value or on an object that contains it. In zod 4.4.3, an issue added inside a `.transform()` is one unless it is marked continuable, and the producer's request schemas never mark one. |
| **G32** One-click fix | A suggested change to the draft<sup>G17</sup> that a theme author applies with its **Apply fix** button (D in Figure 3). The editor offers at most three and checks each one first. |
| **G33** Other card | The red card's<sup>G36</sup> copy for any theme issue<sup>G54</sup> that is neither an unmeasured font nor a weight problem: the headline **A font or theme setting cannot be used here**, the resolver's message, and only fixes that switch the font. |
| **G34** Preview fingerprint | A hash that `video preview` records of everything a storyboard's<sup>G49</sup> render depends on, including every font file. `video render` refuses a storyboard whose fingerprint no longer matches its inspected preview. |
| **G35** Reason code | A short machine-readable tag that the theme resolver now sets on each capability issue<sup>G10</sup> to say which kind of font problem it is: `unmeasured-graphic-font` or `unsupported-curated-style` (the `reason` field of `VideoThemeIssue`). It is not the curated<sup>G16</sup> check's own failure name, such as `unsupported-instance`, which appears inside the message. |
| **G36** Red card | The block a motion dialog shows when the draft<sup>G17</sup> has a problem, over the preview and at the top of the Design tokens tab: a headline, a detail line, a how-to-fix line and up to three one-click fixes<sup>G32</sup> (Figure 3). |
| **G37** Reenactment | Real Avandar UI performed by code, frame by frame, from fictional data; never a screen recording. |
| **G38** Reference | A token value written as `$` and another token's path, such as `$atomic.fontWeight.bold`, which takes that token's value. |
| **G39** Reference loop | A reference<sup>G38</sup> that leads, directly or through other references, back to the token that holds it, such as a label weight set to `$text.graphic.label.weight`. The token resolver<sup>G57</sup> reports one with a message that starts `Reference cycle:`. |
| **G40** Remotion stock composition | One video per stock motion<sup>G47</sup> that Remotion, the React video library the producer renders with, can render on its own (`StockCompositions.tsx`). Its props are a stock request<sup>G48</sup>. |
| **G41** Resolve | To turn a theme and its draft<sup>G17</sup> into the plain values renderers draw with, following every reference<sup>G38</sup> and checking each text role's<sup>G51</sup> font. The theme resolver, `makeResolvedVideoThemeFromLibrary`, does it and reports each problem as a theme issue<sup>G54</sup>. |
| **G42** Revision | The string that names what one pass of the background fit check<sup>G3</sup> covers: the theme id, the resolved<sup>G41</sup> theme's hash, whether it is an edited built-in theme, and every item override<sup>G26</sup>. The Atlas<sup>G30</sup> shows a pass's results only while its revision matches the current draft's<sup>G17</sup>. |
| **G43** Snapshot | The background fit check's<sup>G3</sup> progress at one moment, for one revision<sup>G42</sup>: how many examples it has checked and how many fit (`CatalogFitSnapshot`). The catalog summary<sup>G12</sup> shows the latest one. |
| **G44** Spec | This change's design document, `docs/superpowers/specs/2026-12-10-font-system-m4-unreached-code-design.md`, written before the code. |
| **G45** Stage text (stage-only) | Text a film draws outside any stock motion's<sup>G47</sup> graphic, such as a scene's title or its captions, through text roles<sup>G51</sup> named `text.stage.*`. A stage-only font, such as plain Figtree, may be used there but not in a graphic role<sup>G24</sup>. |
| **G46** Stock fit check | The check that renders a stock request's<sup>G48</sup> frames and reports, for each text box the motion draws, whether its text fits (`TextFitReport`). The background fit check<sup>G3</sup> runs it on every built-in example<sup>G6</sup>. |
| **G47** Stock motion (stock preset) | One of the 170 ready-made animations in the Atlas<sup>G30</sup>, such as `decision-fork`, each drawing the content a stock request<sup>G48</sup> supplies. The code calls each one a stock preset and names it by its preset id. |
| **G48** Stock request | The JSON that asks for one stock motion<sup>G47</sup>: a `preset` id, optional content in `input`, and optional `schemaVersion`, `accent` and `background`. |
| **G49** Storyboard | A film's plan as a JSON file: its shots in order, with their captions and narration. |
| **G50** Tabular figures (figure feature) | Digits that all have the same width, so numbers in a column or a counter line up and do not shift as they change. A text role<sup>G51</sup> can ask for them, and a curated font<sup>G16</sup> supplies them only if its files do. |
| **G51** Text role (role) | A named text style in a theme, such as `text.graphic.label`, the labels inside motion graphics: the font family, size, weight and colour that renderers draw that kind of text with. |
| **G52** Text run | One measured piece of text in one style, with its width, cap height and other font measurements (`TextRun`). |
| **G53** Theme hash | A digest of a resolved<sup>G41</sup> theme's values. The revision<sup>G42</sup> of a background fit check<sup>G3</sup> pass includes it. |
| **G54** Theme issue | One problem in a draft<sup>G17</sup>, as the theme resolver reports it: the token path<sup>G56</sup> where it is and a message (`VideoThemeIssue`). A motion dialog shows them on a red card<sup>G36</sup>. |
| **G55** Theme library | Every theme the Atlas<sup>G30</sup> has loaded, built-in and saved, by id (`VideoThemeLibrary`). |
| **G56** Token path | The dotted name of one design token in a theme, such as `text.graphic.label` for a text role<sup>G51</sup> or `text.graphic.label.weight` for one of its fields. Each theme issue<sup>G54</sup> names the token path where it was found. |
| **G57** Token resolver | The step of resolving<sup>G41</sup> a theme that replaces every reference<sup>G38</sup> with its value (`makeResolvedTokenTiersFromMergedTheme`). It reports a value of the wrong kind, a reference to a token that does not exist, and a reference loop<sup>G39</sup>, each at the token path<sup>G56</sup> where it finds it. |
| **G58** Token row | The line for one design token in the Design tokens tab, where a theme author sees and edits its value; a token with a problem shows a sentence about it there (Figure 8). |
| **G59** Twin | One of two schemas that accepted the same input before this change and differed only in how they reported a bad field: the per-field twin gave one issue per field, the joined-message twin one issue joining every message. The stock request<sup>G48</sup>, continuity<sup>G14</sup> and shot schemas each had a pair. |
| **G60** Unmeasured-font card | The red card's<sup>G36</sup> copy for graphic text in a font without measured glyph widths<sup>G28</sup>: the headline **This font cannot be used for motion graphics**, a fixed detail line, and fixes that switch the font. |
| **G61** Weight card | The red card's<sup>G36</sup> copy for a weight problem: the headline **This font does not support the chosen weight**, the resolver's message as its detail line, and weight fixes<sup>G62</sup> offered before font fixes. |
| **G62** Weight fix | A one-click fix<sup>G32</sup> that sets the weight of each affected text role<sup>G51</sup> to 400, 600 or 700. A font fix instead switches those roles to a font with measured glyph widths<sup>G28</sup>. |
| **G63** Wording match | How the theme editor chose a red card<sup>G36</sup> and its fixes before this change: by searching the issue's English message for `measured glyph widths` or `weight`. |

</small>
