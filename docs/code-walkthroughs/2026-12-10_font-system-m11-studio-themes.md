# The two Studio video themes state only the text role fields that differ from the base `classic` theme

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>10</td><td>Insertions (+)</td><td>595</td></tr>
> <tr><td>Added</td><td>1</td><td>Deletions (-)</td><td>467</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+128</td></tr>
> </table>

</small>

## 1. Purpose

The video producer ships two demonstration themes, `figtree-studio` and `inter-studio`, whose only job is to draw every piece of text in a curated font<sup>G4</sup> while keeping `classic`'s type scale and colours. The theme schema did not let a theme that extends `classic` change one field of a text role<sup>G19</sup>: touching the role meant restating its font, size, weight and colour. So each Studio theme<sup>G18</sup> copied 166 of its 240 text role fields from `classic`, and `inter-studio`'s four item overrides<sup>G8</sup> copied 18 of their 22. A designer who later made `classic`'s body text larger, or changed its caption colour, would see the change in `classic` and in neither Studio theme, with no warning, because the Studio files had frozen the old values. Nothing a viewer sees or exports changes in this branch. What changes is that a later edit to `classic`'s text sizes, weights or colours now reaches both Studio themes.

This change:

- Lets a theme that extends another, an item override<sup>G8</sup> or an editor draft<sup>G6</sup> state only some fields of a text role<sup>G19</sup> or other multi-field token<sup>G3</sup> (§4).
- Moves the refusal of an incomplete text role<sup>G19</sup> from reading the theme file to the existing check before drawing, which names each missing field (§5).
- Adds tests showing that a theme the editor saves still loads and matches its preview, with no change to the editor (§6).
- Trims both Studio themes<sup>G18</sup> to the text role<sup>G19</sup> fields that differ from `classic` without changing any drawn value, and adds a test that keeps them trimmed (§7).

## 2. Background technical context

```text
apps/ava-video-producer/
├── themes/
│   └── classic.theme.json
├── src/
│   ├── videoTheme/
│   │   ├── tokenCatalog/
│   │   ├── VideoThemeSchemas/                 (changed)
│   │   ├── mergeVideoThemeLayers/
│   │   └── makeResolvedVideoThemeFromLibrary/
│   └── videoThemeEditor/
│       └── ThemeDrafts/
└── scripts/showcase/
    └── createThemeStore/
```

<small>

| Unit | What it is |
| --- | --- |
| `classic.theme.json` | The base theme, and the only built-in theme<sup>G1</sup> that names no `extends`, so it states every token in full. Every other theme is merged over it. |
| `tokenCatalog` | Every theme token with its kind, label and description, which the schema, the resolver<sup>G13</sup> and the editor all walk. Its `COMPOSITE_TOKEN_FIELDS` lists the fields of each multi-field token<sup>G3</sup> kind, such as a text role<sup>G19</sup>, and which of them are required. |
| `VideoThemeSchemas` | Checks a theme file, an item override<sup>G8</sup> or an unsaved draft<sup>G6</sup> against the token catalog. The built-in theme<sup>G1</sup> library, the theme store<sup>G22</sup>, the editor and the film player<sup>G7</sup> all parse with it. |
| `mergeVideoThemeLayers` | Stacks a theme's layers<sup>G9</sup> into one merged theme<sup>G10</sup>: `classic`, each theme in its `extends` chain, the theme, its override<sup>G8</sup> for the previewed item, then any unsaved draft<sup>G6</sup> edits. `mergeVideoThemePatches` does the two-layer merge. |
| `makeResolvedVideoThemeFromLibrary` | Turns one theme, merged over `classic` and the themes it extends, into the values a renderer draws with and the theme hash<sup>G21</sup>. Previews, renders and saves all call it, and it throws a `VideoThemeError` listing each issue's token path<sup>G23</sup>. |
| `ThemeDrafts` | The theme editor's unsaved edits to one theme, for the whole theme and per item, which every preview resolves<sup>G13</sup>. The editor sits in a Motion Atlas<sup>G11</sup> item's **Design tokens** tab, and its `toSavedDocument` and `makeNewDocumentFromBase` build the theme file that saving writes through the showcase's<sup>G15</sup> `/api/themes` routes. |
| `scripts/showcase` | The local server that `pnpm showcase` starts: it serves the Motion Atlas<sup>G11</sup> and gallery pages, renders exports, and answers the `/api/themes` routes. Each film on those pages plays in a framed film player<sup>G7</sup> that receives its theme as a posted message. |
| `createThemeStore` | Reads and writes custom theme<sup>G5</sup> files in `themes/` for the `/api/themes` routes. Before each write it parses the theme, then resolves<sup>G13</sup> it and each of its item overrides<sup>G8</sup>, and answers 400 with each issue's path if either step fails. |

</small>

## 3. Shape of the solution

This section gives the path a theme takes from a file to the values a renderer draws with, and says which step each strand touches. `parseVideoThemeDocument` first checks the theme file against a schema. `mergeVideoThemeLayers` then stacks the theme over `classic` and the themes it extends, together with any item override<sup>G8</sup> and unsaved draft<sup>G6</sup>, into one merged theme<sup>G10</sup>. Finally `makeResolvedVideoThemeFromLibrary` replaces every token reference<sup>G24</sup> in the merged theme with the value it points to, and gives the result a theme hash<sup>G21</sup> that previews, renders and exports record.

```mermaid
%%{init: {'themeVariables': {'fontSize': '18px'}, 'flowchart': {'wrappingWidth': 540, 'rankSpacing': 32, 'nodeSpacing': 40}}}%%
flowchart TD
  file["A theme file in themes/, a theme saved from the editor,<br/>or a theme posted to the film player"]
  parse["parseVideoThemeDocument:<br/>the sparse schema always, then the complete schema<br/>when the theme names no extends (both schemas changed)"]
  merge["mergeVideoThemeLayers: classic, then the extends chain,<br/>then the theme, then one item override, then draft patches"]
  merged["The merged theme: one sparse patch"]
  resolve["makeResolvedTokenTiersFromMergedTheme:<br/>follows every token reference to a concrete value"]
  refuse["VideoThemeError: one Missing issue<br/>at each absent required field's path"]
  resolved["The resolved theme and its hash,<br/>read by previews, renders and exports"]
  file --> parse
  parse --> merge
  merge -->|"objects merge<br/>field by field;<br/>a token reference<br/>is replaced whole"| merged
  merged --> resolve
  resolve -->|"a multi-field token<br/>lacks a required field"| refuse
  resolve -->|"every multi-field<br/>token is complete"| resolved
```

