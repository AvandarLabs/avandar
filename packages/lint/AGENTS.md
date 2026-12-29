# Lint packages

Rules for every lint rule, fixer and rule page under `packages/lint/`,
whatever engine runs the rule.

## Autofix everything that can be fixed deterministically

`--fix` is the primary repair path. A diagnostic's guidance and a rule
page's repair steps are the fallback, because manual repair spends a
person's or an agent's judgement on every occurrence. A rule must fix every
case it can fix deterministically. It may leave a case to manual repair only
for one of these reasons:

- **No deterministic fix exists.** The right edit depends on a choice the
  code does not make, such as a name the convention does not prescribe, or
  on facts a single-file lint cannot see, such as another file's globals.
- **Every possible edit changes behavior or meaning.** No rewrite keeps
  what the code means.
- **The fix is impractical to run.** It would cost enough time or memory to
  make local development or CI/CD impractical.

A fixer that covers only some cases is fine when each case it leaves meets
one of those reasons. "Not implemented yet", "rare", "more code" and "being
conservative" are not reasons. When a case leaves the fixer only because
the current implementation cannot handle it, extend the implementation.

## Writing or changing a rule

- **Enumerate every reported shape.** For each, decide whether a
  deterministic fix exists, and implement it for every shape that has one,
  not only the common case.
- **Analyze instead of allowlisting.** Prove an edit is safe with the
  engine's real analysis, such as scope analysis showing a moved name means
  the same thing in its new place. Carry context along, such as passing a
  function's type parameters to an extracted alias, rather than refusing the
  case.
- **Document what stays manual.** The rule page lists each case the fixer
  leaves, with its specific reason from the list above. Do not write "needs
  judgement" for a case a fixer could handle. Keep the catalog `boundary` in
  `rules.yaml`, and the README row generated from it, in step with what
  `--fix` covers.
- **Test both sides.** Give each fixed shape a fixture with its exact output.
  Give each refusal a fixture that fails when its guard is removed. Run a
  second `--fix` pass and check that it changes nothing more, unless one
  pass could not apply everything.
- **Keep the guidance.** Cases the fixer leaves still get a diagnostic that
  says how to repair them by hand.

Oxlint applies fixes in a single pass, skips a fix that overlaps one it has
already applied, and does not re-lint the result. Reports it prints after
`--fix` keep their lines from before that pass's edits. When several safe
fixes must edit the same span, combine them into one edit that each affected
report carries, so one `--fix` run applies them all, rather than refusing
them or leaving them to later runs. Oxlint prints the reports whose copy it
skipped once more, so say so in the rule page.
