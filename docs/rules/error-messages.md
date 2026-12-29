# Error messages

These rules cover any text a person sees because something failed: a toast, an
inline alert, a field error, an empty state, or a full-page error. For
translation mechanics, see [`i18n.md`](i18n.md).

## Tell the user three things

1. **What failed**, in terms of what they were doing: "Could not read this
   file", not "Data processing failed".
2. **Why**, in plain words: "The connection dropped while saving."
3. **How to fix it**: a step they can take now, such as "Check your internet
   connection, then save again."

The title usually carries the first, and the message the other two. A short
field error can cover all three in one sentence: "Two statuses have the same
name. Give each one its own name."

When the cause is unknown, say what failed and give the best next step: "Your
statuses were not saved. Try again in a moment." Do not invent a cause.

When the outcome is unknown, say so. A dropped connection can hide a save that
worked, so "Your dataset was not saved" may be false.

If the user cannot fix it, name who can: "Ask a workspace admin for access."

## Keep technical text in the logs

Function names, RPC names, error class names such as `TypeError`, table names,
error codes, and stack traces go to the logger. The user never sees them.

- Log the original error, not just its message, wherever the failure is
  caught: `Logger.error(error, { devMsg: "Saving dataset failed" })`.
  `useMutation` from `@avandar/query-hooks` does not log or report an error
  when you pass `onError`, so log it there.
- Do not pass an unknown error's `error.message` to the user, whether as the
  message, inside a translated sentence, or as the `detail` of `notifyError`
  or `UntranslatedDetail`. The "Details:" label does not make it readable.
- Use `detail` only for text known to be about the user's own data or setup,
  in words they can act on. The translated message must make sense without it.

There are two exceptions:

- A user who wrote the code that failed needs the engine's message. Show the
  database's error for a query they typed.
- Development builds may show technical text, as `GenericError.tsx` does.

## Choose the message from an error code

Pick copy from a stable code, hint, or error class. Never match on the text of
`error.message`, which changes without warning. Give each cause its own message
when the fix differs, and end with a fallback for everything else.

If the code that throws knows the cause, have it throw a typed error or code
that the UI can branch on. These do it well:

- [`SaveErrorCallout.tsx`](../../src/views/OntologyDesignerApp/ConceptMetaView/EditStatusesModal/EditStatusesForm/SaveErrorCallout.tsx)
- [`getGoogleSheetImportErrorCopy.ts`](../../src/views/DataManagerApp/DataImportView/GoogleSheetsImportView/getGoogleSheetImportErrorCopy.ts)
  (its specific codes, not its generic fallback, which gives no next step)

## Offer a one-click fix whenever one is possible

If the app can fix the problem, give the user a button that does it. Do not
make them carry out steps the app could do for them.

A fix is possible only when all of these are true:

- The app can work out the corrected state without asking the user for
  anything.
- The app has checked that the fix works, by running the check that failed
  against the corrected state.
- The user has permission to make the change.
- The fix does not discard the user's work.

When one is possible:

- Apply it only when the user clicks. Never change their work silently.
- Say what will change: "Use weight 400 (Regular)", not only "Fix".
- Offer at most three, best first. If a fix solves only part of the problem,
  say how much.
- Keep the written explanation. The button replaces the manual steps, not the
  reason.

When none is possible, show instructions and no button. Do not show a disabled
fix button, or one that cannot work.

"Try again" is a fix only when the same action could succeed next time, such as
after a dropped connection. If a visible control already does it, name that
control instead of adding a second button.

The video producer is the model to copy.
[`createProposedFitFixesFromIssues.ts`](../../apps/ava-video-producer/src/videoThemeEditor/FontFitStatus/proposedFitFixes/createProposedFitFixesFromIssues.ts)
tests and ranks each fix, and
[`ProposedFitFixesList.tsx`](../../apps/ava-video-producer/src/videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList.tsx)
shows each one with its own "Apply fix" button.

## Examples

### The connection drops while saving a dataset

Bad: it shows a function name and an error class, gives no readable reason, and
offers no next step.

> **Error saving dataset**
>
> An error occurred while saving the dataset
>
> `Details: serverApi.rpc('rpc_datasets__add_xlsx_file_dataset') failed: TypeError: Failed to fetch`

Good: the technical text is logged, and the message admits that the save may
have worked.

> **We could not confirm that your dataset was saved**
>
> The connection dropped while saving. Check your internet connection, then
> select Save Dataset again. This will not create a second copy.

The Save Dataset button is already beside this alert, so the message names it
and adds no "Try again" button. The last sentence is true only because a retry
reuses the same dataset id. Check a promise like that before you make it.

### An uploaded file is not a real Excel workbook

Close, but it stops at the reason, and it puts that reason in the untranslated
details line.

> **Could not read file**
>
> Data processing failed
>
> Details: Expected an XLSX workbook

Good: it tells the user how to get a file that works.

> **Could not read this file**
>
> The file name ends in .xlsx, but the file is not an Excel workbook. Open it in
> the program that created it, save it as an Excel workbook (.xlsx), then
> upload it again.

No automatic fix is possible, because the app cannot recover a workbook from a
file that is not one. "Try again" would fail the same way, so there is no
button.

### Skipping too many rows leaves no data

Here a fix may be possible. If "Number of rows to skip" is 40 and the sheet has
12 rows, the app can read the sheet again with 0 rows skipped. Offer the button
only if that finds data.

> **No rows left to import**
>
> This sheet has 12 rows, and the import is set to skip 40.
>
> Button: **Stop skipping rows**

If it still finds no data, leave the button out and ask the user to check that
the sheet is not empty.
