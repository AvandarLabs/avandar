# Chat language: design

Status: self-approved on 2026-12-29. The design was approved by the user
(D7). The user chose to skip a separate review of this written spec (D8).

Issue: AVA-866, "Chat mixes languages: English system copy, card buttons, and
thread titles inside a Spanish conversation".

## 1. Problem

A person writes to the chat in Spanish while the app is in English. The model
usually answers in Spanish, but the text around the answer does not agree
with itself:

- Sentences we wrote, such as "I ran the query, but no data matched it.",
  appear in English next to a Spanish answer.
- The thread title is in English, because the title prompt asks for the app
  language.
- The model has no general rule about which language to answer in. Only the
  saved-map rules mention it.

## 2. The rule

| Text | Language |
| --- | --- |
| Anything the assistant says in the thread: answers, clarification questions and their options, fixed sentences, and the thread title | The conversation language |
| Everything around it: card buttons, counters, progress labels, banners, pop-ups, toasts | The app language, through Lingui |

The **conversation language** is the language of the last message the person
typed.

- Text typed into a clarification card counts as typed.
- A clicked option, a view-change line, the hidden line that opens the case
  type wizard, and any other line fully inside square brackets do not count.
- When that message is too short to tell, the typed message before it
  decides, and so on back through the thread.
- When nothing is clear, the app language is used.

A fixed sentence follows this rule with no exceptions, including one that
names a button. In a Spanish conversation inside an English app, "Download
them from the Offline button" uses the Spanish name for the button while the
button itself says "Offline". The user approved this (D7).

Card buttons and counters ("Clarification 1 of 3", "None of the above",
"Confirm") are already translated and already follow the app language. They do
not change.

## 3. Scope

In scope: hosted chat, offline chat, the opt-in data agent, and the case type
wizard's prompt.

Left to AVA-894, which also covers the wizard's language:

- Attribute names in a case type draft. The wizard keeps turning column names
  into readable names as it does today.
- The wizard's step counter.
- The message shown after a case type is created.

The wizard change here is limited to what the rule in section 2 needs. Whoever
picks up AVA-894 should build on `ReplyLanguageRules.ts` (section 4.5) rather
than add a second language rule.

Not in scope: translating dataset names, column names or stored values;
rewriting titles or replies that are already stored; adding languages.

## 4. Design

### 4.1 Detecting the language

`getLanguageDetectionFromText(text)` in `src/i18n/` returns a 3-way
classification: `{ kind: "supported", locale }` for one of the app's 8
locales, `{ kind: "unsupported" }` when the text has clear evidence of a
language the app does not translate, or `{ kind: "unknown" }` for "not sure".
`getSupportedLocaleFromText(text)` wraps it and returns the locale or
`undefined`. Both run in the browser, so they also work offline and when the
model fails.

- **Script first, by majority.** The detector counts Latin words, Arabic-script
  letters (excluding Arabic-Indic and Extended Arabic-Indic numerals), Han
  characters, Japanese kana and Korean Hangul, and other non-Latin letter
  scripts (requiring at least 2 letters). Every script branch requires a strict
  majority over all competing scripts, with unsupported scripts checked before
  Arabic and Han, so an isolated Arabic, Chinese, or Japanese name inside
  English or Russian prose does not flip the language and ties fall through to
  `unknown`. Arabic letters mean Arabic unless Persian or Urdu letters appear
  (which return `unsupported`). Chinese text is Simplified or Traditional by
  unique character counts; equal counts or neutral Han return `unknown`. Kana,
  Hangul, or other unsupported scripts outweighing all competing scripts return
  `unsupported`.
