# Worldwide public-place address search

<small>Prepared December 21, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>95</td><td>Insertions (+)</td><td>10,255</td></tr>
> <tr><td>Added</td><td>42</td><td>Deletions (-)</td><td>1,128</td></tr>
> <tr><td>Deleted</td><td>4</td><td>Net change</td><td>+9,127</td></tr>
> </table>

</small>

## 1. Purpose

Someone adding a public place in Lima from a New York map could receive partial matches while typing, or a timeout despite an automatic retry. Same-address results displayed only their label, obscuring different points. Users needed to search for the complete address and compare locations before saving.

This change:

- Searches complete addresses worldwide on request, with translated feedback (§4).
- Preserves typed failures and bounds network waiting on web and desktop (§5).
- Distinguishes building candidates from approximate matches and preserves genuinely distinct points (§6).
- Allows comparison of numbered pins before a place is selected and saved (§7).

## 2. Background technical context

```text
├── shared/ServerApiClient/createServerApiClient.ts
├── src/views/GisApp/places/ (changed)
├── src/views/GisApp/MapCanvas/useMapViewSync/
└── supabase/functions/_shared/MiniServer/
```

<small>

| Unit | What it is |
| --- | --- |
| `createServerApiClient` | Selects web or desktop clients for server requests. |
| `places` | Owns place drafts<sup>G4</sup> and saves to the selected dataset. |
| `useMapViewSync` | Synchronizes camera movements with the saved map view. |
| `MiniServer` | Validates requests and serves the edge function route. |

</small>

## 3. Shape of the solution

Address search is an interaction within **Add a place**. The location step accepts a result through the same place-draft controller that handles map clicks and typed coordinates. The search itself has an independent transient lifecycle.

```mermaid
flowchart TD
    A["Place location step"] --> B["Address search field"]
    B <-->|"Get map preference / preview candidate"| C["Place tool controller"]
    B <-->|"POST request / candidates or error"| D["Browser or desktop server API"]
    D <-->|"Authenticated request / HTTP response"| E["Geocode edge route"]
    E <-->|"Validated input / normalized candidates"| F["Geoapify provider adapter"]
    B -->|"Choose coordinate and label"| G["Place draft"]
    G -->|"Save"| H["Existing places dataset actions"]
```

> *Only choosing a candidate passes its label and coordinates to the draft. Preview<sup>G6</sup> uses the controller's map operation, and Save persists the place through the existing dataset actions.*

The geocoder contract separates request building, network attempt policy and candidate normalization. The edge function still exposes the authenticated `POST geocode/search` endpoint. The client and provider share a request and result type.

## 4. An explicit address search captures the text, language and map preference

### 4.1 A visible dataset feature lets the map bounds prefer nearby results

For each submitted address, the map can supply a geographic preference without excluding distant results. `getAddressSearchBias` checks whether the current MapLibre view contains rendered features from visible, ready dataset layers. It derives eligible source IDs from `MapLayerIds.toSourceId`, resolves the live style layers, tests an actual rendered feature in those layers and validates finite, ordered WGS 84 bounds. It verifies the map and style layers are still current before returning. An empty map, an annotation-only map, unavailable style, degenerate bounds or a caught map error leaves the rectangle absent. The query forwards only the rectangle, never dataset rows.

**File: `supabase/functions/geocode/createGeoapifyGeocoder/buildGeoapifySearchParams.ts`**

```typescript {6,9,12-14}
export function buildGeoapifySearchParams(
  input: Readonly<GeocodeSearchInput>,
): URLSearchParams {
  ...
  const params = new URLSearchParams({
    text: text.trim(),
    limit: String(MAX_CANDIDATES),
    format: "json",
    bias: "countrycode:none",
  });
  ...
  if (biasBox && _isValidBiasBox(biasBox)) {
    const { west, south, east, north } = biasBox;
    params.set("bias", `rect:${west},${south},${east},${north}`);
  }
  ...
}
```

