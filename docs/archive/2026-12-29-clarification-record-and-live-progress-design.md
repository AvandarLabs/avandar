# Clarification records and live progress in chat

- **Issue:** AVA-1021.
- **Status:** the design was approved by Pablo on 2026-12-29. This written
  spec is self-approved by its author.
- **Repository:** `avandar`, base branch `develop`.
- **Delivery:** one pull request with everything below.

## 1. Outcome

When Avandar asks a question and the user answers it, the chat keeps a
record of both: the question, then the answer, in dimmed text with no
bubble. The question no longer disappears with its card, and it never shows
twice.

While Avandar works, the chat always says what is happening in plain words.
The user never sees an empty reply, or moving dots with no explanation.

| Today | After this change |
| --- | --- |
| The question vanishes with its card, unless the reply happened to repeat it | The question stays, above the answer |
| An answer looks like a message the user typed | An answer is a dimmed record on the assistant's side |
| Two buttons put a technical sentence in the user's bubble | They leave a dimmed record in plain words |
| Dots move with no words | Words beside the dots say what is happening |
| A failed reply shows moving dots forever, also after a reload | It says that Avandar could not answer, with "Try again" |

This covers every chat path: the `chat` edge function, the data agent online
and offline, and the case type wizard online and offline.

## 2. The record

### 2.1 What is stored

A new module, `ChatActionRecord`, owns one value at
`metadata.custom.actionRecord` of a user message. It follows
`AgentQueryResult`: a versioned zod schema, a way to write it, and a way to
read it that returns undefined for anything invalid.

```ts
type ChatActionRecord =
  | {
      version: 1;
      kind: "clarification-answer";
      /** The question on the card. Absent when read from an older answer. */
      question?: string;
      answer:
        | { kind: "picked"; text: string }
        | { kind: "typed"; text: string }
        | { kind: "none-of-above" };
    }
  | { version: 1; kind: "different-lookup" }
  | { version: 1; kind: "fix-failed-query" };
```

The record holds kinds, not finished sentences, so its words follow the
app's language when the user changes it.

| The user does this | Record | What the message sends |
| --- | --- | --- |
| Picks one or more options, or stored values | `clarification-answer`, `picked`, with the labels the card showed, joined with ", " | Unchanged: `[Clarification answer: ...]` |
| Types their own answer | `clarification-answer`, `typed` | Unchanged |
| Picks "None of the above" | `clarification-answer`, `none-of-above` | Unchanged |
| Asks for another search on a failed lookup card | `different-lookup` | Unchanged |
| Asks to fix a failed query | `fix-failed-query` | Unchanged |

An answer the app matched on its own stays hidden and gets no record.

### 2.2 How a message becomes a record

`ChatActionRecord.getFromMessage({ metadata, content })` returns the first
of these:

1. A valid stored record.
2. A stored `clarificationPresetLabel`, as `picked`. Answers saved before
   this change have it. New messages stop writing it.
3. The text of a complete clarification answer, read by
   `getClarificationAnswerFromContent`.
4. Undefined. The message is an ordinary bubble.

An invalid stored record falls through to 2, 3, and 4. Text that starts like
an answer but is not complete, such as `[Clarification answer: incomplete`,
reaches 4 and stays in its bubble. A complete answer line that a user types
by hand reads as an older answer. That already happens today.

Records 2 and 3 have no question, so they show only the answer line. An
older message sent by one of the two buttons has nothing that marks it, so
it stays a bubble.

### 2.3 What it looks like

- It sits on the assistant's side, full width, with no bubble, border, or
  fill.
- A small check icon starts the row. It is decorative, so it is hidden from
  screen readers.
- Text has the size of chat text (14px). The question is `neutral.6` and the
  answer is `neutral.7`. On the chat ground they reach 5.81:1 and 8.26:1.
- Line breaks in a question or a typed answer are kept.
- The row carries `data-testid="chat-action-record"`.