> *The branch changes only the parse step. A theme that extends another is no longer checked for complete multi-field tokens when its file is parsed, and the resolve<sup>G13</sup> step, which already checked them, now does that job alone (§5).*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **sparse schema<sup>G17</sup>** | The theme-file schema that lets any token, or any field of a multi-field token<sup>G3</sup>, be left out. |
> | **complete schema<sup>G2</sup>** | The theme-file schema that requires every token and every required field. |
> | **classic** | The base theme, which names no `extends` and states every token. Every other theme is merged over it. |
> | **extends chain** | The theme the file names in `extends`, the theme that one extends, and so on. |
> | **draft<sup>G6</sup> patches** | Unsaved edits from the theme editor. |
> | **token reference<sup>G24</sup>** | A string starting with `$`, such as `"$text.graphic.heading"`, that makes a token take another token's value. |
> | **sparse<sup>G16</sup> patch** | Token values only, without the file's `id`, `label`, `extends` and `overrides`, with any token or field allowed to be absent. |
> | **Missing issue** | One entry in the error's list, naming an absent required field, such as `text.graphic.body.size: Missing`. |

§4 changes the parse step. §5 explains why the existing resolve<sup>G13</sup> step is enough to keep every merged theme<sup>G10</sup> complete, and it depends on §4. §6 shows that the editor's writers and the theme store<sup>G22</sup> already produce themes that pass both steps. §7 uses the relaxed parse step to shrink the two Studio theme<sup>G18</sup> files, and its proof that nothing renders differently rests on the merge rule labelled on the edge above.

The diff is mostly tests and data. The table below sums `git diff --numstat 718834cc8..0a04a5f0d` by kind of file. The box at the top counts no file under the repository's top-level `docs/` directory, so the last row is not in its totals.

| Files | Lines |
| --- | --- |
| Code: `VideoThemeSchemas.ts` | +32, -7 |
| Tests: four edited test files and one new one | +454, -4 (net +450) |
| Theme JSON: `figtree-studio.theme.json`, `inter-studio.theme.json` | +102, -452 |
| Producer docs: `apps/ava-video-producer/docs/video-theme.md`, `apps/ava-video-producer/docs/theme-coverage/README.md` | +7, -4 |
| Milestone spec and plan under the repository's `docs/superpowers/` | +1,857 |

At `d2dda6ce9`, the last commit before the fixes from this branch's code review (`bbf2c4120`, `827d78593` and `22173252b`), the code measured +31, -7 and the tests +482, -4 (net +478). The fixes added one docstring line and shortened the new tests.

## 4. A theme that extends another theme may state only some fields of a text role or other multi-field token

This strand is the one code change. It answers what a theme file, an item override<sup>G8</sup> or a draft<sup>G6</sup> may now contain.

### 4.1 Only a theme with no `extends` must state every required field of a multi-field token

A composite token<sup>G3</sup> is one setting made of several fields. A text role<sup>G19</sup> is the main example: `text.graphic.body` holds a `family`, `size`, `weight`, `color` and up to nine optional fields such as `lineHeight` and `numeric`. `COMPOSITE_TOKEN_FIELDS` lists each kind's fields and which are required. Before this change, every schema the producer builds marked those required fields as required, so a sparse<sup>G16</sup> theme that wanted to change only a role's line height still had to restate the other four.

**File: `apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts`**

```typescript {20}
function _compositeSchema({
  kind,
  tier,
  isComplete,
}: Readonly<{
  kind: CompositeTokenKind;
  tier: SchemaTier;
  isComplete: boolean;
}>): z.ZodType {
  const spec = COMPOSITE_TOKEN_FIELDS[kind];
  const required = new Set<string>(spec.required);
  const fields: Readonly<Record<string, FieldSpec>> = spec.fields;
  const shape = makeObjectFromEntries(
    Object.entries(fields).map(([name, field]) => {
      const schema = _fieldSchema({
        ...
      });
      return [
        name,
        isComplete && required.has(name) ? schema : schema.optional(),
      ];
    }),
  );
  return _union([z.strictObject(shape), tokenReferenceSchema]);
}
```

The highlighted condition is the whole rule. `isComplete` already existed: `_shape` uses it to decide whether a whole token may be left out, and the module builds the theme file schema twice, once with it `false` (the sparse schema<sup>G17</sup>) and once `true` (the complete schema<sup>G2</sup>). The change passes the same flag down through `_nodeSchema` and `_leafSchema`, for a single token and for each entry of a token scale<sup>G25</sup>, into `_compositeSchema`, which never received it before.

Which schema a theme file meets is decided, unchanged, in `_parseVideoThemeDocument`, and the same way in `videoThemeDocumentSchema` below:

**File: `apps/ava-video-producer/src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.ts`**

```typescript {2-5}
function _parseVideoThemeDocument(value: unknown): VideoThemeDocument {
  const document = SPARSE_DOCUMENT_SCHEMA.parse(value);
  if (document.extends === undefined) {
    COMPLETE_DOCUMENT_SCHEMA.parse(value);
  }
  return document;
}
```

So the result is:

| Input | Schema it meets | A text role with only `lineHeight` |
| --- | --- | --- |
| A theme that names `extends` | Sparse schema<sup>G17</sup> | Accepted |
| A theme without `extends` (today only `classic`) | Sparse schema<sup>G17</sup>, then complete schema<sup>G2</sup> | Refused at the role<sup>G19</sup>'s path, `other.video.semantic.text.graphic.body` |
| An item override<sup>G8</sup> inside any theme | `videoThemePatchSchema`, built sparse<sup>G16</sup> | Accepted |
| An unsaved draft<sup>G6</sup> (editor storage, draft previews, film player<sup>G7</sup> messages) | `videoThemePatchSchema` | Accepted |

A parse error names the role<sup>G19</sup>'s path in the file, which starts with `other.video.semantic`, the key every semantic token<sup>G14</sup> sits under. The resolver<sup>G13</sup>'s messages in §5 use the shorter token path<sup>G23</sup>, such as `text.graphic.body.family`.

