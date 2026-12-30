# Error Messages Checklist

Use this checklist when the diff adds or changes what a person sees after
something fails, or the code that decides it. That includes toasts, inline
alerts, field errors, error pages, and `catch` blocks or `onError` handlers
that feed them. It judges what the message says and offers. Translation,
naming, and file layout belong to other phases.

Skip text that only developers read: log lines, thrown errors that are never
rendered, test output, and UI shown only in development builds.

- **Never show technical text to the user.** Function and RPC names, error
  class names (`TypeError`), table names, error codes, file paths, and stack
  traces mean nothing to them and hide the part they need. Flag a rendered
  `error.message`, `String(error)`, or `error.stack` whose text the code does
  not control, including one placed under a "Details" label.
  Exceptions: 1) the error comes from code the user wrote, such as a database
  error for a query they typed; 2) the message comes from an error type whose
  every message is written for users; 3) the text is known to describe the
  user's own data or setup in words they can act on, and the main message
  makes sense without it.

  This is bad:

  ```ts
  onError: (error) => {
    showError({
      title: "Error saving report",
      message: error.message, // api.call('save_report') failed: TypeError
    });
  };
  ```

  This is good:

  ```ts
  onError: (error) => {
    logger.error(error);
    showError({
      title: "We could not confirm that your report was saved",
      message:
        "Check your internet connection, then select Save again. " +
        "If it keeps failing, contact support.",
    });
  };
  ```

- **Always log the original error when the UI shows friendlier text.** The
  message no longer holds the technical cause, so without a log nobody can
  diagnose the failure. Pass the error object, not only its message, to keep
  the stack and `cause`. Exceptions: 1) the code rethrows the error, or passes
  it to a caller or wrapper that you have confirmed logs it; 2) the failure is
  expected input validation, such as an empty required field.

- **Always say what failed, in terms of what the user was doing.** "Data
  processing failed" and "An error occurred" leave them guessing which action
  to look at. Prefer "Could not read this file". Exception: a field error
  shown beside its field, where the position already says what failed.

- **Always give the reason in plain words when the code knows it.** Flag a
  generic message on a path where a code, status, or error type already
  identifies the cause. Exception: the cause is unknown, or naming it would
  expose something private, such as whether an account exists. Then the
  message must not invent a cause.

- **Always tell the user how to fix it.** A correct reason with no next step
  still leaves them stuck. Name a concrete action, such as what to change,
  where to click, or who to ask. Exception: a one-click fix is offered and its
  label says what it does.

  This is bad:

  ```ts
  showError({
    title: "Could not read file",
    message: "Expected an XLSX workbook",
  });
  ```

  This is good:

  ```ts
  showError({
    title: "Could not read this file",
    message:
      "The file name ends in .xlsx, but the file is not an Excel workbook. " +
      "Open it in the program that created it, save it as an Excel " +
      "workbook (.xlsx), then upload it again.",
  });
  ```

- **Never claim a failed result that the code cannot confirm.** A timeout or
  dropped connection during a write can hide a write that succeeded, so "Not
  saved" may be false and may lead the user to create a duplicate. Say that
  the result is unknown and what to do. Exception: the server's answer proves
  that nothing was written.

- **Never choose a message by matching the text of `error.message`.** That text
  changes between library versions and browsers, and the match then fails
  silently. Branch on a code, status, or error class. Exception: a third-party
  API gives no other signal, the match sits in one function that turns it into
  a code, and a test covers it.

  This is bad:

  ```ts
  if (error.message.includes("expired")) {
    return "Your session expired. Sign in again.";
  }
  ```

  This is good:

  ```ts
  if (error instanceof AuthError && error.code === "session-expired") {
    return "Your session expired. Sign in again.";
  }
  ```

- **Always offer a one-click fix when one is possible.** The user should not
  carry out steps the app could do for them. Flag a missing fix only when you
  can show from the code that all four are true: 1) the app can compute the
  corrected state without new information from the user; 2) it can run the
  check that failed against that state; 3) the user has permission to make the
  change; 4) the fix does not discard their work. If any is false or
  unclear, there is no finding. Exception: a visible control beside the
  message already does it in one click, and the message names that control.

  This is bad (the app already knows a weight that works):

  ```tsx
  <Alert title="This font has no 550 weight">
    Open the font settings and choose a weight that this font supports.
  </Alert>
  ```

  This is good:

  ```tsx
  <Alert title="This font has no 550 weight">
    The closest weight it supports is 500.
    <button onClick={() => applyWeight(500)}>Use weight 500</button>
  </Alert>
  ```

- **Never offer a fix that cannot work.** A button that fails again, or a
  disabled one, costs the user a try and their trust. Flag a fix whose result
  is not checked first, and a "Try again" on a failure that always repeats,
  such as an unreadable file. Exception: "Try again" for a failure that can
  pass next time, such as a dropped connection or a rate limit, needs no
  check.

- **Never apply a fix without the user's click.** A silent correction changes
  their work without telling them. Exception: normalizing input in a way that
  does not change its meaning, such as trimming spaces.

- **Always say what a fix will change.** "Fix" alone asks the user to agree to
  something they cannot see. Put the change in the button or directly beside
  it, and say so if it solves only part of the problem. Exception: "Try again",
  which changes nothing.