| Record | Words |
| --- | --- |
| `picked` | You chose "{answer}" |
| `none-of-above` | You chose "None of the above" |
| `typed` | You answered "{answer}" |
| `different-lookup` | You asked to search your data a different way |
| `fix-failed-query` | You asked to fix the error |

The question, when there is one, is the line above.

### 2.4 Matching words on the buttons

The buttons and the heading use the same plain words as the record.

| Place | Now | After |
| --- | --- | --- |
| Failed lookup card | Retry lookup | Search again |
| Failed lookup card | Try a different lookup | Search a different way |
| Failed query banner, heading | That query failed | Something went wrong with your results |
| Failed query banner, button | Regenerate with the error | Fix the error |

## 3. Showing the question once

The assistant's reply often repeats the question, and sometimes it is blank
because the card carried the question. For a reply that repeats the question,
the transcript decides this while it draws and nothing stored changes; the AI
still receives every message.

An assistant message is not drawn when all of these are true:

1. Every part of it is text. A reply that holds a result or a dashboard card
   always stays.
2. The next message, skipping hidden view-change messages, answers a
   question card. That is a `clarification-answer` record (stored or read
   from an older answer), an automatic match, or a `different-lookup`
   record.
3. Its text, trimmed, is empty. Or the next message is a
   `clarification-answer` record with a question, and the text equals that
   question, trimmed.

A failed, stopped, or still-running reply is never hidden this way.

On a reply marked as an offline answer, the status lines that older offline
replies start with (`_(Writing query…)_`) are removed before step 3.

When a completed turn has no text or card parts of its own and only opened a
question card (on any chat path), the browser marks that assistant message
with browser-only `metadata.custom.askedOnCard: true` (never sent to a model,
logged, or included in a title request). That blank settled reply is not
drawn while the card is open or if the user skips the card by sending
something else, live and after a reload. Repeated-question replies that carry
text are still hidden at draw time without altering stored text.

What stays, and why:

- A reply that has the question plus other text stays, because hiding it
  would lose the other text. The question then shows in both places.
- A reply followed by an older answer with no stored question is hidden only
  when it is blank, because there is nothing to compare it with.
- The regular chat already hides the reply that asks a stored-values
  question (`applyChatTurnResponse`). That does not change. The record now
  shows its question once the user answers.

A hidden reply has no "Try again" button. The reply that follows the answer
has one.

## 4. Words while Avandar works

### 4.1 Opening words

The words appear with the dots as soon as a reply starts. They come from the
user message just before the reply, skipping view-change messages.

| What the user just did | Words |
| --- | --- |
| Answered a question card | Using your answer… |
| Nothing: the app matched a stored value | Found a match in your data. Working on your answer… |
| Asked to search a different way | Looking through your data another way… |
| Asked to fix the error | Fixing the error… |
| Sent any other message, in the case type wizard | Working on your case type… |
| Sent any other message | Working on your question… |

### 4.2 Live steps

As the turn runs in the browser, each step replaces the words before it. The
chat shows one line that changes, not a list.

| What starts | Words |
| --- | --- |
| Loading the list of datasets | Looking at your datasets… |
| The assistant takes its turn to decide | Working out how to answer… |
| The assistant looks up stored values | Checking the values in your data… |
| The assistant runs a query, or the Data Explorer runs an applied one | Getting the results from your data… |
| The assistant goes on after a failed query | That did not work. Trying another way… |
| The assistant goes on after a query with no rows | Nothing matched. Trying another way… |
| The assistant prepares a dashboard block | Getting this ready for your dashboard… |
| The assistant uses a plugin | Using one of your plugins… |
| A question that needs the user's decision is open: a privacy question, or the offer to answer offline | Waiting for your OK… |
| The offline models load | Getting the offline assistant ready… |
| The offline case type wizard reads the message or writes its reply | Working on your case type… |