Theme files written before this change still parse: a role<sup>G19</sup> that states all its fields meets either schema, so no stored theme or draft<sup>G6</sup> needs converting.

`videoThemeDocumentSchema` is the theme-file schema in a form that can be nested inside a larger schema, and the film player's<sup>G7</sup> message schema nests it. It applies the same two-schema rule in a `superRefine`. Two tests in `VideoThemeSchemas.test.ts` check that a theme without `extends` whose body role<sup>G19</sup> states only `family` is refused, once through `parseVideoThemeDocument` and once through `videoThemeDocumentSchema`, so a later edit that let the relaxation reach the complete schema<sup>G2</sup> fails them.

An empty composite<sup>G3</sup>, `{}`, is now valid in a sparse<sup>G16</sup> layer<sup>G9</sup>. When the layer below holds that token as an object, it merges as nothing, so the theme resolves<sup>G13</sup> as if the key were absent. Over a token reference<sup>G24</sup> it replaces the reference like any partial composite, and resolving reports every required field missing (§5.2).

### 4.2 Every multi-field token kind, such as a camera preset, may be stated in part, not only text roles

Six composite<sup>G3</sup> kinds have required fields: text roles<sup>G19</sup> (`typeStyle`), `paint`, `elevation`, `sketchProfile`, `cameraPreset` and `range`. The relaxation applies to all of them, because the merge in §5 combines every composite field by field and the resolver<sup>G13</sup>'s completeness check covers every kind. Two tests pin one other kind: a theme that extends `classic` may state only `speed` for the camera preset `camera.presets.brisk`, and the same preset over a parent's reference<sup>G24</sup> is refused for its missing `shutter` and `easing` (§5.2).

### 4.3 The JSON Schema the showcase serves to theme generators no longer marks any field of a multi-field token as required

The showcase<sup>G15</sup> serves `GET /api/themes/schema.json` to theme generators<sup>G20</sup>: tools or AI agents that write a theme file for a design, such as the `/impeccable` design skill in `.agents/skills/impeccable/`. `_makeJsonSchema` serialises the sparse<sup>G16</sup> document schema, so every composite<sup>G3</sup> object in it now lists no required fields. That is intended: a generator writing a theme that extends `classic` should not be told to restate four fields. The served JSON Schema does not express "required only when `extends` is absent", so the docstring of `_makeJsonSchema` and step 2 of the `/impeccable` section in `apps/ava-video-producer/docs/video-theme.md` state that rule in words. A generator that writes a theme without `extends` and an incomplete role<sup>G19</sup> learns of it from the store's 400 response, which names the role.

## 5. A theme whose merged text role still lacks a required field is refused before anything is drawn with it

This strand answers the main risk of relaxing the schema: that a text role<sup>G19</sup> missing a required field could now reach a renderer. It adds no code. The resolver<sup>G13</sup> already refused such a role, but before §4 no parsed theme could produce one. It is now the only check that a theme which extends another still states every required field once its layers<sup>G9</sup> are merged.

### 5.1 Resolving a theme reports each missing required field at its own token path, such as `text.graphic.body.size`

Every consumer resolves<sup>G13</sup> a theme before drawing with it: the theme store<sup>G22</sup> before it writes a file, the server before each render, the editor for each preview, and the film player<sup>G7</sup> for a posted theme. Resolving merges the layers<sup>G9</sup> and then builds each composite token<sup>G3</sup> from its merged fields:

**File: `apps/ava-video-producer/src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedTokenTiersFromMergedTheme/makeResolvedTokenTiersFromMergedTheme.ts`**

```typescript {14-17}
function _buildCompositeFromFields({
  context,
  kind,
  raw,
  path,
  stack,
}: Readonly<BuildCompositeFromFieldsParameters>): unknown {
  ...
  const spec = COMPOSITE_TOKEN_FIELDS[kind];
  const required = new Set<string>(spec.required);
  const fields: Readonly<Record<string, FieldSpec>> = spec.fields;
  const resolved = makeObjectFromEntries(
    Object.entries(fields).flatMap(([name, field]) => {
      if (raw[name] === undefined) {
        if (required.has(name)) {
          context.issues.push({ path: `${path}.${name}`, message: "Missing" });
        }
        return [];
      }
      ...
```

`makeResolvedVideoThemeFromLibrary` throws one `VideoThemeError` carrying every collected issue after `makeResolvedTokenTiersFromMergedTheme` has resolved<sup>G13</sup> every token, so the caller gets all missing fields at once rather than the first. Before that throw, two functions turn a composite<sup>G3</sup>'s resolved fields into the value renderers read: `finishTypeStyleFromFields` for a text role<sup>G19</sup> and `ResolvedShadowScaling.finishElevation` for an elevation. Each returns `undefined` instead of throwing when a field it needs is absent (`family` for a text role, `shadow` or `color` for an elevation), so a missing field is reported and never crashes the resolve.

### 5.2 A merged text role can lack a field only when a theme, item override or draft states part of a role that a lower layer set to a reference to another role

`classic` names no `extends`, so the complete schema<sup>G2</sup> keeps every composite<sup>G3</sup> in it whole. A merged composite can therefore lack a field only when a layer<sup>G9</sup> above replaces a complete one with something smaller, and the merge rule allows exactly one such case:

**File: `apps/ava-video-producer/src/videoTheme/mergeVideoThemeLayers/mergeVideoThemePatches/mergeVideoThemePatches.ts`**

```typescript {15-20}
function _mergeTwoLayers({
  base,
  patch,
}: Readonly<{
  base: Record<string, unknown>;
  patch: Record<string, unknown>;
}>): Record<string, unknown> {
  return {
    ...base,
    ...Object.fromEntries(
      Object.entries(patch).map(([key, value]) => {
        const baseValue = base[key];
        return [
          key,
          _isPlainObject(value) && _isPlainObject(baseValue)
            ? _mergeTwoLayers({
                base: baseValue,
                patch: value,
              })
            : value,
        ];
      }),
    ),
  };
}
```