An input of `Av. La Marina 3392, San Miguel, Lima` submitted on an empty New York map becomes complete trimmed provider text and `bias=countrycode:none`. If the dataset has a rendered point within a viewport with bounds west -77.2, south -12.2, east -76.9, north -11.9, the request instead includes `bias=rect:-77.2,-12.2,-76.9,-11.9`. Both requests can return candidates worldwide. Language is the primary Lingui locale (for example, `zh` for `zh-Hant`) and requests labels in that language when available, independently of geography. Free text includes any country typed by the user.

### 4.2 The field can discard a request even when the transport cannot cancel it

After submission, the field controls whether a response may update the displayed results. The place location step keys the address field by user, workspace, map and locale. `useAddressSearch` owns the text, current attempt, retry body<sup>G8</sup> and feedback in memory. The input accepts typing during a request. Enter ignores composition and repeated keydown, while the click and keyboard submit functions both check the active request and cooldown<sup>G2</sup> before launching. No lookup runs on typing or reconnect.

```mermaid
stateDiagram-v2
    direction TB
    state "Ready for explicit submission" as Idle
    state "Pending (slow after 5 seconds)" as Pending
    state "Response candidates received on time" as Results
    state "Error, offline or deadline reached" as Failed
    [*] --> Idle
    Idle --> Pending
    Pending --> Results
    Pending --> Failed
```

> *Editing or closing returns the field to its idle state. New Search may follow either settled outcome, and an explicit recoverable retry starts a fresh attempt. The pending and slow states belong to the same attempt. A successful response may contain zero candidates. Invalid input, authentication and permission failures offer no Try again action. Search can be submitted again when allowed by the active request and cooldown<sup>G2</sup>.*

**File: `src/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/useAddressSearch.ts`**

```typescript {7-11}
function _settle({
  session,
  attempt,
  outcome,
  publish,
}: Readonly<Settlement>): void {
  if (session.active?.generation !== attempt.generation) {
    return;
  }
  _clearAttempt(session);
  session.retryBody = _isRecoverable(outcome) ? attempt.body : undefined;
  ...
}
```

Consider search A, an edit to B, then an edit back to A and a new submission. A string comparison alone would let the first request for A appear current. The generation changes even on edits, so only the active request can publish. The same guard prevents late timeouts and old responses from replacing results after retry. `_settleResponse` also checks the absolute deadline to handle a delayed timer. The field's 30-second deadline bounds visible waiting even when the transport hangs.

A new Search trims the current text, enforces 3 to 200 characters and obtains fresh bounds. **Try again** reuses the unchanged failed submission, including its language and bounds, but starts a new attempt. A disconnected search records a retryable offline outcome. Editing or leaving clears the field data and signals cancellation of the current request. The rate-limit deadline can survive the field.

![Spanish result list for La Marina](2026-12-21_worldwide-address-search-assets/la-marina-dialog.png)

> *The Spanish search dialog displays address count, numbered candidates, match precision<sup>G5</sup>, coordinates, a separate map action, and Geoapify/OpenStreetMap credits.*

### 4.3 The provider retry delay survives reopening the place dialog

A rate-limit response disables new searches for a period even when the place dialog is reopened. A 429 failure has a separate deadline held by `AddressSearchCooldownProvider`. Its key is the user/workspace/map tuple, deliberately independent of the field locale. A module-scoped map remembers only deadlines so switching language and remounting the GIS subtree does not bypass the wait. Editing, reopening or changing place-form step cannot shorten the deadline for that scope. Timers run in bounded chunks and recheck absolute monotonic time.

```mermaid
stateDiagram-v2
    direction LR
    state "Available to search" as Idle
    state "Rate-limit wait after HTTP 429" as Waiting
    state "Retry available after deadline" as Ready
    Idle --> Waiting
    Waiting --> Ready
```