The two "Trying another way" lines show only when the assistant really takes
another turn. After the last query an answer may run, the turn ends and
neither line shows.

What each path can show:

| Path | Steps |
| --- | --- |
| Data agent, online | All but the offline models |
| Data agent, offline | All but plugins. Its model runs on the device, so the only privacy question is the one about the message itself |
| `chat` edge function | A privacy question, the offline offer, and the results of a query it applied in the Data Explorer. The server reports nothing while it works, so the opening words stay until the reply arrives |
| Case type wizard, online | As the row above |
| Case type wizard, offline | A privacy question about the message, datasets, offline models, its own work, writing a query ("Working out how to answer…"), running it, and a failed query |

### 4.3 Rules

- A step shows only when its work starts. No step runs on a timer.
- When no step arrives, the opening words stay. The words are never blank.
- Each line stays at least half a second, so quick steps do not flicker. If
  several steps pass in that time, the latest one shows next. This delays
  only words. A finished reply shows at once.
- "Waiting for your OK…" and "Getting the offline assistant ready…" cover
  the step that was showing. When they end, that step returns.
- When one line has shown for 10 seconds, a second line adds "Still working
  on this…". It does not show while Avandar waits for the user.
- Screen readers hear each line through a polite status region. The dots are
  decorative.
- A step is one id from a closed list. It never holds a question, an answer,
  a dataset name, a column name, or a value.
- Steps live in browser memory, keyed by the id of the reply being written.
  A turn removes its step when it succeeds, fails, or stops. A turn the user
  left reports nothing more, so a step cannot appear in another chat.
- Steps are never saved with the chat, logged, or sent to a model.

### 4.4 The offline wizard's old status lines

The offline case type wizard starts each reply with lines such as
`_(Writing query…)_`. Live steps replace them, so new replies no longer
contain them. Older saved replies keep theirs.

## 5. A reply that fails

A blank assistant reply (no parts or only whitespace text) that is not
running, is not hidden by section 3, and is neither waiting above its own
active question card nor marked `metadata.custom.askedOnCard: true` shows:

> Avandar could not answer this time. Try again in a moment.

"Try again" is below it. Turns that really failed or were stopped
(`incomplete`, or blank without `askedOnCard`) still show the failure text
and "Try again", live and after a reload. This also covers saved chats, where
the reason was never stored, and a reply that stopped because the user
switched to another chat while it ran. The text names no cause, because none
is known.

It is display only. The message stays empty, so nothing about the failure
reaches a model or the chat's title. The hosted data agent already replies
with its own text when it fails, and that does not change.

## 6. Privacy

A stored question and its labels can hold real values that a hosted model
only knows as placeholders. They stay in the thread metadata in this
browser.

- Every request to a hosted model is built from message content. No code
  that builds one reads `actionRecord`.
- The wire text of an answer does not change, placeholders included.
- A test sends the next message, the recap after a reload, and the chat
  title request, and checks that none contains the stored question or label.

## 7. Structure

| Unit | Does | Used by |
| --- | --- | --- |
| `ChatActionRecord` | Writes and reads the stored record | The three senders, the transcript, the opening words |
| `ChatActionRecordRow` | Draws a record | `UserMessage` |
| `isReplyCoveredByAnswer` | Decides section 3 from the messages and an index. Pure | `AssistantMessage` |
| `ChatTurnStep` | The closed list of step ids | Everything below |
| `ChatTurnProgressStore` | Holds the current step for each running reply | The reporter and `AssistantProgress` |
| `createChatTurnProgressReporter` | One turn's way to report steps. Ignores a turn the user left | `createChatModelAdapter`, which passes it down the turn |
| `createAgentStepListener` | Turns the agent's own events into steps. Pure | The data agent conversation, online and offline |
| `getOpeningStepFromMessages` | Picks the opening words. Pure | `AssistantProgressBody` |
| `AssistantProgress` | Draws the dots and the words, with the half-second and 10-second rules | `AssistantMessage` |

