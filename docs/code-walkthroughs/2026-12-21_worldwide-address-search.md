# Worldwide public-place address search

<small>Prepared December 23, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>101</td><td>Insertions (+)</td><td>10,711</td></tr>
> <tr><td>Added</td><td>48</td><td>Deletions (-)</td><td>1,136</td></tr>
> <tr><td>Deleted</td><td>4</td><td>Net change</td><td>+9,575</td></tr>
> </table>

</small>

## 1. Purpose

Someone in New York adding a public place<sup>G15</sup> in Lima started a search just by typing: after three characters the app searched the half-typed address, so results answered a prefix the user had not finished writing, and a slow lookup could still end in a timeout. When two results carried the same address label, the list showed that label and nothing else, so two different coordinates behind one label looked identical. Users needed to search for the complete address and compare locations before saving.

This change:

- Searches the complete address only when the user presses Search, worldwide, with messages in the user's language and result labels requested in it (§4).
- Tells apart bad address, expired sign-in, rate limit, timeout, and lost connection, stopping after 30 seconds on web and desktop (§5).
- Labels each result by how exact its location is, building to country, and keeps different coordinates as separate choices (§6).
- Lets the user compare numbered pins on the map before selecting and saving a place (§7).

## 2. Background technical context

```text
src/views/GisApp/
├── shell/MapToolCluster/PlaceMapTool/          (changed)
│   └── PlaceLocationStep.tsx                   (changed)
└── places/
    └── usePlaceTool.ts                         (changed)
src/clients/
└── APIClient.ts                                (changed)
shared/
└── ServerApiClient/                            (changed)
apps/desktop/main/ipc/
└── registerServerApiHandlers/                  (changed)
supabase/functions/
├── _shared/MiniServer/                         (changed)
└── geocode/
    ├── GeocoderProvider.types.ts               (changed)
    ├── GeocodeRoutes/                          (changed)
    └── createGeoapifyGeocoder/                 (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `PlaceMapTool` | The **Add a place** popover on the map screen, where a user adds one place (a name at one coordinate) to a places dataset<sup>G10</sup>, the map layer that holds saved places. It renders the form's steps from the controller that `usePlaceTool` builds, and address search sits inside its location step. |
| `PlaceLocationStep` | The step of the Add a place form that sets the new point's location. A user sets it by clicking the map, typing coordinates, or picking an address search result, and each way writes into the same unsaved draft. |
| `usePlaceTool` | Builds the `PlaceToolController` behind Add a place: the unsaved draft, map picking, and saving to the map's places dataset<sup>G10</sup>. The search field gets its map preference and candidate<sup>G3</sup> previews<sup>G12</sup> from that controller, and a picked result enters the same draft through it. |
| `APIClient` | The app's typed client for calling server API routes such as `geocode/search`. It delegates every call to the platform-specific client that `createServerApiClient` returns. |
| `ServerApiClient` | The shared, platform-specific half of the server API client: a browser adapter that invokes Supabase edge functions directly, and a desktop adapter that sends the same request over IPC. `createServerApiClient` picks the adapter for the platform the app is running on. |
| `registerServerApiHandlers` | The desktop handlers, in the Bun main process, for server API requests that arrive from the webview over IPC. Its edge-function handler forwards the request to the matching Supabase edge function with the signed-in user's token and, for address search, returns its status and body. |
| `MiniServer` | The shared routing helpers that every Supabase edge function uses to declare its routes and parse request bodies. `GeocodeRoutes` declares `POST geocode/search` through it. |
| `GeocoderProvider.types` | The request and result types shared by the app and the edge provider<sup>G13</sup>: `GeocodeSearchInput` for a submitted address and `GeocodeCandidate` for one returned match. The file lives with the edge function, and the app imports the candidate<sup>G3</sup> type from it. |
| `GeocodeRoutes` | The geocode edge function's authenticated `POST geocode/search` route. It validates the submitted address, language, and map rectangle, then calls the provider<sup>G13</sup> adapter and returns its candidates<sup>G3</sup>. |
| `createGeoapifyGeocoder` | The edge-side adapter to the Geoapify address service, built by `GeocodeRoutes` with the `GEOAPIFY_API_KEY` secret. It builds the provider<sup>G13</sup> request, fetches it inside one 24-second limit (section 5.3), and turns the provider's reply into `GeocodeCandidate` records. |

</small>

## 3. Shape of the solution

Address search is an interaction within **Add a place**. The location step accepts a result through the same place-draft controller that handles map clicks and typed coordinates. Typing, waiting, results, and errors live only in the search field and are never saved. Nothing reaches the place being added until the user picks a result.

```mermaid
flowchart TD
    A["Place location step"] --> B["Address search field"]
    B <-->|"Ask which map rectangle may rank nearby results first; show or clear a temporary numbered pin"| C["Place tool controller"]
    B <-->|"POST request / candidates or error"| D["Server API client (browser calls the edge directly; desktop goes through the app main process)"]
    D <-->|"Authenticated request / HTTP response"| E["Geocode edge route"]
    E <-->|"Validated input / normalized candidates"| F["Geoapify provider adapter"]
    B -->|"Choose coordinate<br/>and label"| G["Place draft"]
    G -->|"Save"| H["Existing places<br/>dataset actions"]