When both the lower and the upper value are objects, their fields merge, so a role<sup>G19</sup> that states only `lineHeight` keeps the parent's `family`, `size`, `weight` and `color`. When the lower value is a token reference<sup>G24</sup>, a string such as `"$text.graphic.heading"` that makes a role reuse another role, the upper object replaces it whole and nothing is inherited. A worked case, pinned by tests in `makeResolvedVideoThemeFromLibrary.test.ts` and in `createThemeStore.test.ts`, which names the parent `warm` and the child `loose`:

| Layer | `text.graphic.body` |
| --- | --- |
| `classic` | `{ family, size, weight, color }` |
| Parent theme `linked`, extends `classic` | `"$text.graphic.heading"` |
| Child theme `child`, extends `linked` | `{ lineHeight: "$lineHeights.lg" }` |
| Merged | `{ lineHeight: "$lineHeights.lg" }` |
| Resolving<sup>G13</sup> `child` | `VideoThemeError`: `Missing` at `text.graphic.body.family`, `.size`, `.weight`, `.color` |
| Saving `child` through the theme store<sup>G22</sup> | 400 "The theme has token errors", with the same four paths |

The same child placed directly over `classic`, with no reference<sup>G24</sup> in between, resolves<sup>G13</sup> to `classic`'s body role<sup>G19</sup> with `lineHeight` 1.35, which another test pins.

### 5.3 An incomplete text role is now refused when the theme is resolved, not when its file is parsed

Before this change, the child above was refused while parsing, with one union error at the role<sup>G19</sup>'s path (`other.video.semantic.text.graphic.body`, "Invalid input"). Now it parses and is refused while resolving<sup>G13</sup>, with one `Missing` issue per absent field. Every entry point resolves before use, so no incomplete role reaches a renderer either way, and the new messages name the field.

The theme store<sup>G22</sup> resolves<sup>G13</sup> the theme being saved and each of its item overrides<sup>G8</sup>, never the custom themes<sup>G5</sup> that extend it. So if a parent theme is later saved with a text role<sup>G19</sup> set to a reference<sup>G24</sup>, a child theme that states only part of that role is refused the next time the child is resolved: for a preview, a render or its own save.

## 6. Themes the editor saves still parse and match the preview when a text role is stated in part, with no editor code changes

This strand checks the theme editor's side of the change: whether a theme it saves still parses and still resolves<sup>G13</sup> to the role<sup>G19</sup> its preview showed, now that a text role may be stated in part. The editor's save code, including **Save as new theme**, was read in full, and none of it changes. Three new tests in `ThemeDrafts.saving.test.ts` pin the behaviour below. One checks that a role the draft<sup>G6</sup> does not touch is saved as the file states it (§6.2). The other two check that the saved file parses and that resolving it gives the role the preview showed (§6.1, §6.3). A new test in `createThemeStore.test.ts` also shows the theme store<sup>G22</sup> accepts a custom theme<sup>G5</sup> whose body role states only `lineHeight`, and reads it back unchanged.

### 6.1 Editing one field of a text role saves every field of that role, inherited ones included

This section shows where a text role<sup>G19</sup> is edited and what saving an edit writes. The theme editor opens from the Motion Atlas<sup>G11</sup>: each item's card has an **Explore** button that opens the item, and the item's **Design tokens** tab holds the editor.

![The Motion Atlas page with Inter Studio selected, showing the Avandar / Motion Atlas header, the Motions tab, the collection list on the left, and the first motion card, Connected entities, with its Explore link at the bottom of the card](2026-12-10_font-system-m11-studio-themes-assets/motion-atlas.png)

> *The Motion Atlas<sup>G11</sup>, where every editor session starts from an item's card.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The **Motion Atlas<sup>G11</sup>** page, named in its header. |
> | **B** | One item's card, here the **Connected entities** motion. |
> | **C** | **Explore**, which opens the item. Clicking the card's preview does the same. |

The editor lists each token as a row, and shows a text role<sup>G19</sup> as one group of field controls built from the merged theme<sup>G10</sup> rather than the file:

![The Design tokens panel of a Motion Atlas item with Inter Studio (built-in) selected, the search field holding Graphic body, the Styles tab selected, the Type group expanded, and the Graphic body text role at the top of it](2026-12-10_font-system-m11-studio-themes-assets/design-tokens-panel-2.png)

> *Where the theme editor shows a text role<sup>G19</sup>: Inter Studio is selected and the list is narrowed to that one role.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The **Design tokens** tab, which holds the theme editor. |
> | **B** | **Save as new theme**, the only save offered for a built-in theme<sup>G1</sup>. |
> | **C** | The search field, here narrowing the list to `text.graphic.body`. |
> | **D** | The **Styles** tab, which lists semantic tokens<sup>G14</sup> such as text roles<sup>G19</sup>. |
> | **E** | The **Type** group, which holds the text roles<sup>G19</sup>. |
> | **F** | The **Graphic body** text role<sup>G19</sup>, `text.graphic.body`. |

Under `inter-studio`, whose file now states only `family` for `text.graphic.body`, that group shows every field with the value it inherits:

![The Graphic body field group with Inter Studio selected. Font reads Font face primary · Inter, Size reads Font size 2xl · 20 px, and Weight reads Font weight regular · 400](2026-12-10_font-system-m11-studio-themes-assets/graphic-body-inter-studio-2.png)

> *The **Graphic body** text role<sup>G19</sup> under Inter Studio. The theme file states only the font. Size and weight show `classic`'s values because the controls read the merged theme<sup>G10</sup>, and so does **Colour**, further down the same group (Text, #edf7f4).*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | **Font**: the one field `inter-studio.theme.json` states for this role<sup>G19</sup>. |
> | **B** | **Size**, inherited from `classic`. |
> | **C** | **Weight**, inherited from `classic`. |

Changing one control (`CompositeField`), or the code behind the editor's suggested font fixes (`setCompositeFieldOnRolesInDraft`), writes the merged role<sup>G19</sup> plus the change into the draft<sup>G6</sup>. A draft therefore always holds complete roles. Saving copies each drafted token into the file whole (`applyPatchToTheme`), as the existing test "saving replaces a composite token<sup>G3</sup> instead of merging its fields" already pinned. The saved role passes either schema. Because every field, inherited ones included, is now written in the file, a later change to that role in the parent theme no longer reaches it. §8 records why that is left as it is.