The reporter is optional everywhere below the adapter. A caller that passes
none, such as an eval or a unit test, behaves as it does today.

## 8. Tests

- **Record:** each kind of answer, both buttons, older answers, invalid
  records, malformed text in a bubble, and a round trip through the saved
  chat.
- **Showing the question once:** blank reply, same question, different text,
  a card in the reply, a view change in between, older offline status lines,
  an automatic match, and an older answer.
- **Privacy:** section 6.
- **Steps:** the right step for the right work, in order, on each path. The
  step is gone after success, failure, and a stop. No step is in the saved
  chat or in a request.
- **Words:** each opening line, the half-second and 10-second rules, and the
  return to the step before an interruption.
- **Failed reply:** while running, after a failure, and after a reload.
- **End to end:** a reply that does not contain the question, with the record
  checked before and after a reload; the "Search a different way" record; and
  a slow reply that shows its words.

## 9. Documentation

- `docs/ai-agent/decisions.md` gains D46 (the record) and D47 (live
  progress), attributed to Pablo, 2026-12-29, naming AVA-1021, each with its
  rejected alternatives.
- `docs/ai-agent/README.md` says "D01 to D47".
- `docs/ai-agent/architecture.md` describes the record and the live steps
  beside the question card paragraph in section 3.

## 10. Left out

| Left out | Why |
| --- | --- |
| Progress from the server while the `chat` edge function works | It needs a streaming response and a server change |
| Names of datasets, columns, or values in the words | They could be private, and plain steps are enough |
| A growing list of steps | One line is calmer to read |
| A Stop button | Separate work |
| Rewording the questions the AI writes | It needs a prompt change and an eval |
| The model's own reasoning text | Both agent models run with reasoning off, so there is none to show |
| The explanation of a failed query, and results that stay blank | AVA-669 owns the result card |

## 11. Decisions

Pablo made every choice below on 2026-12-29, except the ones marked
"Author" or carrying another date.

| Decision | Chosen | Rejected |
| --- | --- | --- |
| How an answer looks | A dimmed question and answer with no bubble | The question, then the answer in the user's bubble |
| When a repeated question is hidden | While drawing, from the messages as stored. The issue proposed marking the reply when the answer is sent | Marking at save. It misses older chats, and it changes stored data for a display rule |
| The hidden reply that asks a stored-values question | Stays hidden, as long as a wait always has words | Showing it |
| Blank data agent replies | Hidden only when completely blank | Leaving a gap |
| Older offline status lines | Ignored when comparing a reply with the question | Showing the question twice |
| Older messages from the two buttons | Stay bubbles | Guessing from their text |
| Words on records and buttons | Plain words, the same on both | Plain records with the old buttons, or the old words on both |
| Opening words for ordinary messages | Included | Only for the waits this issue adds |
| The failed reply | Fixed here | Leaving it to AVA-669 |
| Live steps | Added to this issue. The recommendation was a separate issue | A separate issue |
| Where steps come from | The browser only | A server change that streams steps |
| How steps show | One line that changes | A list that grows |
| Delivery | One pull request. The recommendation was one for each part | Separate pull requests |
| Decision log | Author: two entries, D46 and D47, because each has its own rejected alternatives. The issue named only D46 | One entry for both |
| An empty reply that was stopped, not failed | Author: shows the same text as a failed one. A saved chat cannot tell them apart, and "Try again" is right for both | A second message that a reload would lose |
| The offer to answer offline | Author: also shows "Waiting for your OK…", because the turn waits for the user | Leaving the opening words over an open offer |
| A blank reply that only asked a question card, once skipped | Product owner (2026-12-30): mark completed blank question-card replies with browser-only `metadata.custom.askedOnCard: true` across every chat path so skipping the card draws nothing live and after a reload; failed or stopped turns keep the failure text and "Try again" | Leave it to a later issue |