```

> *Typing and searching stay inside the field. Only picking a result passes its label and coordinates to the unsaved place, and Save writes that place through the existing dataset actions. The temporary numbered pin a user sees while comparing results is drawn through the same controller and is never saved.*

On the edge, three separate units share one request and result type: one builds the provider<sup>G13</sup> request from the submitted address (section 4.1), one runs the provider call under the timeout budget (section 5.3), and one turns the provider's reply into the candidates<sup>G3</sup> the app displays (section 6). The app still calls the same authenticated `POST geocode/search` endpoint.

## 4. Pressing Search sends the typed address with the interface language and, when allowed, the open map's rectangle

The search is for public places<sup>G15</sup> only: the field warns users not to type a home address, because the typed address is sent to the outside address service. Everything in this section describes what one deliberate press of **Search** sends and how the field handles the wait for its answer.

### 4.1 The map's rectangle ranks nearby results first only when the user's own dataset data is drawn on the open map

A search may rank results near the open map first, but only when the map is actually showing the user's own data. Before each submitted search, the app asks whether at least one feature from a visible, fully loaded dataset layer is drawn inside the current map view. Annotations the user sketched do not count, and neither does an empty map. When such a feature is on screen, the search carries the view's rectangle (its west, south, east, and north edges) as a ranking hint. When the map cannot answer (no loaded style, a zero-area view, a map error), the search carries no rectangle. Either way the hint only reorders results: it never excludes addresses outside the rectangle, and the search sends the rectangle alone, never the dataset's rows.

`getAddressSearchBiasFromGisAppState` runs that check: it finds the eligible layers through `MapLayerIds.toSourceId`, tests for a drawn feature without serializing the dataset, validates the rectangle, and re-checks that the map and its layers did not change while it looked. Everything above decides the `biasBox` the edge code below receives.

**File: `supabase/functions/geocode/createGeoapifyGeocoder/makeGeoapifySearchParamsFromGeocodeSearchInput/makeGeoapifySearchParamsFromGeocodeSearchInput.ts`**

```typescript {5-10,12-14}
export function makeGeoapifySearchParamsFromGeocodeSearchInput(
  input: Readonly<GeocodeSearchInput>,
): URLSearchParams {
  const { text, lang, biasBox } = input;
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
  return params;
}
```

An input of `Av. La Marina 3392, San Miguel, Lima` submitted on an empty New York map becomes complete trimmed provider<sup>G13</sup> text and `bias=countrycode:none`. If the dataset has a rendered point within a viewport with bounds west -77.2, south -12.2, east -76.9, north -11.9, the request instead includes `bias=rect:-77.2,-12.2,-76.9,-11.9`. Both requests can return candidates<sup>G3</sup> worldwide. The search also carries the interface language, reduced to its main code (`zh` for Traditional Chinese, `zh-Hant`), and asks the provider for result labels in that language where it has them. Language follows the interface and the rectangle follows the map; neither is inferred from the other, and any country the user types is just part of the address text.

### 4.2 A superseded search's answer can never replace newer results

After submission, the field controls whether a response may update the displayed results. The location step mounts a fresh search field for each combination of signed-in user, workspace, map, and interface language, so switching any of them discards the old field's text and results instead of carrying them over. Within one field, `useAddressSearch` holds the typed text, the request currently in flight, the last failed submission kept for **Try again** (its retry body<sup>G16</sup>), and the status message on screen, all in memory. The input accepts typing during a request. Enter pressed while an input method is still composing a character does not submit, and repeated Enter keydowns are ignored, while the click and keyboard submit functions both check the active request and the rate-limit wait<sup>G6</sup> covered in section 4.3 before launching. No lookup runs on typing or reconnect.

```mermaid
stateDiagram-v2
    direction TB
    state "Ready for<br/>explicit submission" as Idle
    state "Pending (slow<br/>after 5 seconds)" as Pending
    state "Response candidates received on time" as Results
    state "Error, offline<br/>or deadline reached" as Failed
    [*] --> Idle
    Idle --> Pending: user presses Search
    Pending --> Results: response arrives before the 30-second deadline
    Pending --> Failed: deadline, error, or connection loss
```

> *Editing or closing returns the field to its idle state. After either outcome the user can press **Search** again with edited text, and an explicit recoverable retry starts a fresh attempt<sup>G2</sup>. The pending and slow states belong to the same attempt. A successful response may contain zero candidates<sup>G3</sup>. Invalid input, authentication and permission failures offer no Try again action. Search can be submitted again when allowed by the active request and the rate-limit wait<sup>G6</sup>.*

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

Consider search A, an edit to B, then an edit back to A and a new submission. A string comparison alone would let the first request for A appear current. Each submission and each edit bumps an attempt<sup>G2</sup> counter the field keeps (the `generation` in the excerpt), and a response may update the screen only when its counter value is still the current one. So when the first search for A finally answers, its stale counter marks it as superseded, even though its text matches the second search exactly. The same guard prevents late timeouts and old responses from replacing results after retry. `_settleResponse` also checks the absolute deadline to handle a delayed timer. The field's 30-second deadline bounds visible waiting even when the transport<sup>G17</sup> hangs.

A new Search trims the current text, enforces 3 to 200 characters and obtains fresh bounds. **Try again** reuses the unchanged failed submission, including its language and bounds, but starts a new attempt<sup>G2</sup>. A disconnected search records a retryable offline outcome. Editing or leaving clears the field data and signals cancellation of the current request. The rate-limit deadline can survive the field.

While a request is pending, **Search** stays focusable: the button is styled as unavailable through a data attribute rather than the browser's disabled state, so it can still hold keyboard focus inside the popover and Escape still works, and the submit function ignores presses while blocked. **Try again** moves keyboard focus to **Search**, so focus has somewhere to go when the **Try again** button itself leaves the screen, only when the retry actually starts and the button held focus. Both buttons ignore repeated Enter keydowns, so holding Enter during one search cannot submit again when it finishes, and holding Enter while the browser is offline cannot fire a search at the moment the connection returns.

![Spanish result list for La Marina](2026-12-21_worldwide-address-search-assets/la-marina-dialog.png)

> *Historical capture from December 21 local acceptance. The Spanish search popover displays address count, numbered candidates<sup>G3</sup>, match precision<sup>G11</sup>, coordinates, a separate map action, and Geoapify/OpenStreetMap credits.*

### 4.3 After a rate-limit answer, Search stays unavailable until the wait ends, even if the popover is closed and reopened

A rate-limit response disables new searches for a period even when the popover is reopened. A 429 failure has a separate deadline held by `AddressSearchCooldownProvider`. The deadline is remembered per signed-in user, workspace, and map, outside the field itself, in storage that outlives the popover. Language is deliberately not part of that identity: switching language remounts the field (section 4.2) but must not shorten a rate-limit wait<sup>G6</sup>, so the deadline survives the remount. Editing, reopening or changing place-form step cannot shorten the deadline for that scope. The wait is timed in bounded chunks that recheck the absolute deadline, so a very long provider<sup>G13</sup> delay cannot overflow a single browser timer and a delayed timer cannot end the wait early.

```mermaid
stateDiagram-v2
    direction LR
    state "Available to search" as Idle
    state "Rate-limit wait<br/>after HTTP 429" as Waiting
    state "Retry available<br/>after deadline" as Ready
    Idle --> Waiting
    Waiting --> Ready