- **Then common words.** Each of English, Spanish, Portuguese, French and
  Swahili has a list of everyday function words, alongside an `unsupported`
  list for common European and Indonesian words. Before word tokenization,
  short 2- or 3-letter uppercase codes (such as "LA", "TX", "ER") and 2- or
  3-letter capitalized name openers followed by a multi-letter capitalized word
  (such as "El Paso", "Los Angeles", "De La Cruz", "São Paulo") are stripped so
  lists of place names or codes do not accumulate score while English questions
  opening with pronoun "I" (such as "Can I", "Do I", "Did I") are kept. A word
  shared by several languages (such as "plus") is listed under each, so it
  favors none. "per" is omitted because it is common in technical phrases;
  "non", "die", and "er" appear only in the unsupported list. Spelling clues
  are tested against the
  unstripped text once at least one common word for that language matches,
  preserving French elisions before uppercase acronyms (such as "l'IA" or
  "l’URL") while keeping stripped names and accented names alone from forcing a
  locale.
- **Never guess.** A tie, a score of zero, or a single matched word shorter
  than 4 letters (score 1) returns `unknown`, keeping short place names, state
  and OS codes, and domains from forcing either a supported or unsupported
  classification. A clear win for the `unsupported` list returns `unsupported`.

Measured on all 29,088 nonempty raw `msgstr` values in the eight PO catalogs.
Length bins count Unicode whitespace-separated tokens; each locale's raw catalog
is its expected language, and `unsupported` counts as wrong:

| Length | Wrong language | Right language | Not sure |
| --- | --- | --- | --- |
| 6 words or more | 0.4% or less | 87.2% to 97.5% | the rest |
| 3 to 5 words | 0.3% or less | 29.2% to 96.5% | the rest |
| 1 or 2 words | 0.1% or less | 2.2% to 89.5% | the rest |

Compared with the previous detector on this same corpus, eight French strings
move from French to unknown. One raw French ICU plural template moves from
unknown to unsupported: `, {ignored, plural, one {# non appliqué} other {# non
appliqués}}`. Its mutually exclusive branches are not rendered together. The
rendered examples `, 1 non appliqué` and `, 3 non appliqués` remain unknown.
This reproducible raw corpus differs from the reported 28,375-string sample.

Interface text is not a chat corpus. Ambiguous phrases such as "er visits vs er
admissions" use the app fallback, and repeated standalone French "non" without
other French evidence can be classified as unsupported. Lowercase city lists
or multi-word names with lowercase prepositions can still score above 1.

Three ready-made libraries were tried on 56 short messages before this. They
got 40 to 51 right, confused short Spanish and Portuguese, and did not handle
Swahili reliably.

### 4.2 Conversation language

`getConversationLocaleFromMessages({ messages, replyText })` applies section 2
to a thread using `getLanguageDetectionFromText`. When the model wrote text for
this reply, that text is checked first, so a sentence joined to an answer
always matches the answer. Walking backwards through typed messages continues
only past `unknown` results and stops on the first `supported` or `unsupported`
result, returning `undefined` on `unsupported` so callers fall back to the app
language instead of keeping a previous turn's locale. Before detection it
removes code, mentions, offline progress labels, and quoted values: double,
guillemet, corner, and boundary-aware straight (`'...'`) and curly (`‘...’`)
single quotes (preserving contractions, French elisions, and plural
possessives).

`loadConversationI18n(...)` returns a Lingui instance for that language. It
returns the app's own instance when the languages match, when the language is
unclear, or when the translation file fails to load (the failure is logged).
Runtime catalog loads are wrapped with `runUntilAborted` and abandonment checks
so stopping a turn interrupts an in-flight download. The web app's service
worker is already configured to cache these files, so they are expected to load
offline.

### 4.3 Fixed sentences

The chat's fixed copy is split in two:

- **Reply copy**: sentences the assistant says. Built by a function that takes
  a Lingui instance, so the same sentence can be produced in any language.
- **App copy**: progress labels and the offline fallback dialog. Unchanged.

The reply copy is chosen at two points:

1. **When a turn starts**, from the typed messages. This covers "(Message not
   sent.)", the offline replies, and every fixed reply of the data agent.
2. **When a hosted or offline-pipeline reply is applied**, from the reply text
   and then the typed messages. This covers the query outcome, approval,
   dashboard and map sentences.