> *Editing or reopening during the wait preserves the deadline. Remounting after expiry returns to idle. Waiting disables Search and Try again. A delay from the provider takes precedence, with a five-second fallback when usable delay metadata is absent. Expiry never submits automatically.*

## 5. Failures keep their meaning from the provider to the address field

The interaction needs to distinguish invalid input, expired session, permission failure, rate limiting, timeout and connection failure without exposing addresses or provider error bodies.

### 5.1 The geocode route hides invalid request bodies from error messages

#### The Problem

An invalid address body could throw validation details through MiniServer before the handler ran.

#### The Solution

**File: `supabase/functions/_shared/MiniServer/RouteMethodHelpers.ts`**

```typescript {10-11}
export async function parseBodyParams<Body extends AnyZodType>(
  req: Request,
  bodySchema: Body,
): Promise<z.infer<Body>> {
  try {
    const reqBody = await req.json();
    return bodySchema.parse(reqBody);
  } catch (error) {
    ...
    if (bodySchema.meta()?.privateBody === true) {
      throw new AvaHTTPError("Invalid request body.", BAD_REQUEST);
    }
    ...
  }
}
```

The geocode route marks its body schema private. Malformed JSON and schema validation failures get a safe typed 400 before the provider is called, including wrong language, out-of-range bounds or empty text. The API accepts 1 to 200 trimmed characters for existing callers and optional `lang` from its supported list. In-range but geometrically unusable rectangles are rejected by the parameter builder and become worldwide searches. Other routes keep their established parsing behavior.

### 5.2 Both platform clients carry safe HTTP metadata

The browser adapter uses the Supabase SDK's error response status and the safe `Retry-After` header, cancels discarded error bodies, and converts transport or malformed-success failures into a `GeocodeRequestError`. The established browser 401 refresh remains separate and may send another request after refreshing authentication. A second 401 becomes `SessionExpiredError`.

On desktop, the Bun-main server API handler receives the request over IPC. For geocode it forwards an already encoded string body directly, or serializes an object once. It returns `{ data, status }` even when the HTTP request fails, retaining only numeric delay metadata for 429. The desktop client recreates the same typed error. A webview abort removes its request-specific reply listener. `callIpc` correlates replies by request ID and settles once; an unrelated reply cannot consume the listener. An abort does not send a cancellation message to Bun-main, so provider work can continue until its own deadline.

| Status | Field behavior |
| --- | --- |
| 400 | Check the address, no automatic replay. |
| 401 / 403 | Sign in again or permission guidance. |
| 429 | Wait for the cooldown<sup>G2</sup> and choose when to retry. |
| 504 | Timeout guidance and Try again. |
| 0 / 502 / 503 / other failure | Unavailable guidance and Try again. A browser-reported loss of connectivity produces offline guidance instead. |

The edge translates a valid Retry-After delay or HTTP-date to whole seconds and exposes that header through CORS. Missing or invalid metadata leads to the five-second client fallback. The field has a single visible live status region so the same outcome is announced politely.

The timeout and retry were exercised separately by intercepting the POST with a 504 followed by a successful response.

![Simulated timeout response](2026-12-21_worldwide-address-search-assets/simulated-timeout.png)

> *The translated timeout advice and Try again action appear while manual placement remains available.*

![Simulated successful retry](2026-12-21_worldwide-address-search-assets/simulated-retry.png)

> *An explicit retry restores a result list without another real provider request.*

### 5.3 The edge owns the timeout retry budget

The provider adapter keeps the secret and provider URL on the edge. Each attempt races provider headers and streamed JSON consumption against cancellation or the local deadline. Deadline checks before starting and after a successful response also prevent an overdue success when a timer runs late.

**File: `supabase/functions/geocode/createGeoapifyGeocoder/fetchGeoapifyResults.ts`**