```

> *Editing or reopening during the wait preserves the deadline. After expiry, a remounted field is available to search. Waiting disables Search and Try again. A delay from the provider<sup>G13</sup> takes precedence, with a five-second fallback when usable delay metadata is absent. Expiry never submits automatically.*

## 5. Each failure reaches the address field as its own kind: bad request, expired sign-in, rate limit, timeout, or unavailable

The interaction needs to distinguish invalid input, expired session, permission failure, rate limiting, timeout and connection failure without exposing addresses or provider<sup>G13</sup> error bodies.

### 5.1 A malformed search request gets a generic 400 that says nothing about the address sent

#### The Problem

When the app sent a malformed search request, the shared body parser rejected it with an error that could quote the submitted values. For this route the submitted value is the address the user typed, so an error message could echo a personal address back outside the request that carried it.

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

The geocode route marks its body schema private. Malformed JSON and schema validation failures get a safe typed 400 before the provider<sup>G13</sup> is called, including wrong language, out-of-range bounds or empty text. The API accepts 1 to 200 trimmed characters for existing callers and optional `lang` from its supported list. In-range but geometrically unusable rectangles are rejected by the parameter builder and become worldwide searches. Other routes keep their established parsing behavior.

### 5.2 The browser and desktop request paths both deliver the HTTP status and any rate-limit wait to the field, and never the provider's error body

Every server API call normally reuses one client created when the app starts, and that client already knows whether it is the browser kind or the desktop kind. Address search is the exception in this change: it builds its client when the request is made. The reason is timing. The flag that says this is the desktop app is only set after the shared API code has loaded, so a client built at startup inside the desktop app can wrongly be the browser kind. `APIClient` therefore creates a fresh server API client for each `geocode/search` request, which reads the flag then, while every other route keeps the startup client. Extending that to the other routes in this change would break them: the desktop IPC handler encodes their already encoded bodies a second time. The general startup and body repair for the other routes is tracked separately as AVA-969.

**File: `src/clients/APIClient.ts`**

```typescript {11-12}
async function sendHTTPRequest<
  Route extends keyof API,
  Method extends HTTPMethod,
>(
  options: HTTPRequestOptions<Route, Method>,
): Promise<APIReturnType<Route, Method>> {
  ...
  // The desktop marker is set after this module loads, so address search picks
  // its adapter per request. Do not extend this to the other routes: the
  // desktop IPC handler encodes their already encoded bodies a second time.
  const client =
    route === "geocode/search" ? createServerApiClient() : serverApi;
  ...
}
```

`sendHTTPRequest` then delegates to the chosen client's `invokeFunction`. The highlighted choice is the whole routing rule: one route re-reads the platform, the rest do not.

The browser adapter uses the Supabase SDK's error response status and the safe `Retry-After` header, stops reading an error response's body once it has the status and that header since the body is never shown, and turns a connection failure, or a successful status with a body that is not a candidate<sup>G3</sup> list, into a `GeocodeRequestError`. Aborting in the browser reaches the fetch through the request signal. The established browser 401 refresh remains separate and may send another request after refreshing authentication. A second 401 becomes `SessionExpiredError`.

On desktop, the Bun-main server API handler receives the request over IPC. For geocode it forwards an already encoded string body directly, or serializes an object once. It hands the webview caller `{ data, status }` even when the HTTP request fails, retaining only numeric delay metadata for 429. The desktop client recreates the same typed error. Cancellation on desktop is local only: a webview abort removes its request-specific reply listener, and the field discards the attempt<sup>G2</sup>, but no cancellation message reaches Bun-main, so the edge and provider<sup>G13</sup> work can continue until their own deadlines. `callIpc` matches each reply to its request ID and answers the waiting caller once, so a reply meant for another request cannot satisfy this one.

Desktop has no equivalent of the browser 401 refresh for this call. Bun-main sends the access token currently held in shared auth state, and an expired token returns 401, which the webview client surfaces as typed sign-in guidance without refreshing or replaying. Signing in again through the desktop auth flow is the available recovery. Wiring session refresh into desktop server API calls is tracked separately as AVA-970.

| Status | Field behavior |
| --- | --- |
| 400 | Check the address, no automatic replay. |
| 401 / 403 | Sign in again or permission guidance. |
| 429 | Wait for the rate-limit wait<sup>G6</sup> and choose when to retry. |
| 504 | Timeout guidance and Try again. |
| No HTTP response (reported as 0), 502, 503, or any other failure | Unavailable guidance and Try again. A browser-reported loss of connectivity produces offline guidance instead. |

The edge translates a valid Retry-After delay or HTTP-date to whole seconds and exposes that header through CORS. Missing or invalid metadata leads to the five-second client fallback. The field shows each search outcome in a single visible live status region, so that outcome is announced politely.

The timeout and retry were exercised separately by intercepting the POST with a 504 followed by a successful response.

![Simulated timeout response](2026-12-21_worldwide-address-search-assets/simulated-timeout.png)

> *Historical simulated capture from December 21. The translated timeout advice and Try again action appear while manual placement remains available.*

![Simulated successful retry](2026-12-21_worldwide-address-search-assets/simulated-retry.png)

> *Historical simulated capture from December 21. An explicit retry restores a result list without another real provider<sup>G13</sup> request.*

### 5.3 The edge retries a timed-out provider call once, inside one 24-second limit for both attempts

The provider<sup>G13</sup> adapter keeps the secret and provider URL on the edge. Each attempt<sup>G2</sup> has one deadline that covers both waiting for the provider's response and reading its body to the end, so a response that starts quickly and then stalls still times out. Deadline checks before starting and after a successful response also prevent an overdue success when a timer runs late.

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
    state "Attempt 1<br/>(up to 12 seconds)" as First
    state "Attempt 2 after timeout or HTTP 504" as Second
    state "First attempt body<br/>or non-timeout failure" as EndFirst
    state "Second attempt body or typed failure" as EndSecond
    [*] --> First
    First --> EndFirst
    First --> Second
    Second --> EndSecond
```

