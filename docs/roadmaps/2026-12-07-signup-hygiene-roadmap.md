# Signup Hygiene Roadmap

- **Repository:** `avandar` (base branch: `develop`)
- **Goal:** Make the product's user counts trustworthy. Stop automated and
  fake sign-ups at the door, make it possible to remove the ones already
  here, and stop unverified accounts from accumulating.
- **Non-Goals:** Deciding which existing accounts are fake. Notification or
  alerting features. New usage analytics events, except the fail-open event
  in M5. Self-service account deletion. Fixing the analytics gaps listed at
  the end of this document.
- **Planning Rule:** Milestones define outcomes, boundaries, dependencies, and
  acceptance criteria only. Write specs and implementation plans just-in-time
  against live `HEAD` when each milestone starts.

## Milestone Overview

| ID | Milestone | Source Issues | Depends On | Parallelizable With | Status |
| --- | --- | --- | --- | --- | --- |
| M1 | Signup protection | - | None | M2, M4 | Implemented on branch `feat/signup-hygiene`. Awaiting pull request review (no pull request yet). Hosted environments are not protected until a person performs the manual steps in the runbook. [Spec](../superpowers/specs/2026-12-07-signup-protection-design.md), [plan](../superpowers/plans/2026-12-07-signup-protection.md), [runbook](../signup-protection.md). |
| M2 | Batch user removal tool | - | None | M1, M4 | Pending |
| M3 | Unverified-account lifecycle | - | M1 | M4 | Pending |
| M4 | Read-only reporting access | - | None | M1, M2, M3 | Pending |
| M5 | Fail-open signal | - | M1 | M2, M3, M4 | Pending |

## Dependency Flow

```text
M1 -> M3
M1 -> M5
M2 (independent)
M4 (independent)
```

Suggested order: M1, M2, M3, M4, M5. M1 goes first so new fake accounts stop
arriving before existing ones are removed. M5 can start once M1 has merged.
It does not block M2, M3, or M4.

## Cross-Cutting Constraints and External Contracts

- **Code-first:** everything in this roadmap is product behavior and lives in
  this repository as code. Only secrets and production toggles are set by hand,
  and each milestone names them.
- **No production writes by agents:** production steps are written as exact
  commands and click paths for a human to perform, with backup and restore
  steps where data is deleted.
- **Local stack isolation:** M1, M3, and M4 change schema files or
  `supabase/config.toml`. Check `ava supabase status` and switch before any
  reset, seed, or migration command.
- **Test email recipients:** test sends go only to the approved test addresses.
- **Translated copy:** every new user-facing string goes through Lingui.
- **Decisions settled on 2026-12-07:**

| Topic | Decision |
| --- | --- |
| Captcha | Cloudflare Turnstile, which Supabase Auth supports natively, in its Invisible mode. No visitor is ever asked to click anything. |
| Disposable emails | Rejected at registration, enforced on the server, not only in the form. |
| Deletion window | An unverified account is deleted 30 days after it starts the sequence. |
| Follow-up emails | Reminder on day 3, second reminder on day 14, final warning on day 27, deletion on day 30. |
| Accounts already unverified at launch | Launch day counts as day zero. Nobody is deleted on launch day. |
| Who gets no emails | Addresses on the disposable list and addresses that bounced. They are deleted on schedule without reminders. |
| Analytics rows of removed users | Deleted together with the user, so the analytics views stay correct without per-view filters. This applies to M2 removals and to M3 deletions. |
| Scheduler | `pg_cron`, defined in schema code in this repository. |

## M1: Signup Protection

- **Outcome:** A scripted or throwaway-address sign-up is rejected before an
  account is created.
- **Dependencies:** None.
- **In scope:**
  - An invisible Turnstile check on the registration form, and on sign-in and
    password reset, which Supabase Auth also gates once captcha is enabled.
  - A local stack that leaves server-side captcha off, so development, seed
    scripts, and end-to-end tests keep working without reaching Cloudflare.
    End-to-end tests run the forms against a stubbed Turnstile script, and one
    spec tagged as third-party proves rejection on a captcha-enabled stack
    with Cloudflare's test keys.
  - A server-side block on disposable email domains at registration, backed by
    a domain list seeded from the open-source `disposable-email-domains`
    project, with a documented way to refresh it.
  - A clear, translated message when a sign-up is rejected.
  - A written list of the manual production steps: creating the Turnstile
    keys, enabling captcha in the production Auth settings, adding the site
    key to the web app's production environment, and enabling any
    registration hook the mechanism needs.
- **Out of scope:** Removing existing accounts (M2). Behavioral or
  reputation-based scoring of sign-ups. Changes to password rules or rate
  limits. Captcha for the desktop app, which is tracked as a separate
  follow-up.
- **Acceptance criteria:**
  - On a stack with captcha enabled, a sign-up without a valid captcha token
    is rejected.
  - A sign-up with a listed disposable domain is rejected even when the
    request skips the form and calls the Auth API directly.
  - A sign-up with an ordinary address and a valid token succeeds.
  - Existing end-to-end tests for registration and sign-in pass.
- **Readiness & verification:** A switched local Supabase stack. Unit tests
  for the domain check, and the registration and sign-in end-to-end tests run
  one by one against the stubbed Turnstile script. The third-party spec runs
  once on the switched stack with captcha enabled and Turnstile test keys.
- **Deferred to milestone spec:** The enforcement mechanism for the domain
  block (the Supabase "before user created" auth hook is the candidate, to be
  confirmed against current Supabase docs). How the domain list is stored and
  refreshed. Whether production currently has email confirmation enabled,
  since the repository holds only the local value. All three are settled in
  [the M1 spec](../superpowers/specs/2026-12-07-signup-protection-design.md).

## M2: Batch User Removal Tool

