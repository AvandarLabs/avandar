# Phase: error messages (Avandar Repo-Local)

Referenced from [`../extra-checklist.md`](../extra-checklist.md). Run it as
its own phase.

- **Gate:** the diff includes a `.ts` or `.tsx` file under `src/`, `shared/`,
  or `packages/web/` that shows an error to a user, chooses its text, or
  handles a failure that a user sees. Skip otherwise.

The skill's `error messages` phase holds the general rules. This phase adds the
checks that depend on this repo's helpers. The full convention, with examples,
is in [`docs/rules/error-messages.md`](../../rules/error-messages.md).

- **Never pass an unknown error's message to `notifyError` or
  `UntranslatedDetail`.** `detail` renders as "Details: ..." for every user,
  and errors from our API client name the function that failed. Flag
  `detail: error.message`, `detail: getMessageFromError(error)`, and
  `message: error.message`. Exceptions: 1) the text is known to describe the
  user's own data or setup in words they can act on, and the translated
  message makes sense without it; 2) the user wrote the query that failed;
  3) the code runs only in development builds.

  This is bad. The user saw
  `Details: serverApi.rpc('rpc_datasets__add_xlsx_file_dataset') failed: TypeError: Failed to fetch`:

  ```ts
  notifyError({
    title: t`Error saving dataset`,
    message: t`An error occurred while saving the dataset`,
    detail: getMessageFromError(error),
  });
  ```

  This is good, on the path where the request got no response:

  ```ts
  Logger.error(error, { devMsg: "Saving dataset failed" });
  notifyError({
    title: t`We could not confirm that your dataset was saved`,
    message: t`The connection dropped while saving. Check your internet connection, then select Save Dataset again. This will not create a second copy.`,
  });
  ```

- **Never put an unknown error's message inside a translated sentence.**
  `` t`Import failed: ${error.message}` `` shows technical text, and leaves it
  in English for every other language. Exception: a value the user knows, such
  as a file name or column name.

- **Always call `Logger.error` in an `onError` that shows its own message.**
  `useMutation` from `@avandar/query-hooks` returns right after calling a
  supplied `onError`, so nothing else logs or reports the failure. Pass the
  error object first. Exception: the mutation function already logged the same
  error.

- **Always throw a code when the UI needs to tell causes apart.** A worker or
  client that throws `new Error("Expected an XLSX workbook")` leaves the UI
  with only prose, so it cannot explain the fix in the user's language. Throw
  a typed error with a `code`, as `GoogleDriveError` does, and choose the copy
  from it. Exception: every cause has the same fix, so one message covers them.

  This is bad. The user saw "Data processing failed" and "Details: Expected an
  XLSX workbook", with no way forward:

  ```ts
  throw new Error("Expected an XLSX workbook");
  ```

  This is good:

  ```ts
  // In the reader:
  throw new WorkbookReadError({ code: "not-a-workbook" });

  // Where the copy is chosen:
  case "not-a-workbook":
    return {
      title: msg`Could not read this file`,
      message: msg`The file name ends in .xlsx, but the file is not an Excel workbook. Open it in the program that created it, save it as an Excel workbook (.xlsx), then upload it again.`,
    };
  ```

  Do not ask for a fix button here. The app cannot recover a workbook from a
  file that is not one, and "Try again" would fail the same way.

- **Follow the video producer's pattern when you recommend a one-click fix.**
  `createProposedFitFixesFromIssues.ts` tests each fix against the check that
  failed, drops the ones that do not help, and keeps at most three.
  `ProposedFitFixesList.tsx` shows what each one changes beside its "Apply
  fix" button, and shows nothing when there are none. Flag a list of more than
  three fixes, since the user then has to work out which one to trust.
  Exception: a single fix needs only a button that says what it changes, not a
  list.

**Find candidates:**

```bash
git diff --name-only -z --diff-filter=d <base>...HEAD -- '*.ts' '*.tsx' \
  | xargs -0 grep -nE \
    'notifyError\(|UntranslatedDetail|getMessageFromError|onError|(error|err|e)\.message|Callout\.Error'
```

A hit is a place to look, not a finding. Read what reaches the screen before
you flag it.