> *Only a timeout leads to a second attempt<sup>G2</sup> with a fresh signal and the original 24-second total deadline. The caller's cancellation signal is checked before either attempt starts.*

If headers arrive at second 2 and the body stalls until second 12, the provider<sup>G13</sup> adapter abandons the stalled response body, and the retry gets a fresh signal under the shared second-24 deadline. If that attempt<sup>G2</sup> succeeds at second 16, candidate<sup>G3</sup> normalization runs on its body. If it returns 429, the terminal result is 429 with any valid delay metadata it sent. If both expire without caller cancellation, the route returns 504. The client has an independent 30-second limit, so slow network or IPC cannot indefinitely block the interface once its timers or response callbacks run. Remote processing may continue if cancellation does not reach the provider.

The edge logs one summary per search with outcome, elapsed time, attempt<sup>G2</sup> count and how many candidates<sup>G3</sup> fell at each precision<sup>G11</sup> level. The field counts accepted submit, retry and pick actions in memory and writes those totals to the client log when the field unmounts. No production pipeline collects those field totals yet, so retry and pick rates cannot be read back after release; adding that collection is tracked separately as AVA-968. If writing a diagnostic fails, the search still returns its own result. Data sent to Geoapify includes address text, language and eligible bounds as request URL parameters. The edge adds the provider<sup>G13</sup> key to that URL itself, so the key exists only on the edge. The Avandar request uses a POST body, and the diagnostics record aggregate counts without the address or returned points.

## 6. The provider's reply becomes at most five results the user can tell apart

Sections 4 and 5 covered sending one search and reporting each failure to the field by kind; this section covers the successful reply, whose entries become the short list the user compares in section 7.

### 6.1 The provider adapter validates coordinates and describes their precision

The provider<sup>G13</sup> adapter emits `GeocodeCandidate` records with the existing label, latitude, longitude and confidence<sup>G5</sup> plus optional precision<sup>G11</sup>, address components<sup>G1</sup>, source, attribution, opaque provider ID<sup>G14</sup> and separate confidence scores for the building, street, and city parts of the match. Old clients can read the four original fields. Older replies without the additional information display unknown precision.

The normalizer expects an explicit results array and validates a nonblank label plus finite coordinates within geographic ranges. Invalid entries may be skipped when usable candidates<sup>G3</sup> remain. An explicit empty array is a successful miss. A missing array or entirely unusable nonempty array is a provider<sup>G13</sup> failure. Optional metadata is parsed independently so a malformed confidence<sup>G5</sup> value does not discard a usable point.

The provider<sup>G13</sup> sends two clues per result: what kind of place it found (its result type, such as `building` or `city`) and how it matched the typed address (its match type, such as `match_by_street`). The adapter turns the result type into the displayed precision<sup>G11</sup>, then lets a coarser match type pull that precision down: a `building` found only by street matching displays as street precision, even when its confidence<sup>G5</sup> is 0.95. Two combined match types are the exception: city or district does not pull a district result down to city, and country or state does not pull a region result down to country, because the finer half of each pair is what those results already are. A result type the adapter does not know displays as unknown precision. The displayed level describes what kind of place was matched; it is not a probability that the coordinates are right.

### 6.2 Two provider entries become one result only when every entry already grouped with them agrees on coordinates and address

A provider<sup>G13</sup> can return duplicates at one coordinate, and a street and house number can also appear at two locations. The adapter groups provider entries only when each new entry is compatible with every entry already in the group, preserving distinct coordinates and conflicting known address or precision<sup>G11</sup> evidence. Two entries at the same exact point can still merge when their provider IDs<sup>G14</sup> or data sources differ, because the provider can renumber or re-source the same place: a different provider ID is not conflicting evidence.

**File: `supabase/functions/geocode/createGeoapifyGeocoder/makeGeocodeCandidatesFromGeoapifyResults/makeGeocodeCandidatesFromGeoapifyResults.ts`**