### 6.2 A text role the draft does not touch is saved exactly as the theme file states it

`ThemeDrafts.toSavedDocument`, and `ThemeDrafts.makeNewDocumentFromBase` when the base is a custom theme<sup>G5</sup>, start from the file and overwrite only drafted<sup>G6</sup> tokens. A custom theme whose body role<sup>G19</sup> states only `lineHeight`, saved after an unrelated accent edit, still states only `lineHeight` for that role. Before §4 that saved file would have failed to parse.

### 6.3 Save as new theme from a Studio theme writes a file that extends it and holds only the edited tokens

**Save as new theme** from a built-in theme<sup>G1</sup> writes a new file that names the built-in in `extends` and holds only the draft's<sup>G6</sup> tokens. From `inter-studio` after a size edit to the body role<sup>G19</sup>, the new file holds one complete body role (the merged role with the new size) and inherits everything else through `inter-studio`. The test for this case resolves<sup>G13</sup> the new file and compares it with the preview's role.

### 6.4 Anyone with unsaved edits to a Studio theme sees the "This theme changed on disk" notice once after updating

The editor stores each unsaved draft<sup>G6</sup> in the browser with the hash of the theme file text it was made against, built-in files included. The trim in §7 changes both Studio files' text, so a viewer who had unsaved edits to `figtree-studio` or `inter-studio` before the update sees the existing notice when they next open the editor:

![The yellow notice titled This theme changed on disk, explaining that the theme file changed after editing started, with the buttons Keep my edits, Discard my edits and Reload from file](2026-12-10_font-system-m11-studio-themes-assets/changed-on-disk-notice.png)

> *The notice, reproduced by storing an `inter-studio` draft<sup>G6</sup> against a file hash that no longer matches. **Keep my edits** is safe after this branch, because the theme the edits apply to resolves<sup>G13</sup> exactly as before (§7.3).*

The stored draft<sup>G6</sup> still parses and previews the same.

## 7. The two Studio theme files now state only the text role fields that differ from `classic`

This strand is the data change that §4 makes possible. It explains how the two files were trimmed, why the trimmed files resolve<sup>G13</sup> exactly as the old ones did, how that was measured, and the test that keeps them trimmed.

### 7.1 A field was removed from a Studio theme only when the layers beneath already gave it the same value as written

The trim was done once, by a script kept outside the repository, under one rule: drop a field from a layer<sup>G9</sup> when its raw value<sup>G12</sup> (the token reference<sup>G24</sup> as written, not the value it resolves<sup>G13</sup> to) deep-equals the raw value of the same field in the merge of every layer below, and that lower composite<sup>G3</sup> is an object. For a theme's own text roles<sup>G19</sup> the layers below are `classic`. For an item override<sup>G8</sup> they are `classic` and then the theme itself.

Two worked cases from `inter-studio`, one of each kind:

| Field | Old `inter-studio` `text.graphic.pill` | `classic` `text.graphic.pill` | Kept |
| --- | --- | --- | --- |
| `family` | `$atomic.fontFamily.code` | `$atomic.fontFamily.courier` | Yes |
| `size` | `$fontSizes.2xs` | `$fontSizes.2xs` | No |
| `weight` | `$atomic.fontWeight.regular` | `$atomic.fontWeight.regular` | No |
| `lineHeight` | `$lineHeights.lg` | not set | Yes |
| `numeric` | `tabular-nums` | not set | Yes |
| `color` | `$color.textMuted` | `$color.textMuted` | No |

| Field | Old override for `publication-snapshot-slice`, `text.graphic.data` | `classic` then `inter-studio`, merged | Kept |
| --- | --- | --- | --- |
| `family` | `$atomic.fontFamily.compact` | `$atomic.fontFamily.primary` | Yes |
| `size` | `$fontSizes.3xs` | `$fontSizes.3xs` | No |
| `weight` | `$atomic.fontWeight.regular` | `$atomic.fontWeight.regular` | No |
| `lineHeight` | `$lineHeights.md` | `$lineHeights.md` (from `classic`) | No |
| `numeric` | `tabular-nums` | `tabular-nums` (from `inter-studio`) | No |
| `color` | `$color.text` | `$color.text` | No |

The second table shows why an override<sup>G8</sup> is compared with the theme layer<sup>G9</sup> and not with `classic` alone: its `numeric` field equals `inter-studio`'s value, not `classic`'s, and comparing with `classic` would have kept it.

The trim kept the same fields in both themes. In each, every one of the 49 text roles<sup>G19</sup> keeps its `family`, because the Studio themes<sup>G18</sup> route every role to `atomic.fontFamily.primary` or `atomic.fontFamily.code` where `classic` names Arial, Courier, Figtree or the system monospace face. Eight roles in each theme also keep `numeric: "tabular-nums"`, and 17 keep a `lineHeight` that the curated faces<sup>G4</sup> need. Every `size`, `weight`, `color`, `letterSpacing` and `alpha`, and 8 of the 25 line heights, were equal to `classic` and were dropped from each. Each of `inter-studio`'s four overrides keeps one field: three letter-spacing adjustments and the compact font for `publication-snapshot-slice`. `figtree-studio.theme.json` went from 374 to 208 lines and `inter-studio.theme.json` from 458 to 274.

### 7.2 Removing a field that the layers beneath already give cannot change the resolved theme

The argument has two steps, and a reader can check both against §5.2's merge excerpt.

1. **The merged theme<sup>G10</sup> is unchanged.** Take a lower merged composite<sup>G3</sup> `L` (an object) and an upper layer's<sup>G9</sup> composite `U` that states field `f` with a raw value<sup>G12</sup> equal to `L.f`. Merging gives `{ ...L, ...U }` field by field, so `f` takes `U.f`, which equals `L.f`. Merging `U` without `f` gives `f` from `L`, the same value. Every other field is untouched by the removal. When no field is left, the role<sup>G19</sup> would be dropped whole and the merge would give `L`. No role reached that case. When `L` is a reference<sup>G24</sup> instead of an object, the merge would replace it whole and removing a field would change the result, which is why the rule requires an object below. No `classic` text role is a reference, so the case did not arise.
2. **The resolved<sup>G13</sup> theme and theme hash<sup>G21</sup> are unchanged.** `makeResolvedVideoThemeFromLibrary` reads only the merged theme<sup>G10</sup>, the theme file's `label`, and the Mantine theme object it builds from the merged theme. Identical merged themes therefore resolve to identical values and the same theme hash.