```typescript {6,11-12}
export async function fetchGeoapifyResults(
  options: _FetchOptions,
): Promise<unknown> {
  const attemptOptions = {
    ...options,
    searchDeadline: performance.now() + 2 * REQUEST_TIMEOUT_MS,
  };
  try {
    return await _fetchAttempt(attemptOptions);
  } catch (error) {
    if (error instanceof AvaHTTPError && error.httpCode === GATEWAY_TIMEOUT) {
      return await _fetchAttempt(attemptOptions);
    }
    throw error;
  }
}
```

```mermaid
stateDiagram-v2
    direction TB
    state "Attempt 1 (up to 12 seconds)" as First
    state "Attempt 2 after timeout or HTTP 504" as Second
    state "First attempt body or non-timeout failure" as EndFirst
    state "Second attempt body or typed failure" as EndSecond
    [*] --> First
    First --> EndFirst
    First --> Second
    Second --> EndSecond
```

> *Only a timeout leads to a second attempt with a fresh signal and the original 24-second total deadline. The caller's cancellation signal is checked before either attempt starts.*

If headers arrive at second 2 and the body stalls until second 12, the provider adapter requests cancellation of the reader, and the retry gets a fresh signal under the shared second-24 deadline. If that attempt succeeds at second 16, candidate normalization runs on its body. If it returns 429, the terminal result is 429 with delay metadata. If both expire without caller cancellation, the route returns 504. The client has an independent 30-second limit, so slow network or IPC cannot indefinitely block the interface once its timers or response callbacks run. Remote processing may continue if cancellation does not reach the provider.

Provider counters record outcome, elapsed time, attempts and a histogram of normalized precision<sup>G5</sup>. Field counters record counts of submit, retry and pick on teardown. Diagnostic failures cannot replace the operation's outcome. Data sent to Geoapify includes address text, language and eligible bounds as request URL parameters. The backend attaches the secret there. The Avandar request uses a POST body, and the new diagnostics record aggregate counts without the address or returned points.

## 6. Candidate matching preserves distinct points and explains precision

### 6.1 The provider adapter validates coordinates and describes their precision

The provider adapter emits `GeocodeCandidate` records with the existing label, latitude, longitude and confidence plus optional precision<sup>G5</sup>, address components, source, attribution, opaque provider ID<sup>G7</sup> and level-specific scores. Old clients can read the four original fields. Older replies without the additional information display unknown precision.

The normalizer expects an explicit results array and validates a nonblank label plus finite coordinates within geographic ranges. Invalid entries may be skipped when usable candidates remain. An explicit empty array is a successful miss. A missing array or entirely unusable nonempty array is a provider failure. Optional metadata is parsed independently so a malformed confidence value does not discard a usable point.

Result type establishes the available precision<sup>G5</sup>, limited by a known coarser match type. A combined city/district or country/state match retains an already applicable district or region result, respectively. For example a `building` result marked `match_by_street` receives street precision even with a score of 0.95. An unknown result type remains unknown. Display labels present the resulting level and coordinates. They do not represent a calculated probability of positional correctness.

### 6.2 Candidates merge only when each member of a group agrees

A provider can return duplicates at one coordinate, and a street and house number can also appear at two locations. The adapter groups provider entries only when each new entry is compatible with every entry already in the group, preserving distinct coordinates, conflicting known evidence and differing opaque provider IDs<sup>G7</sup>.

**File: `supabase/functions/geocode/createGeoapifyGeocoder/normalizeGeoapifyResults/normalizeGeoapifyResults.ts`**

```typescript {5-9}
export function normalizeGeoapifyResults(body: unknown): GeocodeCandidate[] {
  ...
  const groups: NormalizedResult[][] = [];
  matches.forEach((match) => {
    const group = groups.find((members) => {
      return members.every((member) => {
        return _areDuplicates({ first: member, second: match });
      });
    });
    ...
  });
  ...
}
```

#### Step 1. `GeoapifyResultSchema` and `_toCandidate`