```typescript {5-11}
export function makeGeocodeCandidatesFromGeoapifyResults(
  body: unknown,
): GeocodeCandidate[] {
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

Turn each usable item in the provider's<sup>G13</sup> reply (call it an entry) into a candidate<sup>G3</sup> record, keeping the provider's own fields beside it for the comparisons in Step 2. Comparison text applies Unicode NFC, so the same accented label written two ways still compares equal, then lowercases, trims and collapses whitespace. Provider IDs<sup>G14</sup> remain byte-exact. Missing confidence<sup>G5</sup> is explicitly recorded, so a reported confidence of zero can outrank an unknown value.

#### Step 2. `_areDuplicates`

Decide whether two entries describe the same place. They do only when their coordinates are exact matches, they carry no conflicting known evidence, and one of three positive signals holds: the same provider ID<sup>G14</sup>, both entries stating a street and a locality with a known precision<sup>G11</sup>, or equal normalized full labels. Conflicting known evidence means disagreeing address components<sup>G1</sup> that both entries state, such as street, house number, unit, locality, postcode or country, disagreeing values in the provider's<sup>G13</sup> own district and suburb fields compared as sent so a suburb is never treated as a district, or two different known precisions. Missing metadata alone is not conflict, and neither is a different provider ID or data source.

#### Step 3. `makeGeocodeCandidatesFromGeoapifyResults`

An entry joins the first group whose every existing member it agrees with under Step 2; otherwise it starts a new group. Keep group order from the provider<sup>G13</sup>. Within each group choose the highest known confidence<sup>G5</sup> as the displayed candidate<sup>G3</sup>, using earlier provider order to break a tie. Return up to five candidates.

For four illustrative entries sharing the label "Public Library, Lima" and coordinate (latitude -12.05, longitude -77.03), with no conflicting address components<sup>G1</sup> among the first three:

| Provider entry | Group membership after processing |
| --- | --- |
| Provider ID<sup>G14</sup> A, unit 2A, confidence<sup>G5</sup> 0.60 | Group 1: A |
| No provider ID<sup>G14</sup>, no unit stated, confidence<sup>G5</sup> 0.90 | Group 1: A, entry without an ID |
| Provider ID<sup>G14</sup> B, no unit stated, confidence<sup>G5</sup> 0.80 | Group 1: A, entry without an ID, B, because a different provider ID<sup>G14</sup> at the same exact point with agreeing evidence still merges |
| Provider ID<sup>G14</sup> C, unit 2B, confidence<sup>G5</sup> 0.70 | Group 2: C, because unit 2B conflicts with member A's unit 2A even though C agrees with the entry without an ID and with B |

#### One place is listed once, even when the provider renumbers it or credits it to another source

The output is one candidate<sup>G3</sup> for group 1, represented by the entry without an ID at 0.90, followed by C at 0.70. Two properties meet in this trace. B joins across a provider ID<sup>G14</sup> change, so the same place is not listed twice after renumbering. C stays separate despite matching the group's best entry, because every member must agree: comparing only against the current best-scoring member, which states no unit, would let C bridge past A's conflicting unit and collapse two units into one candidate. If a fifth entry has a different coordinate, it also remains distinct.

#### Entries at different coordinates are never merged, however similar their labels

Exact coordinates and agreement with every group member are both required. Matching label or confidence<sup>G5</sup> cannot overrule coordinate inequality, and a sparse member cannot erase earlier conflicts. In the UI, candidates<sup>G3</sup> with the same normalized street, house number and locality at different coordinates trigger an ambiguity hint. Identical full labels receive distinct accessible ordinal names, with coordinates visible beside every candidate.

## 7. A temporary numbered pin lets the user compare results on the map before picking one

Section 6 keeps look-alike results separate; this section is how the user tells them apart on the map before picking one. The results list owns a single temporary pin. A result row asks for that pin (a claim<sup>G4</sup>, in the code's word) when the pointer hovers over the row or when keyboard focus lands on it, and gives the pin up (a release) when the hover or focus leaves. Its **Show on map** button separately activates that same pin and moves the camera to it (section 7.1). Only the row that currently holds the pin can give it up, so a slow pointer-out from an old row cannot erase the pin a newer row is showing. When a row gives the pin up, a still-focused row wins over a still-hovered row; with neither, the pin disappears. Touch does not hover, so touch alone never claims the pin. A new result list, a pick, or closing the popover removes the pin and forgets every claim. The pin itself cannot be clicked and is hidden from assistive technology, because the row already announces the candidate's<sup>G3</sup> name and details.

```mermaid
stateDiagram-v2
    direction LR
    state "Row claim or Show on map draws the numbered pin" as Active
    state "Pick, new list, closing, or release without fallback removes the pin" as Clear
    Active --> Clear
```

> *Show on map draws the pin directly and moves the camera. If its map is unavailable or removed, no live pin exists. An inactive row's release leaves the active pin alone.*

Successive **Mostrar en el mapa** (Show on map) actions expose two distinct Tomás Valle pins.

![Tomás Valle first marker](2026-12-21_worldwide-address-search-assets/tomas-valle-marker-one.png)

> *Historical capture from December 21 local acceptance. The first result's explicit map action displays pin 1 beside the popover.*

![Tomás Valle second marker](2026-12-21_worldwide-address-search-assets/tomas-valle-marker-two.png)

> *Historical capture from December 21 local acceptance. The second result replaces pin 1 with pin 2 at its own coordinate.*

### 7.1 Show on map moves the camera so the pin sits clear of the popover and the floating map controls

Hover and focus only draw the pin. Explicit **Show on map** calls its `show` method to move the camera while keeping results open. This can persist the camera through the existing map synchronization. The destination accounts for browser geometry instead of assuming that any projected point inside the canvas can be seen. For a building, place or street candidate<sup>G3</sup>, `show` also raises the zoom to at least 14 when the map is zoomed out further, so nearby pins of that closeness can be told apart. A candidate with coarser or unknown precision<sup>G11</sup> keeps the current zoom, because zooming in would overstate how exact its pin is, and a map already closer than 14 keeps its closer zoom.

```mermaid
%%{init: {'themeVariables': {'fontSize': '20px'}, 'flowchart': {'wrappingWidth': 220}}}%%
flowchart TD
    A["Measure canvas, pin, popover and map panels"] --> B{"Preferred pin position fits and is exposed?"}
    B -->|"Yes"| C["Use preferred position"]
    B -->|"No"| D["Test trial positions around obstacle edges"]
    D --> E{"Exposed position found?"}
    E -->|"Yes"| F["Use first<br/>exposed position"]
    E -->|"No"| G["Center point<br/>with zero offset"]
    C --> H["Offset relative to padded map center"]
    F --> H
    G --> H