The comparison is on raw values<sup>G12</sup> on purpose. Comparing resolved<sup>G13</sup> values would have dropped a field whose reference<sup>G24</sup> differs from `classic`'s but happens to resolve to the same number today, and that role<sup>G19</sup> would then silently stop following the reference the author chose.

### 7.3 Every built-in theme, alone and with each item override, resolved to the same values and theme hash before the change, after the schema change, after the trim, and at the reviewed revision

The proof is a one-off capture, not a committed test. A script resolved<sup>G13</sup> every built-in theme<sup>G1</sup> on its own and with each of its item overrides<sup>G8</sup> applied, 35 combinations in all: `avandar`, `starter` and `figtree-studio` alone, `inter-studio` alone and with each of its 4 overrides, and `classic` alone and with each of its 26 overrides. It wrote each combination's full resolved theme, theme hash<sup>G21</sup> included, to one JSON file. The comparison counts a combination as different when its resolved theme is not deep-equal or its theme hash differs. The milestone spec, `docs/superpowers/specs/2026-12-10-font-system-m11-studio-themes-design.md`, gives the comparison command in its Verification section.

The baseline was recorded at `718834cc8` before any edit. Its SHA-256 is `6885e559b558c2ff465505e2f369f4299c88cc36af1f5ed975b54df2fef71f71`, and the capture script's is `25511bd35cebc2e8fa7c1080c2c01dd623a119e5e7b99c22fc3a29744e2f1cee`.

| Capture | Revision | Compared with the baseline | SHA-256 of the capture |
| --- | --- | --- | --- |
| Start, to show the author's machine reproduces the baseline | `718834cc8` | 35 cases, 0 differ | `6885e559…f71f71` |
| After the schema change | the state committed as `01b932cd1` | 35 cases, 0 differ | `6885e559…f71f71` |
| After the trim | the state committed as `03855c477` | 35 cases, 0 differ | `6885e559…f71f71` |
| The reviewed revision | `0a04a5f0d` | 35 cases, 0 differ | `6885e559…f71f71` |

All four capture files are byte-identical to the baseline. The resolved<sup>G13</sup> hashes they share include `classic` `1ea33c3c0e01f50cbd6d98622839`, `figtree-studio` `0ed39ae9e429cd1f1aa01919648e`, `inter-studio` `1463821c8a77df0b83753e004c19`, and the `inter-studio` overrides `word-reveal` `1f85695b6669ec12e472666b97a6`, `status-cycle` `010d2c348c225616bf0d8986dcb0`, `sealed-handoff` `11a58281223a28070301534dfb8e` and `publication-snapshot-slice` `0d92fbb76c31721254cc10062d6e`.

Because every resolved<sup>G13</sup> combination is identical, `classic` included, nothing a renderer reads from a theme changed. That is why the branch did not run `pnpm theme:parity compare`, which detects any pixel change under `classic`, or `apps/ava-video-producer/scripts/textFit/comparePaintMeasured.mts`, which checks the text fit of the stock presets named in its `PRESETS` variable under `classic` and both Studio themes<sup>G18</sup> against recorded baselines.

The schema change had to land before the trim. The built-in library parses all five built-in files when its module loads, and the trimmed files fail the old schema, so a trim without §4 would have failed every test that imports the built-in library.

### 7.4 A test fails when a Studio theme sets a text role's size, weight or colour itself instead of taking `classic`'s

`studioThemesFollowClassic.integration.test.ts` is the durable guard. It builds a library in which every `classic` text role's<sup>G19</sup> size, weight and colour moves to another valid reference<sup>G24</sup>, then checks that each Studio role's resolved<sup>G13</sup> `fontSize`, `fontWeight` and `color` equal `classic`'s, both in the normal library and in the moved one.

**File: `apps/ava-video-producer/src/videoTheme/__tests__/studioThemesFollowClassic.integration.test.ts`**

```typescript
// Two valid references per field. A moved role takes the one it does not
// hold, so every role moves and stays valid.
const FIELD_MOVES = [
  ["size", "$fontSizes.md", "$fontSizes.lg"],
  ["weight", "$atomic.fontWeight.medium", "$atomic.fontWeight.semibold"],
  ["color", "$color.accent", "$color.highlight"],
] as const;
```

Each comparison catches a restated value that the other misses. Suppose `figtree-studio` restated its body weight as `$atomic.fontWeight.medium`:

| Library | `classic` body weight | `figtree-studio` body weight | Result |
| --- | --- | --- | --- |
| Normal | regular (400) | medium (500) | Fails |
| Moved | medium (500), since it held regular | medium (500) | Passes |

A restated value equal to the one the move picks passes the moved check, and only the normal check catches it. A restated value equal to `classic`'s current one passes the normal check, and only the moved check catches it. Together they fail for any restated size, weight or colour. An earlier version of the test compared only against the moved library and passed with such a pinned weight. This branch's code review caught it, and the fix added the normal comparison.

The guard leaves out `family`, `lineHeight` and `numeric`, which the Studio themes<sup>G18</sup> state on purpose where they differ from `classic`. So it does not check the 8 line heights each Studio theme now takes from `classic`, nor `letterSpacing` or `alpha`, which the trim dropped as well. §9 lists that.

## 8. Decisions