Parse the usable records and retain parsed provider metadata beside their normalized candidate. Comparison text applies Unicode NFC, lowercases, trims and collapses whitespace. Provider IDs<sup>G7</sup> remain byte-exact. Missing confidence is explicitly recorded, so a known score of zero can outrank an unknown value.

#### Step 2. `_areDuplicates`

Require exact coordinates, no conflicting known evidence and one of three positive signals: the same provider ID<sup>G7</sup>, sufficient address components on both candidates (street, locality and known precision<sup>G5</sup>), or equal normalized full labels. Raw administrative levels are compared separately to avoid conflating suburbs and districts. Missing metadata alone is not conflict.

#### Step 3. `normalizeGeoapifyResults`

The first matching group must agree with each member. Keep group order from the provider. Within each group choose the highest known score, using earlier provider order to break a tie. Return up to five candidates.

For three illustrative records sharing the label "Public Library, Lima", coordinate (latitude -12.05, longitude -77.03), and no conflicting address components except known provider ID<sup>G7</sup>:

| Provider entry | Group membership after processing |
| --- | --- |
| ID A, confidence 0.60 | Group 1: A |
| No ID, confidence 0.90 | Group 1: A, missing-ID entry |
| ID B, confidence 0.80 | Group 2: B, because B conflicts with A |

The output is the missing-ID entry at 0.90, followed by B at 0.80. Comparing only the current best-scoring group member could let the third record bridge two conflicting IDs. If a fourth entry has a different coordinate, it also remains distinct.

#### Distinct coordinates survive grouping

Exact coordinates and agreement with every group member are both required. Matching label or confidence cannot overrule coordinate inequality, and a sparse member cannot erase earlier conflicts. In the UI, candidates with the same normalized street, house number and locality at different coordinates trigger an ambiguity hint. Identical full labels receive distinct accessible ordinal names, with coordinates visible beside every candidate.

## 7. Numbered map previews are separate from choosing a place

Users can compare the numbered candidate and numbered pin before selecting a location. `AddressSearchResults` owns one active preview<sup>G6</sup>, with independent hover and focus claims. A claim from a different row replaces the active marker, as can an explicit map action. A release acts only on its recorded claim. When that row is active, the focused row takes precedence over the hovered row and, with neither, the preview clears. Touch pointer events do not claim hover. Changing candidates or unmounting removes the marker and releases these claims. The marker is noninteractive and hidden from assistive technology because the row provides its name and details.

```mermaid
stateDiagram-v2
    direction LR
    state "Row claim or Show on map activates a preview handle" as Active
    state "Pick, new list, unmount or release without fallback clears preview" as Clear
    Active --> Clear
```

> *Show on map activates a preview<sup>G6</sup> directly and moves the camera. If its map is unavailable or removed, the handle can have no live marker. An inactive row's release leaves the active marker alone.*

Successive **Mostrar en el mapa** (Show on map) actions expose two distinct Tomás Valle pins.

![Tomás Valle first marker](2026-12-21_worldwide-address-search-assets/tomas-valle-marker-one.png)

> *The first result's explicit map action displays marker 1 beside the dialog.*

![Tomás Valle second marker](2026-12-21_worldwide-address-search-assets/tomas-valle-marker-two.png)

> *The second result replaces marker 1 with marker 2 at its own coordinate.*

### 7.1 Show on map positions the candidate pin around the dialog and overlays

Hover and focus only create the marker. Explicit **Show on map** calls its `show` method to move the camera while keeping results open. This can persist the camera through the existing map synchronization. The destination accounts for browser geometry instead of assuming that any projected point inside the canvas can be seen.