```

> *The search first prefers the area inside map insets<sup>G8</sup>. If overlays cover its preferred point, it tries sampled positions in that area and then the full canvas.*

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

The calculation works in screen pixels inside the map's canvas. It first chooses where on screen the pin should sit (the destination), then converts that into how far the map's centre must move (the offset). Camera padding is space the map already keeps clear when centring; the map chrome insets<sup>G8</sup> are the space the floating map controls occupy. The two are measured separately and both shrink where the pin may sit.

For an illustrative 1000 × 600 canvas, a 24px pin, a popover spanning x=400 to x=720 for the full height, and 100px of left camera padding, the unobstructed left side is 400px wide and the right side is 280px wide. The left side is preferred. With no additional insets or obstacles its center is (200, 300). Camera padding is separate from the map chrome insets<sup>G8</sup> around map controls. The padded map center is (550, 300), so the offset is (-350, 0). `map.easeTo` centers the candidate<sup>G3</sup> at that offset without changing the coordinate.

If the preferred rectangle intersects painted controls, the fallback samples intervals defined by obstacle edges expanded by half the pin size. It filters overlaps, limits visibility checks to 64 trial positions per area and checks the full pin bounds against the canvas and popover, then asks the browser what is painted at nine points of each trial position to catch other occlusion. Transparent layout wrappers are skipped when checking what is visibly painted. Right-to-left layout swaps logical left/right map insets<sup>G8</sup>. It is a bounded search, so the destination may be absent when obstructions cover the view or the sampling misses an exposed area. The pin's `show` then still calls `map.easeTo`, with a zero offset, so the fallback centres the pin even when it lands behind the popover.

The live pin listens for movement, resizing, removal, popover geometry changes, layout mutation and map chrome inset updates. When its point falls outside the visible canvas, its row shows the dimmed text **Outside the current map view** beside **Show on map**, and layout changes can bring that text in or out while the address list stays open. Removing the pin also removes its subscriptions.

### 7.2 The selected label and coordinates become the place draft

After comparison, choosing a result copies its coordinates and label into the unsaved place draft<sup>G9</sup>. `PlaceLocationStep` passes the chosen result's latitude, longitude and label into the existing `onSearchResultPicked` call. The form shows the picked address and its coordinates, with the Geoapify and OpenStreetMap credits still displayed under them. Closing the popover discards the unsaved place draft. **Save place** uses the existing places dataset<sup>G10</sup> write path. Provider<sup>G13</sup> confidence<sup>G5</sup>, precision<sup>G11</sup> and candidate<sup>G3</sup> comparison metadata travel only with the transient search results.

## 8. Interface changes

The Spanish captures were taken during local acceptance on December 21, before the final scrolling repair and before the last behavior changes in sections 4 to 7. They demonstrate the result and recovery states in sections 4, 5 and 7 as they looked then. This regeneration made no live provider<sup>G13</sup> calls and started no app, so no post-fix runtime capture exists: the captures are historical evidence, and the wireframe below covers the states without one. This document describes the code at commit `fd89ebdb920c8aa14a4d73386fd31dff60e09df5`; any later commit that only packages this document does not change the code it describes.

Local real requests performed on December 21 with an empty-data map and Spanish UI returned the following. These are recorded observations of one run, kept as history. Building correctness was not checked against independent reference points, so the table says nothing about candidate<sup>G3</sup> accuracy, and its timings describe that run only.

| Public example | HTTP / attempts | Browser elapsed | Results |
| --- | --- | --- | --- |
| Av. La Marina 3392, San Miguel, Lima | 200 / 1 | 10.294 s | Five, including two building and three street candidates<sup>G3</sup> (one street alternative was in Chile) |
| Av. Tomás Valle 631 | 200 / 1 | 3.075 s | Five, four building and one street |
| 10 Downing Street, London, United Kingdom | 200 / 1 | 1.658 s | One building candidate<sup>G3</sup> |

![London match from the Lima map](2026-12-21_worldwide-address-search-assets/london-dialog.png)

> *Historical capture from December 21 local acceptance. A UK address returned a Spanish-localized candidate<sup>G3</sup> while the map remained in Lima.*

The final automated checks at the reviewed revision are narrower than full runtime acceptance, and each result below names what it does not prove. The focused unit and integration suites pass with 399 tests across the app and edge address search code, and the desktop IPC suites pass with 35 tests: both exercise mocked transports<sup>G17</sup>, so neither proves a live provider<sup>G13</sup> response. Repository type checking passes, and that root check includes the Deno edge code. Formatting, lint, translation and React checks also pass at the same revision.

One layout repair is described only here because no strand owns it: with five long results on a short window, the popover grew past the window and its lower controls could not be reached; the popover now takes the placement height available to it and title, manual controls, search, results and credits share one scrolling body. Short-viewport behavior was checked earlier by the `gis-places` address search browser scenario at 1280 × 720, with the drawer that lists a clicked map feature open and five long mocked matches. Before that repair, the same test found only 52% of the popover inside the window, against a minimum of 99%. The mocked browser pass exercised only the interface, against an edge runtime served from another worktree, so it does not verify this branch's edge code end to end, and it was not repeated for the final revision because no browser test code changed after it.

Three runtime areas remain unverified at the final revision: actual desktop app startup with the request-time routing in section 5.2, physical touch input for the pin behavior in section 7, and standalone Deno checking with default module resolution, which section 10 describes. Current short-viewport, slow, offline, quota and selected-form screenshots are unavailable for the same reason: no new browser session was started for this document. The layout below summarizes these states.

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

- **The user presses Search to send the whole typed address; typing alone sends nothing.** The previous debounced lookup could spend credits on incomplete prefixes. Reconsider autocomplete if evidence shows users need suggestions before submission and its additional provider<sup>G13</sup> calls are affordable.
- **The open map's rectangle may rank nearby results first, and only when the user's own dataset features<sup>G7</sup> are drawn on that map; it never filters results out.** A country constraint inferred from the map or language would exclude valid distant addresses. A future explicit country-filter control could change that product rule.
- **When a provider<sup>G13</sup> call times out, the edge retries it once, and no client search retry is layered on that timeout retry.** Stacking client and provider retries would multiply calls. The browser's separate one-time session refresh after a 401 (section 5.2) is not a timeout retry. Reconsider the budgets using observed latency, quota use and outcomes.
- **The provider<sup>G13</sup> adapter preserves two candidates<sup>G3</sup> when coordinates or known address evidence disagree.** A street-and-city merge obscures legitimate alternatives. Additional merging would require reliable evidence the two points represent the same location.
- **The provider<sup>G13</sup> adapter merges two entries at the same exact point when their address evidence agrees, even when provider IDs<sup>G14</sup> or sources differ.** Treating a renumbered provider ID as a conflict listed the same place twice. Address and precision<sup>G11</sup> disagreements still keep entries apart, and unit-level differences at one entrance stay separate. Reconsider if distinct places sharing a point and address are shown to collapse.
- **For address search only, the app chooses between the browser and desktop server API clients when each request is made.** Creating the shared client at startup can capture the browser adapter before the desktop flag is set, while routing every call that way would double-encode the other routes' bodies in the desktop handler. Unify startup detection and body handling under AVA-969 and this special case can go.
- **On desktop, an expired sign-in ends an address search with a message telling the user to sign in again; the desktop app does not refresh the sign-in and resend the search as the browser does.** Adding session refresh to the desktop main process here would have widened this change into desktop sign-in handling. Wire that refresh for desktop server API calls under AVA-970 and the two platforms can recover the same way.
- **The search field writes its submit, retry and pick counts only to the client log when the app removes it, and no production system collects them.** Building collection now would have added a metrics pipeline this change does not otherwise need. Add that collection under AVA-968 when retry and pick rates need to be read after release.
- **Hovering or focusing a result only draws its pin; the map camera moves only when the user presses that row's Show on map button.** Hover-driven automatic camera movement could persist an unintended view. A different camera persistence model would alter that tradeoff.

## 10. Deliberately not handled

There is no bulk address import endpoint, job storage or database migration. The parameter builder and candidate<sup>G3</sup> grouping are independent of browser state and fetching, so a future bulk import could reuse them. The public-places-only warning described in section 4 is unchanged.

Three gaps are tracked outside this change. AVA-968: submit, retry and pick totals are only written to the client log on unmount, and nothing collects them in production. AVA-969: routes other than address search still pick their platform client at startup, and their bodies would be encoded twice by the desktop handler. AVA-970: desktop server API calls do not refresh an expired session, so an expired desktop token ends at sign-in guidance.

Standalone Deno evidence needs care, because two different checks are easy to confuse. At an earlier revision, `deno check --config supabase/functions/geocode/deno.json supabase/functions/geocode/index.ts` failed with TS2307 for `npm:/react@19/jsx-runtime` and `npm:react@19` under default module resolution, while the same entrypoint passed with `--cached-only --no-lock --node-modules-dir=manual`. Neither standalone result was re-run at the final revision. What does hold at the final revision is the repository type check, which includes the Deno edge code and passes. The earlier targeted browser run passed and cleaned its temporary workspace and fixture users after two setup timeouts during machine contention, and an earlier passing run logged a reused primary auth account deletion warning. Section 8 states which of those results carry to the final revision and which do not.

## 11. Questions for the reviewer

1. Should address search stay limited to deliberate searches of a complete typed address, with the open map allowed to rank nearby results first but never to exclude distant ones, for public-place entry in every workspace?
2. Do the measured one-off latencies, the limit of at most two provider<sup>G13</sup> calls (24 seconds) per search, and current quota justify revisiting the timeout settings after deployment?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Start from this branch checked out locally, and use its existing seeded local state as found. This branch changes no schema, migration, seed, or stack or edge configuration, so the shared local stack is the right one: do not switch, start, stop, reset, or reseed any stack for this review. Verify read-only that the app and edge endpoints configured in `.env.development` are the local ones, and that any already running edge functions you rely on serve this worktree's `supabase/functions/` directory. A shared edge process owned by another worktree proves nothing about this branch's edge code, so leave it and every other unrelated healthy development process exactly as found. Only if you need an edge runtime for this exact branch, run your own `pnpm exec supabase functions serve` from this worktree and stop only that process when finished. Real searches also require `GEOAPIFY_API_KEY` in `.env.development.edge` (see `.env.example.edge`).
2. Start the app from the repository root if it is not running. Do not use `pnpm dev`: its default port and edge wiring belong to the shared checkout, so run Vite alone on a spare port instead, exactly as printed here.

   ```sh
   VITE_APP_URL=http://localhost:5184/ AVA_VITE_DEV_PORT=5184 pnpm exec vite --host 127.0.0.1 --port 5184 --strictPort
   ```

   Open that local URL and sign in using the development credentials in `seed/SeedData.ts`.

3. Open **Maps** in the seeded workspace and click **New map**. Rename the newly opened **Untitled map** to a unique temporary name. With no user-data features, open **Add a place**, enter a unique temporary name in **New places dataset<sup>G10</sup> name**, and click **Create places dataset**. Click **Back to layers** to leave dataset creation, then reopen **Add a place**.
4. In **Search an address**, type the following and pause before pressing **Search**.

   > Av. La Marina 3392, San Miguel, Lima

   - **Before this change:** typing at least three characters sent a search after a 400ms debounce, using available map bounds even on an empty map. The result buttons showed only address labels, with credits below the list.
   - **Now:** typing alone sends no request. A deliberate **Search** sends the complete trimmed address. The result list also shows precision<sup>G11</sup> and coordinates beside each label and provides a separate map action. Verify the lookup's outcome and latency in the browser's network panel. Candidate<sup>G3</sup> accuracy depends on the external provider<sup>G13</sup>.
5. Edit the query to:

   > Av. Tomás Valle 631

   Verify that editing clears the earlier results. Press Enter once and compare any distinct matches using their **Show on map** buttons. Each action should expose only the chosen numbered pin while retaining the search list. For a building or street match, **Show on map** should also zoom in to at least street level when the map starts further out, and should leave an already closer zoom alone. Start another search and, while that search is pending, Tab to **Search** to confirm it still takes focus, and hold Enter down to confirm the held key does not submit again when the search finishes. Click **Add a place** again (the button toggles the popover closed) without picking, and confirm that the dataset gained no row.
6. Reopen **Add a place** and search from the same map:

   > 10 Downing Street, London, United Kingdom

   Select a match and check that **Address** and **Location** carry its label and coordinates (the form rounds coordinates to five decimals), with both provider<sup>G13</sup> credit links. Give the place a unique temporary **Place name** and click **Save place**. Click the saved map point, choose **Edit place**, and verify the values match the selected candidate<sup>G3</sup>.
7. Open the workspace settings and select **Language**, then choose Spanish. Reopen the search, and check that controls and feedback are translated. Restore the original language afterward. If a real search is needed for this check, use one of the public examples above. Translation of the provider's<sup>G13</sup> labels is best effort. Remove the temporary record, dataset and map when finished.
8. Exercise a deterministic mocked timeout and successful retry with five long results, including two same-label points, and a cancel/save round trip. The case mocks the provider<sup>G13</sup> response, so it makes no real provider call and needs none. First confirm ports 5284 and 5285 are both free, and do not stop anything already listening there; if either port is taken, report it instead of displacing that process. Run only the dedicated browser case from the repository root, exactly as printed here, so its app and test servers use their own ports and leave every unrelated development process alone. Only if an edge runtime for this exact branch is required, use the independently owned `pnpm exec supabase functions serve` process from step 1; a shared process serving another worktree is not evidence for this branch.

   ```sh
   AVA_VITE_DEV_PORT=5284 PLAYWRIGHT_BASE_URL=http://127.0.0.1:5284 VITE_APP_URL=http://127.0.0.1:5284/ pnpm test:e2e gis-places.spec.ts --project=app --grep 'a place from address search' --timeout=44000
   ```

   Expect the single named case to pass. Its setup and teardown own temporary records.
9. Review validation, provider<sup>G13</sup> retry and grouping, browser and desktop request-path status, offline recovery, pins and the rate-limit wait<sup>G6</sup> without additional real geocoding calls. At the reviewed revision the first command passes 399 tests in 27 files and the second passes 35 tests in 3 files.

   ```sh
   pnpm exec vitest run supabase/functions/geocode shared/ServerApiClient shared/platform/ipc src/views/GisApp/shell/MapToolCluster/PlaceMapTool getAddressSearchBiasFromGisAppState.test.ts createAddressPreview addressPreviewGeometry useMapChromeInsets MapToolCluster.recovery.integration.test.tsx --maxWorkers=4
   ```

   ```sh
   pnpm --filter @avandar/desktop test main/ipc/registerServerApiHandlers/registerServerApiHandlers.test.ts main/ipc/desktopIpcBridgeScript/desktopIpcBridgeScript.test.ts main/ipc/createIpcServer/createIpcServer.test.ts
   ```

   ```sh
   pnpm type-check
   ```


</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Address components | The separate parts of an address the provider<sup>G13</sup> reports for a result, such as street, house number, unit, locality, postcode, and country. Two results are compared part by part, so a missing part never counts as a disagreement. |
| **G2** Attempt | One try at getting an answer. In the search field, one press of Search or Try again starts one attempt; on the edge, one call to the provider<sup>G13</sup> is one attempt, and a timed-out first attempt may be followed by exactly one more. |
| **G3** Candidate | One result in the list the user picks from after a search: an address label with one pair of coordinates. Up to five candidates are shown, each numbered to match its pin on the map. In code, `GeocodeCandidate`. |
| **G4** Claim | A result row's request to be the one candidate<sup>G3</sup> whose temporary pin is drawn on the map, made on hover or keyboard focus. Giving up that request when hover or focus leaves is a release, in the code's word. |
| **G5** Confidence | The provider's<sup>G13</sup> score from 0 to 1 for how well a result matches the typed address. When duplicates merge into one candidate<sup>G3</sup>, the highest reported confidence represents the group; a reported 0 still outranks a missing score. |
| **G6** Cooldown (rate-limit wait) | The period after the provider<sup>G13</sup> answers "too many requests" (HTTP 429) during which Search and Try again stay unavailable. The provider's suggested delay is used when sent, otherwise five seconds, and closing the popover does not shorten it. |
| **G7** Dataset feature | One item from the user's own data drawn on the map, such as a saved place in a places dataset<sup>G10</sup>. A search may rank nearby results first only while at least one dataset feature is actually drawn in the current view. |
| **G8** Map chrome insets (map insets) | The space at the map's edges taken up by its floating controls and panels, measured in screen pixels. A candidate's<sup>G3</sup> pin placement prefers space clear of those insets and of the Add a place popover. |
| **G9** Place draft | The unsaved place a user is in the middle of adding: its name so far and its chosen coordinates and address. Picking a candidate<sup>G3</sup> fills the draft; only Save place writes it to the places dataset<sup>G10</sup>, and closing the popover discards it. |
| **G10** Places dataset | A map layer of saved places, each a name at one coordinate, that the user builds with Add a place. A map can hold other dataset layers too; search results are only ever saved into a places dataset. |
| **G11** Precision (match precision) | How specific a candidate's<sup>G3</sup> coordinates are, shown beside its label: building, place, street, district, city, region, postcode, country, or unknown. It says what kind of place was matched, not the chance the coordinates are correct. |
| **G12** Preview | The single temporary numbered pin drawn on the map while the user compares candidates<sup>G3</sup>, before picking one. Hovering or focusing a result row draws it without moving the map; it is never saved. In code, the object returned by `createAddressPreview`. |
| **G13** Provider | The outside address service that turns typed address text into coordinates, Geoapify today. The app never calls it directly: the edge function does, through an adapter that could be swapped without an app release. |
| **G14** Provider ID | The provider's<sup>G13</sup> own identifier for a result, kept exactly as sent and never displayed. The same place can arrive under a different provider ID after the provider renumbers its data, so differing IDs alone do not make two results different places. |
| **G15** Public place | A place whose address is public knowledge, such as a business, school, or civic building. Address search is restricted to public places, and the field warns users never to type a person's home address, because the text is sent to the provider<sup>G13</sup>. |
| **G16** Retry body | The exact search kept after a failure the user may retry: the submitted address text, language, and map rectangle as they were when Search was pressed. Try again resends it unchanged; editing the text discards it. |
| **G17** Transport | The request path a search travels: in the browser, a direct call to the edge function; in the desktop app, a message to the app's main process, which calls the edge function. Only the browser path forwards a cancellation signal toward the provider<sup>G13</sup>. |

</small>