- **Outcome:** A person can remove a reviewed list of users completely, with a
  backup, in one run, and the analytics views stop counting them.
- **Dependencies:** None. Assumes an input list of user ids that was produced
  and reviewed outside this repository.
- **In scope:**
  - A script that takes a list of user ids and removes each user.
  - A dry-run mode reporting what would be removed and what would block.
  - A backup of everything about to be deleted, written before any deletion,
    with documented restore steps.
  - Removal of workspaces the user owns through the same path the product
    uses, including the subscription and stored files.
  - Deletion of the user's rows in `usage_analytics_events`, collected by user
    id before the user is deleted, because the foreign key blanks the user id.
  - A summary of what was removed and what was skipped, with reasons.
  - Exact production commands and backup steps for a human to run.
- **Out of scope:** Deciding who is fake. Any automatic or scheduled removal
  (M3). A user interface. Self-service account deletion.
- **Acceptance criteria:**
  - Against a locally seeded database, the tool removes a user with no
    workspace, a user who owns a workspace, and a user with a subscription.
  - After removal, the analytics views no longer count any of them.
  - A dry run changes nothing.
  - A backup taken by the tool restores by following its documented steps.
  - A user id that does not exist is reported and does not stop the run.
- **Readiness & verification:** The shared local stack with seeded users is
  enough, since the tool writes data and does not change how the stack is
  built. Tests must restore or isolate the rows they remove.
- **Deferred to milestone spec:** The backup format. Whether the tool extends
  `scripts/db/delete-user` or sits beside it. The input file format. How a
  partially failed run resumes.

## M3: Unverified-Account Lifecycle

- **Outcome:** An account that never confirms its email is reminded three
  times and deleted after 30 days, with no manual work.
- **Dependencies:** M1, for the disposable-domain list that decides who is not
  emailed.
- **In scope:**
  - A daily scheduled job that finds unverified accounts due for an email or
    for deletion.
  - Three emails built on the existing templates in `shared/emails/`:
    reminder, second reminder, final warning. Each states the deletion date
    and carries a freshly generated confirmation link, since the original
    link expires within hours.
  - A record of the stage each account has reached, so a rerun or a missed day
    never sends a duplicate and never skips a stage.
  - Deletion on day 30 if the account is still unverified, including its
    analytics rows.
  - No emails to disposable or bounced addresses.
  - Copy on the registration confirmation screen stating the 30-day policy.
- **Out of scope:** Accounts that verified but never created a workspace.
  Inactive verified accounts. Marketing or re-engagement email.
- **Acceptance criteria:**
  - An account moved through simulated time receives each email once, in
    order, and is deleted on day 30.
  - An account that verifies at any point receives nothing further and is
    kept.
  - Running the job twice on the same day sends nothing twice.
  - An account already unverified before launch starts at day zero on launch
    day.
  - A disposable or bounced address receives no email and is still deleted on
    day 30.
- **Readiness & verification:** A switched local Supabase stack, because the
  milestone enables `pg_cron` and likely `pg_net`. Database tests with
  simulated account ages. Email rendering tests. Any real send goes only to
  the approved test addresses.
- **Deferred to milestone spec:** How the scheduled job reaches the email
  sender. How fresh confirmation links are generated. How bounces are
  detected and recorded. How launch day is recorded for existing accounts.

## M4: Read-Only Reporting Access

- **Outcome:** A reporting tool outside this repository can read analytics
  events with user and workspace context, and cannot write anything.
- **Dependencies:** None.
- **In scope:**
  - A database role that can only read.
  - A narrow view for that role: each analytics event with the email and name
    of the user and the name of the workspace it concerns.
  - A written manual production step: a human sets the role's login
    credentials, which never enter this repository.
- **Out of scope:** Any consumer of the view. Any outbound delivery of events.
  Access to tables beyond the view.
- **Acceptance criteria:**
  - A connection using the role can select from the view.
  - The same connection is refused on any insert, update, or delete.
  - The same connection is refused on every table outside the view.
  - Account-level events, which have no workspace, are visible through the
    view.
- **Readiness & verification:** A switched local Supabase stack. Database
  tests that connect as the role and assert both the allowed read and the
  refused writes.
- **Deferred to milestone spec:** The schema the view lives in. The exact
  column list. Whether the role connects directly or through the API layer.

## M5: Fail-open signal

- **Outcome:** When the disposable-domain check errors or times out and the
  sign-up is allowed, that fail-open is recorded as an analytics event. The
  visitor is still allowed through.
- **Dependencies:** M1, which ships the hook and the fail-open behavior.
- **In scope:**
  - One analytics event written on each fail-open path of
    `public.auth_hook__before_user_created`.
  - A payload with no email address.
- **Out of scope:** Slack or any other notification. This repository does not
  send messages to Slack. Refusing the sign-up when the check errors. Any
  other new analytics event.
- **Acceptance criteria:**
  - A lookup error writes one event and still allows the sign-up.
  - A statement timeout writes one event and still allows the sign-up.
  - The event payload contains no email address.
  - No Slack client, webhook, or channel is added in this repository.
- **Readiness & verification:** Database tests that force the lookup to error
  and to time out, and assert both the event and the allowed sign-up.
- **Deferred to milestone spec:** The event name. Which analytics write path
  the hook uses. Who consumes the event outside this repository.

## Known Gaps Outside This Roadmap

Found while mapping the analytics framework. Recorded so nobody rediscovers
them. They are not work for this roadmap.

- The client sends `dashboard.unpublished`, but the insert policy's allowlist
  does not include it, so the event appears to be dropped silently.
- `dashboard.public_viewed` is declared but nothing emits it.
- Client-side analytics inserts swallow errors, so browser events are
  best-effort. Events written by database triggers are not affected.