```mermaid
%%{init: {'themeVariables': {'fontSize': '20px'}, 'flowchart': {'wrappingWidth': 220}}}%%
flowchart TD
    A["Measure canvas, marker, dialog and map panels"] --> B{"Preferred marker fits and is exposed?"}
    B -->|"Yes"| C["Use preferred position"]
    B -->|"No"| D["Test candidates around obstacle edges"]
    D --> E{"Exposed position found?"}
    E -->|"Yes"| F["Use first exposed position"]
    E -->|"No"| G["Center point with zero offset"]
    C --> H["Offset relative to padded map center"]
    F --> H
```

> *The search first prefers the area inside map insets. If overlays cover its preferred point, it tries sampled positions in that area and then the full canvas.*

**File: `src/views/GisApp/places/createAddressPreview/AddressPreviewGeometry/AddressPreviewGeometry.ts`**

```typescript {11-14,17-18}
function _getOffset({
  geometry,
  insets,
  padding,
}: {
  geometry: AddressPreviewGeometry;
  insets: MapChromeInsets | undefined;
  padding: ReturnType<MapLibreMap["getPadding"]>;
}): [number, number] | undefined {
  ...
  const centerX = Math.max(
    0,
    Math.min(canvas.width, (canvas.width + left - right) / 2),
  );
  ...
  return [
    destination.left - canvas.left + destination.width / 2 - centerX,
    destination.top - canvas.top + destination.height / 2 - centerY,
  ];
}
```

For an illustrative 1000 × 600 canvas, a 24px marker, a dialog spanning x=400 to x=720 for the full height, and 100px of left camera padding, the unobstructed left side is 400px wide and the right side is 280px wide. The left side is preferred. With no additional insets or obstacles its center is (200, 300). Camera padding is separate from the map chrome insets<sup>G3</sup> around map controls. The padded map center is (550, 300), so the offset is (-350, 0). `map.easeTo` centers the candidate at that offset without changing the coordinate.

If the preferred rectangle intersects painted controls, the fallback samples intervals defined by obstacle edges expanded by half the marker size. It filters overlaps, limits visibility checks to 64 candidates per area and checks the full marker bounds against the canvas and dialog, then samples hit-testing at nine points for other occlusion. Transparent layout wrappers are skipped when checking what is visibly painted. Right-to-left layout swaps logical left/right map insets. It is a bounded search, so the destination may be absent when obstructions cover the view or the sampling misses an exposed area. The preview<sup>G6</sup> handle then calls `map.easeTo` with a zero offset.

The live preview<sup>G6</sup> listens for movement, resizing, removal, dialog geometry changes, layout mutation and map inset updates. The results row can therefore report an outside-view pin even after layout changes while its address list stayed open. Disposing the marker also disposes its subscriptions.

### 7.2 The selected label and coordinates become a draft

After comparison, choosing a result copies its coordinates and label into the unsaved place draft<sup>G4</sup>. `PlaceLocationStep` passes the chosen result's latitude, longitude and label into the existing `onSearchResultPicked` call. The form displays the selected address and coordinate and preserves attribution. Closing the place dialog discards the unsaved draft. Save place uses the existing places dataset write path. Provider confidence, precision<sup>G5</sup> and candidate comparison metadata travel only with the transient search results.

## 8. Interface changes and acceptance evidence

The Spanish captures were taken during local acceptance before the final scrolling repair. They demonstrate the result and recovery states in sections 4, 5 and 7.

Local real requests performed with an empty-data map and Spanish UI returned the following. These are recorded observations of one run. Building correctness was not checked against independent reference points.

| Public example | HTTP / attempts | Browser elapsed | Results |
| --- | --- | --- | --- |
| Av. La Marina 3392, San Miguel, Lima | 200 / 1 | 10.294 s | Five, including two building and three street candidates (one street alternative was in Chile) |
| Av. Tomás Valle 631 | 200 / 1 | 3.075 s | Five, four building and one street |
| 10 Downing Street, London, United Kingdom | 200 / 1 | 1.658 s | One building candidate |

![London match from the Lima map](2026-12-21_worldwide-address-search-assets/london-dialog.png)

