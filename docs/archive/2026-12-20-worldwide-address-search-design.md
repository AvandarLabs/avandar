# Worldwide address search with Geoapify

**Design for review · 20 December 2026**

[AVA-878](https://linear.app/avandar/issue/AVA-878) owns interactive search. [AVA-840](https://linear.app/avandar/issue/AVA-840) owns dataset geocoding.

A person in New York should be able to add a public place in Lima to an empty map, see results in their chosen language, and tell two plausible buildings apart before saving. The same person may next import a spreadsheet covering several countries. The location of the person, the language of the interface and the location of a record are independent.

**Decided with Pablo.** Keep Geoapify. Run a full search only on Enter or Search. Preserve users' ability to keep selected coordinates permanently. Support worldwide input without adding a city or country on the user's behalf.

**Proposed scope.** Fix Add a place on the current plan and make the request rules and match evidence reusable. The import workflow, job runner, dataset revisions, billing changes, provider switching, new workspace settings and geocoding protected home addresses are outside this change. Leave coordinate entry, map clicks and Go to intact.

## What fails today

Direct provider observations from the investigation, one call per configuration. All used the original text and requested up to five results. The New York rectangle approximates the initial view. These are elapsed times from a development machine, not a production latency distribution.

| Request | Av. La Marina 3392, San Miguel, Lima | Av. Tomás Valle 631 |
| --- | ---: | ---: |
| New York rectangle, default language | 12.19 s | untested |
| Bias omitted, default language | 6.10 s | untested |
| Bias omitted, Spanish | 6.85 s | 2.94 s |
| Explicitly worldwide, Spanish | 10.05 s | 1.09 s |
| Peru filter, Spanish | 2.59 s | 1.67 s |

Four La Marina calls exceeded our five-second cutoff. The same building led every response at 0.50 confidence. Adding a filter helped in one example and cost time in the other. The top three Tomás Valle candidates all scored 0.75 and claimed a full match. Two points were about 1.04 km apart, even with Peru selected. No ground truth established which building was correct. A street plus city is unsafe as a unique key.

| Boundary | Finding and consequence |
| --- | --- |
| Map | `usePlaceTool` reads any bounds, including the initial New York view. `PlaceLocationStep` freezes them on mount. Even omitting bias lets [Geoapify default to IP-country bias](https://apidocs.geoapify.com/docs/geocoding/forward-geocoding/), which can reflect the server. |
| Field | `useAddressSearch` issues a full lookup after a 400 ms pause at three characters. During that pause earlier buttons can still be picked. The query key lacks workspace, language and country. Empty results are announced only to screen readers. |
| Retry | `AvaQueryClient` ordinarily retries once online. The field tests disable retries. Two independent five-second attempts still fail on a ten-second response. Adding an edge retry without changing the client could double the new attempt budget. |
| Edge | `createGeoapifyGeocoder` sends only text, limit, format, key and optional bounds. Body-read failures collapse to 502, including timeouts. A missing results array defaults to an empty list. The adapter discards match level, source and address components. |
| Validation | `parseBodyParams` throws a plain Error. The auth middleware defaults untyped failures to 401. Invalid input can therefore trigger a token refresh and look like an expired session. The route tests mock MiniServer and miss this boundary. |
| Transport | The browser adapter replaces the Supabase HTTP error with a plain Error. Desktop IPC carries a message on failure. Neither reliably exposes 504 to the field. Static inspection also shows `APIClient` stringifying the body and the desktop handler stringifying it again. Verify that path with a wire test before changing it. |
| Selection | The list shows only the label. Picking immediately fills the place draft. `useMapViewSync` saves camera changes on moveend, so ordinary hover-driven camera jumps could alter the saved map. |

## Approaches

1. **Increase the timeout alone.** Cheap, but leaves misleading geography, repeated calls and ambiguous pins. Even 12 seconds would have missed one sample.
2. **Explicit full lookup with reusable matching rules.** Selected. One deliberate action sends complete input. Geoapify stays behind the existing server interface. Share location rules and candidate interpretation with imports, while each flow controls its own request timing.
3. **Autocomplete followed by resolution.** Useful for early suggestions, but exposes prefixes and adds calls and another result contract. Revisit only if users struggle with explicit search. Keeping debounced full search also continues to spend credits during pauses.

## Add a place

**Decided with Pablo.** Keep a single address field. Users may type a country as part of the address. There is no country selector, inferred country filter or guarantee that free text restricts the result country.

Keep the location step in the existing 320 px popover. Keep the map and coordinate controls, public-place warning and attribution. A sketch of the address section follows.

```text
Search an address
[ Av. Tomás Valle 631     ] [Search]
Several locations match. Check the pins.

1  Avenida Tomás Valle 631
   San Martín de Porres 15302, Perú
   Building candidate
2  Avenida Tomás Valle 631
   San Martín de Porres 15333, Perú
   Building candidate

© OpenStreetMap contributors
Powered by Geoapify
```

- Keep the full provider label readable, including postcode, district and country where supplied. Add a translated match-level label. A building candidate is an estimate. A street or district result explicitly says the pin is approximate. Do not display a percentage as the chance the pin is correct.
- Pressing Enter in the address field or activating Search submits the same trimmed value. Ignore composition Enter and prevent map shortcuts or place submission. Keep the current three-character UI minimum and 200-character maximum, explaining invalid length locally. Preserve punctuation, accents, non-Latin text and house/unit numbers. No call on typing, paste, focus, blur, language change, panning or reopening.
- Capture an immutable submission with current map, workspace, language, text and eligible bounds. Disable duplicate submissions while pending. Allow editing. Immediately clear results, status and preview on edits, scope changes, closing, or switching location method. Only the latest active submission may publish, including after an A → B → A edit. Cancel obsolete work where supported. Never auto-submit the replacement.
- Keep results in memory for the active interaction only. Prefer local submitted state with a request generation counter and no ambient query retries. If retaining TanStack Query, set retry and automatic refetch off, retain `meta.persist: false`, isolate by user, workspace, map, language, text and effective geography, and force explicit retries past cached failures. Never queue partial text offline.
- Leave the input and manual placement usable during the wait. Announce searching and a longer-wait message after five seconds. Show visible feedback and a polite live region without double announcements. Keep focus predictable and expose every candidate as a named button. Use Lingui for visible text, errors and accessible labels. Preserve browser keyboard navigation and RTL layouts.

| Outcome | Suggested English copy and behavior |
| --- | --- |
| Valid empty response | “No addresses found. Check the spelling or add the city or country.” Keep the text editable and Search available. |
| Final timeout | “Search took too long. Add the city or country, or try again.” Show Try again. |
| Provider or connection failure | “We couldn’t reach address search. Try again or choose a point on the map.” Show Try again. |
| Rate limited | “Too many searches. Wait a moment and try again.” Suppress automatic retries. Respect any available retry delay. |
| Known offline | “Connect to search for an address, or choose a point on the map.” Skip the request. Reconnecting does not send it. |
| Success | Announce count after deduplication. A user must choose a result even if only one is returned. |

Try again repeats the last unchanged submission with a new attempt budget. Editing clears that action. A deliberate new Search samples the current view. Selection calls the existing `onSearchResultPicked` with label and coordinates. Only the existing Save action writes the place. Retain the public-place restriction and OSM and Geoapify credits while displaying matches and their selected result.

### Geographic context

| Input | Provider behavior |
| --- | --- |
| No eligible on-screen data | Explicit `bias=countrycode:none`. Never rely on omission. |
| Visible user data in the viewport | Prefer the current rectangle with `bias=rect:west,south,east,north`. Keep worldwide candidates eligible. |
| Country typed anywhere in the field | Send the complete text verbatim after outer trimming. Apply the same soft-bias rules. No suffix matching, location parser, inferred country or rewritten query. |
| Active workspace UI language | Read the active Lingui locale at submission. Send the two-letter primary language as `lang`, including `zh` for both Chinese variants. Provider translations are best effort. Language never sets geography. |

At submit, intersect the map's rendered style layers with Avandar dataset sources from `MapLayerIds.toSourceId` for visible, ready layers. Query rendered features in the viewport for those IDs only. Require at least one actual feature, including a rendered cluster. A configured layer, overlapping layer bounds, basemap, annotation or preview alone is insufficient. The existing interactive IDs include annotations. Do not forward features, properties or dataset rows. If the map is unavailable, loading, empty, out of view or unsafe to query, use worldwide search. Skip degenerate, wrapped, antimeridian-crossing or out-of-range rectangles instead of clamping to a misleading area. Do not run a reverse lookup or inspect arbitrary columns to guess a country.

### Distinguishing matches

Use one transient, non-interactive numbered marker for the active button on pointer hover or keyboard focus. Clear on leave or blur unless focus or hover still owns the preview, and on selection, edit, error or unmount. No extra geocoding. Use the same number in the list. Never mutate a draft or dataset from preview.

**Proposed scope for off-screen pins.** A marker alone is invisible when Lima is outside a New York view. Offer a separate keyboard and touch accessible “Show on map” action for each candidate. It deliberately centers the main map on the pin, keeps the results open and follows normal camera persistence. A hover or focus alone must never move the saved camera. If off-screen, indicate that the point is outside the view and expose that action. This narrows automatic preview to visible points. Avoid a second map or changes to camera synchronization. Keep this enhancement independently deferrable if it expands beyond a marker and existing navigation.

## Server and client contract

Keep authenticated `POST geocode/search`. Add optional `lang` to `GeocodeAPI`, `GeocodeSearchBodySchema` and `GeocoderProvider.search`. Existing callers sending only text or a box must still work. Validate a supported two-letter language and accept trimmed text of 1–200 characters at the API for compatibility. Validate WGS 84 ranges as today. Reject malformed input before contacting Geoapify. Ignore geometrically unusable but in-range boxes. Keep the key server-side. Use the existing forward search endpoint, JSON format and five-result limit.

**One retry owner.** Bound each provider attempt to 12 seconds including body consumption. Retry once only on the local deadline or an upstream HTTP 504, with a fresh signal and the same request. Check the caller signal before retry and stop on disconnect where propagated. Keep the two attempts within 24 seconds of provider time. Use a 30-second outer UI deadline to settle even if the transport hangs, ignoring late completion. Do not layer a query retry on top. A browser abort cannot guarantee that the vendor stops processing. A completed timeout may cost two credits. Preserve existing authentication recovery separately.

| Wire result | Meaning |
| --- | --- |
| 200 with candidates | Valid JSON and a results array. An explicit empty array is a successful miss. |
| 400 | Invalid input. Return a fixed, sanitized bad-request error at the parsing boundary so auth middleware cannot treat it as an expired session. Give local correction guidance. |
| 401 or 403 from Avandar | Preserve session and permission handling. |
| 429 | Provider quota or throttling. No immediate replay. |
| 502 or 503 | Network, upstream failure, invalid payload or missing configuration. Map provider credential failures here, not to user authentication. |
| 504 | Both attempts timed out. A second non-timeout failure uses its own status. The outer client deadline uses the same copy without manufacturing a server response. |

Preserve a numeric status through a typed error, without parsing English messages. On web, extract the response status before `createBrowserServerApiClient` wraps a function failure. On desktop, preserve status across `registerServerApiHandlers` and `createIpcServerApiClient` using the existing data/status contract for geocode failures. Test the actual serialized POST through both adapters. Ensure a JSON object reaches MiniServer exactly once encoded. Preserve existing unrelated route contracts, non-JSON error handling and 401 refresh. Do not forward raw failure bodies into UI or logs. Roll out compatible server changes before relying on richer fields.

### Match evidence and identity

Keep the four existing fields (label, WGS 84 latitude and longitude, confidence). Add optional normalized evidence for precision, match type, country code, street, house number, locality, district, postcode, source attribution and provider identity. Preserve the provider's level-specific confidence values when supplied. Distinguish missing rank from a real score for ranking and later import decisions. Keep provider-specific parsing behind the adapter. See [Geoapify's field definitions](https://apidocs.geoapify.com/docs/geocoding/forward-geocoding/).

- Require a nonblank label and finite in-range coordinates. Skip invalid entries among usable results. A missing array, unreadable body or nonempty array with no usable entries is a provider failure. Optional unknown metadata must not invalidate a usable point.
- Distinguish a building candidate, named place, street, district, city, region, postcode, country and unknown. Match type alone cannot establish precision. Never promote a street fallback to a building because the query contained a number or a score was high. Older responses lacking evidence remain selectable with unspecified precision.
- **Conservative deduplication.** Merge only identical provider feature IDs at the same point, or exactly equal coordinates with matching normalized address components and precision. Require at least street and locality for the component rule, preserving house/unit, country and postcode distinctions. For sparse entries use identical full label and point only. Conflicting known address components or precision veto merging. Normalize case, Unicode and whitespace only. Keep the highest known confidence within each duplicate group, with original order breaking ties. Preserve provider order between groups. No second call to refill the list.
- Keep distinct points even when street, number and city match. For matching street, house number and locality at distinct points, show the ambiguity hint. Disambiguate identical labels with ordinal and coordinates. Allow deliberate selection. This replaces the ticket's unsafe street-and-city collapse.

### Privacy, cost and operations

Keep the [original public-place boundary](../archive/workflow-b-map-features-design.md#45-address-search). No query text in Avandar URLs, persisted query caches, analytics, exception payloads or diagnostic logs. Never log the provider URL, key, returned labels, coordinates or response bodies. Test the real validation and error boundary as well as the mocked action. Keep saved user-selected place values separate from transient search data.

Measure aggregate outcome, latency, attempt count, 429s, empty results and precision distribution without address identifiers. Include explicit retry and selection counts. Distinguish a completed lookup from a verified location. The [Free account](https://www.geoapify.com/pricing/) shares 3,000 credits/day and up to five requests/second. Review recurring usage near 2,400 credits/day or four requests/second. These are proposed planning triggers. No subscription change or new telemetry service is required.

## Reuse in AVA-840

These are constraints for the later bulk design. They add no import UI, job tables or bulk endpoint to AVA-878.

- Share a deterministic request builder and candidate normalizer that do not depend on React, Deno environment variables or an HTTP server. Keep fetch, credentials, attempt policy and persistence with the relevant caller. Leave module placement to the builder. Never loop over the interactive route for an entire file.
- Accept user-mapped address components, with an optional per-row country or explicit single-country setting. Mixed-country files must work. Use valid structured country codes for `filter=countrycode:xx` only when authoritative. Flag conflicting or invalid country values for review. Missing country without an explicit default means worldwide. Never inherit a viewport, IP, prior row, language or workspace country. Prefer original coordinates if valid and mapped.
- Deduplicate **requests** separately from **candidates**. Key by workspace and access scope, normalized input including all location components, effective country, language, precision requested and provider/rules version. Reuse previous permitted results for unchanged rows. Preserve manual corrections and provenance. Never cache an infrastructure failure as a miss.
- Use the [asynchronous Batch API](https://apidocs.geoapify.com/docs/batch/) in groups of up to 1,000 inputs with opaque correlation IDs. Persist job state before leaving the page, resume by job ID, and retrieve results within 24 hours. Avoid duplicate submissions on uncertain responses. Isolate failed rows, reserve capacity for interactive calls, back off on throttling and count [job creation, polling and fallback credits](https://www.geoapify.com/pricing-details/).
- Skip empty rows and start at the finest level the input supports. Reuse district lookups across rows with the same full administrative context. Keep ambiguous building matches for review. Never replace a provider failure with a centroid. Label every fallback at its actual level. In the Oli example, only 25 of 93 inputs had streets. Locating 92 rows with fallbacks did not verify 92 buildings. A 0.4 cutoff alone is unsafe.
- Store permitted coordinates, precision, review status and source permanently with the dataset or linked record. Preserve [attribution on reuse](https://www.geoapify.com/geocoding-api/), including exports. Confirm standalone redistribution requirements. Obtain permission before external processing, exclude restricted rows without appropriate agreements, and send only necessary location fields. [Vendor retention](https://www.geoapify.com/data-processing-agreement/) is distinct from user storage. Dataset revision strategy, durable scheduling, review UI and automatic acceptance thresholds belong to AVA-840.

## Acceptance and verification

Write failing behavioral tests first. Mock the provider in automation. Use fresh clocks or controlled timers for timeouts. Existing test owners are named below.

| Area | Required evidence |
| --- | --- |
| Place tool | Empty New York map, annotations only, hidden or off-screen data and invalid bounds all yield worldwide mode. Real on-screen data permits a rectangle. Pan between submissions and verify new bounds. |
| AddressSearchField | Typing and IME composition send nothing. Enter and Search each submit once. Double activation, edits, late responses, retries, locale changes, closing and offline recovery never display or select a stale candidate. |
| Route and provider | Text-only callers work. Spanish, Chinese and an RTL locale send correct language codes. No implicit country filter. Accept a nine-second response. Cover stalled body, timeout then success, two timeouts, cancellation, malformed JSON, missing array, empty array, 429 and non-timeout 5xx. Count calls with the app retry policy enabled. |
| Browser and desktop | Test a serialized object and real HTTP error shapes through the adapters. Verify 504 versus 502 reaches translated UI, validation returns 400 without a refresh, genuine 401 behavior survives, and neither logs nor errors expose a synthetic address or secret. |
| Results | Collapse a repeated point with a lower score. Preserve distinct Tomás Valle points despite identical scores. Retain approximate labels, credit links, keyboard navigation, visible zero results and screen reader feedback. |
| Preview and save | Hover and focus do not persist a camera change or write a draft. Check marker cleanup, explicit off-screen navigation and touch access. Picking fills the draft. Cancel creates no row. Save retains the selected label and coordinates. |
| End to end | Update the single address case in `tests/e2e/gis-places.spec.ts` for explicit submission. Exercise a mocked timeout, retry and selection. Run just the related spec headlessly with local limits and cleanup. |

For manual acceptance, use the local function and a fresh map with Spanish UI. Submit both sample strings unchanged. Record elapsed time, attempts, label language, precision and distinct pins. Check that a deliberately typed country remains intact, and that an unrelated country works from the same map. A timeout with good advice is recoverable but is not a successful geocode. Capture results and simulated retry separately. Do not claim building accuracy without verified reference points.

Run the focused tests, formatter and forced TypeScript build at implementation time. The builder may choose component boundaries, timer utilities and exact translated wording. No schema, seed or Supabase configuration change is needed for this interactive design.