Seven map sentences that read the app language directly move into the reply
copy. This changes the dashboard confirmations PR 380 shipped in the app
language (D1).

### 4.4 Sentences the server writes

The server has four fixed English replies: no query was produced
(`query_not_generated`), no case types were created (`case_types_not_created`),
the introduction to a case type draft (`case_type_draft_ready`), and the legacy
map fallback when a `Map` tool call is rejected on a client that does not
accept dashboard maps (`map_not_added`). `ChatResponse` gains an optional
`fixedReply` field that names which one it is. The browser then shows its own
translation. `assistantText` keeps the English sentence, so a tab opened before
the release keeps working. This follows the existing `mapUnavailable` field.

### 4.5 Hosted prompts

A new module, `prompt/ReplyLanguageRules/ReplyLanguageRules.ts`, holds the
rule for the model. It is inserted at one place in `runChatTurn.ts`, so
`buildSystemPrompts.ts` is not touched. `DASHBOARD_MAP_RULES` and the
versioned data agent prompts are not touched either.

The rule covers replies, query summaries, clarification questions, their
reasons, placeholders and made-up options, and titles and text written for
charts and dashboard blocks. It says to copy dataset names, column names,
stored values, candidate values and SQL literals exactly.

**The wizard** uses its own prompt, so the module also builds a version for
it. The wizard speaks before anyone has typed, so the browser sends the app
language in a new optional `appLocale` request field, for wizard sessions
only. The prompt uses it until the person types something. The rule covers
the questions, options, replies, and the draft's name, description and
statuses. Two sentences in the existing wizard prompt change so that the fixed
English opening and the default options "Volunteer" and "Donor" are
translated.

### 4.6 Offline prompts

The browser builds the offline prompts, so it can name the language:

| Conversation language | Added to the prompt |
| --- | --- |
| English | Nothing |
| Another supported language | "Write in Spanish", by name |
| Unclear, app not in English | Use the language of the question, or the app language if that is unclear |
| Unclear, app in English | Nothing |

Small models are sensitive to prompt length, so an English conversation keeps
the exact prompt it has today.

### 4.7 Data agent

The current prompt, `data-agent-v7`, already says to answer in the user's
language. It is not changed. Only the agent's fixed replies change.

### 4.8 Thread titles

This reverses the decision in the archived phase 1c design to write titles in
the app language (D6).

- A new prompt version, `chat-title-v2`, writes the title in the language of
  the person's message and uses the given locale only when that is unclear.
- `chat-title-v1` stays available for tabs that are already open.
- V2 omits the app's placeholder title from the model prompt. A blank reply
  keeps the placeholder until the next answer.
- The excerpt sent to the title model now uses the last typed message instead
  of the last user-role line, which can be a clicked option or a hidden line.
  It is still chosen from the messages the consent filter kept, and it still
  goes through the turn's mask.
- The locale sent with the request is the detected conversation language, or
  the app language when nothing is clear.

### 4.9 Sentences sent by a button

"That query failed. Please fix the SQL and try again." and the message that
restarts a failed value lookup are sent as if the person wrote them. They go
out in the conversation language after its catalog loads. Before the first load,
`useConversationI18n` uses the app language; during a later transition it keeps
the previously loaded language. A failed load falls back to the app language.
Both actions do nothing while a turn is running.

### 4.10 Written rule

`docs/rules/i18n.md` gains a short section with the table from section 2, so
the next fixed sentence added to the chat goes into the reply copy.

## 5. When something fails

| Situation | Result |
| --- | --- |
| Language unclear | App language |
| Language not supported, such as German | Fixed sentences use the app language. The hosted model still answers in German. |
| Translation file fails to load | App language. The error is logged. |
| Old browser tab, new server | English server sentences, titles in the app language, as today |
| New browser tab, old server | The title request is refused and the chat keeps its placeholder title. Server sentences and the wizard's opening question stay in English, as today. |

**Release order:** the edge function goes out before the web app.

## 6. Known limits