- **Every multi-field token<sup>G3</sup> kind, not only text roles<sup>G19</sup>, may be stated in part by a theme that extends another.** A text-role exception was the alternative. The merge and the resolver<sup>G13</sup>'s `Missing` check are already per field for every kind, so one rule is simpler to state and document. Evidence that would reverse it: a composite kind whose resolver needs all fields present together, which none has today.
- **Whether a field of a multi-field token<sup>G3</sup> may be left out is decided by the schema builder's existing `isComplete` flag, which already decided whether a whole token may be, not by a second schema.** The alternatives were a second composite schema, or changing the required lists in `COMPOSITE_TOKEN_FIELDS`, which the resolver<sup>G13</sup> still reads and which belong to the token catalog. Nothing would reverse this short of the catalog changing what "required" means.
- **No new completeness check was added: the existing check that runs when a theme is resolved<sup>G13</sup> refuses a merged text role<sup>G19</sup> that lacks a required field.** The alternative was a second check after merging. §5.1 traces why the existing one already reports every missing field without crashing. A function that throws on a missing field before the issues are collected would reverse it.
- **The theme editor still saves every field of a text role<sup>G19</sup> the user edits, not only the changed one.** The alternatives were saving only the edited field, or pruning fields equal to the layers<sup>G9</sup> below at save time. Either would change the meaning of existing editor behaviour on `develop`: resetting one edited token, counting a draft's<sup>G6</sup> changed tokens, and the pinned rule that saving replaces a composite token<sup>G3</sup> whole. The cost is that a later change to that role in the parent theme no longer reaches a role edited in the editor. Evidence that users expect an edited Studio-based theme to keep taking later `classic` changes would reverse it. It is recorded as a follow-up candidate.
- **A text role<sup>G19</sup> field was removed from a Studio theme<sup>G18</sup> only when the layers<sup>G9</sup> beneath gave the same reference<sup>G24</sup> as written, and an item override<sup>G8</sup> was compared with its theme as well as `classic`.** Comparing resolved<sup>G13</sup> values, or comparing everything against `classic` alone, were the alternatives. §7.1 and §7.2 show what each would get wrong. It would be reversed if the Studio themes were meant to be as small as possible even where that changes which token a role follows.
- **That nothing renders differently is shown by a one-off comparison of resolved<sup>G13</sup> themes plus a test, not by a committed snapshot.** A committed snapshot of resolved themes or hashes was the alternative. It would fail on every legitimate theme or resolver change and restates data rather than behaviour, while the test in §7.4 fails exactly when a Studio theme<sup>G18</sup> freezes a `classic` size, weight or colour. Further edits to the Studio files that each need the same proof would argue for committing the comparison as a script.
- **The JSON Schema the showcase<sup>G15</sup> serves to theme generators<sup>G20</sup> marks no field of a multi-field token<sup>G3</sup> as required.** Keeping the required lists would tell generators to restate fields again. A sentence in `apps/ava-video-producer/docs/video-theme.md` states the rule the served JSON Schema does not express. Generators that often write a theme without `extends` and miss a required field would argue for adding conditional required lists (`if` and `then`) to the served schema.
- **A theme that extends another may state a multi-field token<sup>G3</sup> as an empty object, `{}`, which changes nothing when the layer<sup>G9</sup> below holds that token as an object.** Refusing it would add a schema rule with nothing to protect: over an object it merges as nothing, and over a reference<sup>G24</sup> it fails to resolve<sup>G13</sup> like any other partial token. An authoring mistake traced to an empty composite would reverse it.

## 9. Deliberately not handled

- `classic`'s values and its 26 overrides, and the `avandar` and `starter` themes, are unchanged.
- The editor still saves an edited role<sup>G19</sup> whole, so a later change to that role in the parent theme no longer reaches it (§6.1).
- The theme store<sup>G22</sup> does not re-check custom themes<sup>G5</sup> that extend the theme being saved (§5.3).
- No `reason` code, the optional field the resolver<sup>G13</sup> sets on a font capability issue, was added for a missing field. The editor's guidance for a setting that cannot be used still chooses its advice from the issue's token path<sup>G23</sup>.
- The guard in §7.4 does not check `letterSpacing`, `alpha`, or the line heights the Studio themes<sup>G18</sup> take from `classic`. A Studio theme that restated one of them would pass it.
- A storyboard render checks that its preview was made from the same files, built-in theme<sup>G1</sup> files included, so a preview made before the trim must be made again before rendering, as after any source edit.

## 10. Open questions

1. Is accepting an empty composite<sup>G3</sup>, `{}`, in a theme that extends another acceptable, or should the schema refuse it as a likely authoring mistake?
2. Should the guard in §7.4 also cover `letterSpacing`, `alpha`, and the line heights the Studio themes<sup>G18</sup> take from `classic`? Unlike size, weight and colour, many `classic` roles leave these unset, so the test would need a different move for them, such as setting a value where `classic` has none.
3. Is the editor saving an edited role<sup>G19</sup> whole (§6.1) the behaviour wanted for themes made from a Studio theme<sup>G18</sup>, or should a follow-up make it save only the changed fields?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. From a checkout of this branch, install dependencies from the repository root. Use Node 24, which the repository pins in `.nvmrc` and in the root `package.json`'s `engines`. No database is needed.

   ```sh
   pnpm install
   ```

2. From `apps/ava-video-producer`, run each focused test file alone and confirm every test passes:

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/VideoThemeSchemas/VideoThemeSchemas.test.ts
   ```

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary.test.ts
   ```

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test scripts/showcase/createThemeStore/createThemeStore.test.ts
   ```

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoThemeEditor/ThemeDrafts/__tests__/ThemeDrafts.saving.test.ts
   ```

   ```sh
   node --import tsx --import ./scripts/yaml/registerYaml.ts --test src/videoTheme/__tests__/studioThemesFollowClassic.integration.test.ts
   ```

3. Open `apps/ava-video-producer/themes/inter-studio.theme.json`. Every text role<sup>G19</sup> states `family`, plus `lineHeight` and `numeric` only where the role needs them, and each of the four `overrides` entries states one field.
4. Check that the guard catches a restated field. In `themes/figtree-studio.theme.json`, add `"weight": "$atomic.fontWeight.medium"` to the `text.graphic.body` role<sup>G19</sup> under `other.video.semantic`, rerun the `studioThemesFollowClassic` command from step 2, and confirm it fails naming `figtree-studio text.graphic.body.fontWeight`. Revert the edit.
5. Start the showcase<sup>G15</sup> on a free port. It needs the Remotion licence that `apps/ava-video-producer/AGENTS.md` describes, and stops with a message if it is missing.

   ```sh
   pnpm showcase --port 4195
   ```

6. Open `http://localhost:4195/motion.html?theme=inter-studio`, click any motion card's **Explore** button, and open the **Design tokens** tab. In the search field, type:

   > Graphic body

   On the **Styles** tab, expand **Type**. Confirm the **Graphic body** group shows **Font** as Inter, and **Size**, **Weight** and **Colour** with values (they come from `classic`).