> *A UK address returned a Spanish-localized candidate while the map remained in Lima.*

The latest short-viewport behavior was checked by the named E2E scenario at 1280 × 720, with a feature drawer open and five long mocked matches. Before the scrolling fix, the same test measured a dialog visible ratio of 0.521 against a minimum of 0.99. The test scrolls the dialog to reachable results, both credit links and the manual controls. Current short-viewport, slow, offline, quota and selected-form screenshots are unavailable because this preparation uses already captured local acceptance without starting a new browser session. The layout below summarizes these states.

```text
+---------------------------------------+
| Add a place                           |
| Click the map | Latitude and longitude|
| Search an address [          ] Search |
| Status: Searching / longer than usual |
|         Offline / quota wait / retry  |
| 1 Address, precision, coordinates     |
|   Show on map                         |
| ... scroll controls and matches ...   |
| Powered by Geoapify | OpenStreetMap   |
+---------------------------------------+
          choose a result
                 |
                 v
+---------------------------------------+
| Place form: selected address and point|
| Place name [                        ] |
| Powered by Geoapify | OpenStreetMap   |
|                             Save place|
+---------------------------------------+
```

The popover retains its 320px requested width and uses the placement middleware's available height. Title, manual controls, search, results and attribution share one scroll body.

## 9. Decisions

The design record is `docs/archive/2026-12-20-worldwide-address-search-design.md`.

- **Submit the complete typed address explicitly.** The previous debounced lookup could spend credits on incomplete prefixes. Reconsider autocomplete if evidence shows users need suggestions before submission and its additional provider calls are affordable.
- **Use a soft rectangle preference only when user dataset features are visible.** A country constraint inferred from the map or language would exclude valid distant addresses. A future explicit country-filter control could change that product rule.
- **Allow only one timeout replay at the provider boundary.** Stacking client and provider retries would multiply calls. Reconsider the budgets using observed latency, quota use and outcomes.
- **Preserve two candidates when coordinates or known address evidence disagree.** A street-and-city merge obscures legitimate alternatives. Additional merging would require reliable evidence the two points represent the same location.
- **Require a separate action to move the map.** Hover-driven automatic camera movement could persist an unintended view. A different camera persistence model would alter that tradeoff.

## 10. Scope and remaining observations

There is no bulk address import endpoint, job storage or database migration. The parameter builder and candidate normalizer are independent of browser state and fetching, for potential reuse in the bulk-import design. The public-place restriction remains because the provider receives address text.

The exact command `deno check --config supabase/functions/geocode/deno.json supabase/functions/geocode/index.ts` failed with TS2307 for `npm:/react@19/jsx-runtime` and `npm:react@19` in local default npm resolution. The same full geocode entrypoint passed with `--cached-only --no-lock --node-modules-dir=manual`; repository-wide Deno and full type checking passed. The latest targeted E2E passed and cleaned the temporary workspace and both fixture users, following two setup timeouts during machine contention. An earlier passing run logged a reused primary auth account deletion warning. The confirmed Avandar review findings were fixed and independent applied-diff and executable checks passed. Several routed manual review lanes reported partial coverage even after retries, so exhaustive checklist coverage was not established.

## 11. Questions for the reviewer

1. Is the explicit worldwide search and soft viewport preference<sup>G1</sup> appropriate for public-place data entry across workspaces?
2. Do the measured one-off latencies, maximum provider attempt budget and current quota justify revisiting the timeout settings after deployment?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Use an already running local development stack seeded with the usual workspace. Confirm the app and edge endpoints are local. Real searches require `GEOAPIFY_API_KEY` in `.env.development.edge` (see `.env.example.edge`). Start the app from the repository root if it is not running.

   ```sh
   pnpm dev
   ```

   Open the printed local URL and sign in using the development credentials in `seed/SeedData.ts`.