- During a language transition, a button can send the previously loaded language.
- In an unsupported language, a button sentence goes out in the app language.
  The model may then switch to the app language for the next answer.
- In an English app, an offline model is not told to use an unsupported
  language.
- A suggestion clicked in an empty chat is sent in the app language and counts
  as typed, because the thread does not record the difference.

## 7. Testing

Unit tests, written first:

- Detection: short messages in all 8 languages, Spanish and Portuguese
  lookalikes, unsupported languages, and text that must be "not sure".
- Conversation language: each kind of line that must be skipped, falling back
  to an earlier message, and reply text winning over typed text.
- Reply assembly: a Spanish thread in an English app gets Spanish fixed
  sentences while progress labels and the fallback dialog stay in English.
- Server: the rule is in the hosted prompt and in the wizard prompt, and each
  of the four `fixedReply` values is set.
- Titles: v1 is unchanged, v2 asks for the message's language, and the excerpt
  skips clicked options without including an excluded message.

A real model is run with Spanish questions, and a real browser is run
headless with an English app and Spanish messages: a query with no results, a
clarification, a dashboard chart, a thread title, and the wizard. Screenshots
are the record.

## 8. Overlap with other work

- **AVA-873** is restructuring the same reply functions on another branch and
  adds fixed sentences of its own. Whichever merges second moves AVA-873's
  assistant sentences into the reply copy.
- **AVA-836** edits `buildSystemPrompts.ts`. This work does not.
- **AVA-894** is described in section 3.
- **AVA-871** shipped in PR 380. Its confirmations change language here (D1).

## 9. Decisions

Each question was sent through the Coordinator and answered by the user. The
user gave no reasons, so reasons are marked as unstated.

| ID and scope | Question and options | Recommended and why | User chose | Rejected alternatives | Followed recommendation? | Rationale and impact |
| --- | --- | --- | --- | --- | --- | --- |
| D1, fixed sentences | Which language does a fixed sentence use when it is the whole reply? A: conversation. B: app. | A. The same sentence never changes language depending on whether the model also wrote something. | A | B, which would keep PR 380's confirmations in the app language | Yes | Reason unstated. Changes PR 380's dashboard confirmations. |
| D2, detection | Where does the conversation language come from? A: the browser detects it with a small word list that can answer "not sure". B: the model reports a language code. C: the model writes the sentences in advance. | A. No server change, and it works offline and when the model fails. | A | B, C | Yes | Reason unstated. No new dependency. |
| D3, unsupported languages | What if there is no translation for the language? A: app language. B: always English. | A. | A | B | Yes | Reason unstated. |
| D4, last message | What counts as the last message? A: the last typed message, with fallbacks. B: whatever is last in the thread. | A. A clicked option can be a data value in another language. | A | B | Yes | Reason unstated. Defines section 2. |
| D5, scope | Which chats are covered? A: hosted, offline, and data agent, with the wizard limited to fixed replies and the title. B: all of A plus the wizard's prompt. C: hosted only. | A. AVA-894 already covers the wizard prompt's language. | B, with the instruction to record the AVA-894 overlap and keep the wizard change as narrow as the rule needs | A, C | No | Reason unstated. Adds the wizard part of section 4.5 and the `appLocale` field. |
| D6, titles | Reverse the recorded decision to write titles in the app language? A: yes, with a new prompt version. B: yes, keeping v1 and sending the detected language. C: no. | A. A wrong detection cannot force the wrong language. | A | B, C | Yes | Reason unstated. Supersedes the "Titles" section of the archived phase 1c design. |
| D7, design approval | Approve the design? A: as written. B: approve, but sentences that name a button stay in the app language. C: change something else. | A. One rule with no exceptions. | A | B, C | Yes | Reason unstated. The user was told that a sentence can name a button differently from its label, and about the release order. |
| D8, spec review | Does the user review this written spec before planning? The options offered were not passed on to the author. | Not passed on | No | Review before planning | Unknown | Reason unstated. The author reviews the spec and marks it self-approved. |