7. In the **Graphic body** group, change **Size**, click **Save as new theme**, and name it:

   > Inter larger

   Confirm `themes/inter-larger.theme.json` exists, names `"extends": "inter-studio"`, and states the whole body role<sup>G19</sup> with the new size. Reload with `?theme=inter-larger` and confirm the preview matches what you saw before saving. Delete the file afterwards.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Built-in theme | A theme shipped in the producer's `themes/` folder: `classic`, `avandar`, `starter`, `figtree-studio` or `inter-studio`. The editor cannot change one in place, so it saves edits as a new theme that extends it. |
| **G2** Complete schema | The stricter of the two checks for a theme file: every token, and every required field of each composite token<sup>G3</sup>, must be present. Only a theme that names no `extends`, which today means `classic`, has to pass it. |
| **G3** Composite token (composite, multi-field token) | A token made of several fields set separately, such as a text role<sup>G19</sup> (font, size, weight, colour and more) or a camera preset (speed, shutter, easing). Each kind has fields it requires and fields it may leave out. |
| **G4** Curated font (curated faces) | One of the fonts the producer ships its own font files for and has checked for use in motion graphics: Figtree Studio, Inter and JetBrains Mono. `classic` uses older fonts such as Arial and Courier. |
| **G5** Custom theme | A theme a user saved from the theme editor, or wrote into `themes/` by hand, rather than one shipped with the producer. Unlike a built-in theme<sup>G1</sup>, it can be saved over in place. |
| **G6** Draft (unsaved draft) | Edits made in the theme editor and not yet saved, kept in the browser's local storage. Every preview shows the theme with its draft applied, and saving writes the draft into a theme file. |
| **G7** Film player | The video player on the Motion Atlas<sup>G11</sup> and gallery pages, which runs in its own frame. The page sends it the theme to play with, unsaved draft<sup>G6</sup> edits included, as a browser message. |
| **G8** Item override (override) | Settings a theme applies to one Motion Atlas<sup>G11</sup> item only, such as tighter letter spacing for the `word-reveal` motion. They sit in the theme file's `overrides` under the item's id, and a theme that extends this one does not inherit them. |
| **G9** Layer | One of the sources merged, lowest first, to make the theme an item is drawn with: `classic`, each theme in the `extends` chain, the theme itself, the theme's override<sup>G8</sup> for that item, then any unsaved draft<sup>G6</sup>. A higher layer's value wins. |
| **G10** Merged theme | The single set of token values that merging a theme's layers<sup>G9</sup> produces, before any token reference<sup>G24</sup> is followed. It is what resolving<sup>G13</sup> reads. |
| **G11** Motion Atlas | The showcase<sup>G15</sup> page that lists every motion, composition, sample film and helper, each with a live preview. Opening an item shows its **Design tokens** tab, where the theme editor lives. |
| **G12** Raw value | A field's value as written in the theme file, such as the reference<sup>G24</sup> `$fontSizes.2xs`, before resolving<sup>G13</sup> replaces it with the concrete value it points to. |
| **G13** Resolve (resolver, resolving) | To turn a merged theme<sup>G10</sup> into the concrete values renderers draw with, by following every token reference<sup>G24</sup>, in `makeResolvedVideoThemeFromLibrary` (the resolver). It refuses a theme with a missing or invalid value by throwing a `VideoThemeError` that lists each problem's token path<sup>G23</sup>. |
| **G14** Semantic token | A theme token named for what it is used for, such as the accent colour `color.accent` or the text role<sup>G19</sup> `text.graphic.body`, rather than a base value such as a font size step. |
| **G15** Showcase | The local web app that `pnpm showcase` starts. It serves the Motion Atlas<sup>G11</sup> and gallery pages, renders exports, and stores themes through its `/api/themes` routes. |
| **G16** Sparse | Said of a theme, item override<sup>G8</sup> or draft<sup>G6</sup> that states only some tokens, or only some fields of a composite token<sup>G3</sup>, and takes the rest from the layers<sup>G9</sup> beneath. |
| **G17** Sparse schema | The looser of the two checks for a theme file, which lets any token or field be left out. Every theme file must pass it, and item overrides<sup>G8</sup> and drafts<sup>G6</sup> follow the same rules. |
| **G18** Studio theme | Either of the two built-in demonstration themes, `figtree-studio` and `inter-studio`, which extend `classic` and draw all text in curated fonts<sup>G4</sup> while keeping `classic`'s sizes, weights and colours. |
| **G19** Text role (role) | A token that sets how one kind of on-screen text looks, such as `text.graphic.body` for body text drawn on a graphic. It has four required fields (`family`, `size`, `weight`, `color`) and nine optional ones such as `lineHeight`, and the code calls the kind `typeStyle`. |
| **G20** Theme generator (generator) | A tool or AI agent that writes a theme file for a design, such as the `/impeccable` design skill in `.agents/skills/impeccable/`. It learns what a theme may contain from the JSON Schema the showcase<sup>G15</sup> serves. |
| **G21** Theme hash | A hash of a resolved<sup>G13</sup> theme's values, recorded with every preview, render and export, that changes whenever any resolved value does. It is not the hash of the theme file's text, which the editor stores with a draft<sup>G6</sup>. |
| **G22** Theme store | The part of the showcase<sup>G15</sup> server that reads and writes custom theme<sup>G5</sup> files in `themes/` for the `/api/themes` routes. Before each write it parses and resolves<sup>G13</sup> the theme, and answers 400 with each problem's path if either step fails. |
| **G23** Token path | A token's dotted name, such as `text.graphic.body`, or `text.graphic.body.size` for one of its fields. The resolver<sup>G13</sup> reports problems by token path, while a parse error names the path in the file, which adds the `other.video.semantic` prefix every semantic token<sup>G14</sup> sits under. |
| **G24** Token reference (reference) | A string starting with `$` that makes a token take another token's value, such as `"$fontSizes.lg"` or `"$text.graphic.heading"`. Resolving<sup>G13</sup> follows it to a concrete value. |
| **G25** Token scale | A token whose entries the theme names freely, all of one kind, such as the font size steps `fontSizes.md` and `fontSizes.lg`. A theme may add entries to a scale. |

</small>