2. Open **Maps** in the seeded workspace and click **New map**. Rename the newly opened **Untitled map** to a unique temporary name. With no user-data features, open **Add a place**, enter a unique temporary name in **New places dataset name**, and click **Create places dataset**. Click **Back to layers**, then reopen **Add a place**.
3. In **Search an address**, type the following and pause before pressing **Search**.

   > Av. La Marina 3392, San Miguel, Lima

   - Before this change, typing at least three characters sent a search after a 400ms debounce, using available map bounds even on an empty map. The result buttons showed only address labels, with credits below the list.
   - Now, typing alone sends no request. A deliberate **Search** sends the complete trimmed address. The result list also shows precision<sup>G5</sup> and coordinates beside each label and provides a separate map action. Verify the lookup's outcome and latency in the browser's network panel. Candidate accuracy depends on the external provider.
4. Edit the query to:

   > Av. Tomás Valle 631

   Verify that editing clears the earlier results. Press Enter once and compare any distinct matches using their **Show on map** buttons. Each action should expose only the chosen numbered marker while retaining the search list. Click **Add a place** again to dismiss the dialog without picking, and confirm that the dataset gained no row.
5. Reopen **Add a place** and search from the same map:

   > 10 Downing Street, London, United Kingdom

   Select a match and check that **Address** and **Location** carry its label and coordinates (the form rounds coordinates to five decimals), with both provider credit links. Give the place a unique temporary **Place name** and click **Save place**. Click the saved map point, choose **Edit place**, and verify the values match the selected candidate.
6. Open the workspace settings and select **Language**, then choose Spanish. Reopen the search, and check that controls and feedback are translated. Restore the original language afterward. If a real search is needed for this check, use one of the public examples above. Translation of the provider's labels is best effort. Remove the temporary record, dataset and map when finished.
7. Exercise a deterministic mocked timeout and successful retry with five long results, including two same-label points, and a cancel/save round trip. Keep the local edge functions running. Run only the dedicated browser case from the repository root.

   ```sh
   pnpm test:e2e gis-places.spec.ts --project=app --grep 'a place from address search' --timeout=44000
   ```

   Expect the single named case to pass. Its setup and teardown own temporary records.
8. Review validation, provider retry/deduplication, transport status, offline recovery, previews<sup>G6</sup> and cooldown<sup>G2</sup> without additional real geocoding calls.

   ```sh
   pnpm exec vitest run supabase/functions/geocode shared/ServerApiClient shared/platform/ipc src/views/GisApp/shell/MapToolCluster/PlaceMapTool getAddressSearchBias.test.ts createAddressPreview.test.ts AddressPreviewGeometry.test.ts useMapChromeInsets.test.ts MapToolCluster.recovery.integration.test.tsx
   ```

   ```sh
   pnpm --filter @avandar/desktop test main/ipc/registerServerApiHandlers/registerServerApiHandlers.test.ts main/ipc/desktopIpcBridgeScript/desktopIpcBridgeScript.test.ts main/ipc/createIpcServer/createIpcServer.test.ts
   ```


</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Address search bias (bias, viewport preference) | An optional rectangle derived from the current map bounds that influences provider ranking while leaving worldwide matches eligible. |
| **G2** Cooldown | The period after rate limiting during which Search and Try again are disabled for a user, workspace and map. |
| **G3** Map chrome insets | Space reserved within the map canvas for interface controls when choosing a visible pin position. |
| **G4** Place draft | The unsaved place being created, including a chosen location and label. |
| **G5** Precision | The level of address detail supported by a candidate's result and match types, such as building or street. |
| **G6** Preview | A temporary numbered map marker for a candidate which can be examined before selecting or saving a place. |
| **G7** Provider ID | An opaque identifier supplied by Geoapify and compared exactly when grouping candidate records. |
| **G8** Retry body | The address, language and optional map bounds retained from a recoverable failed submission for an explicit retry. |
</small>
