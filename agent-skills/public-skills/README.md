# Agent Skills by Avandar

This directory contains skills written by the Avandar team that can be useful to
the general public. This means that they do not rely on Avandar-specific or
repo-specific code.

These skills are more useful if you are using public Avandar libraries (npm
packages under the `@avandar` namespace), but they are not required.

## Installation

Install all of these skills with [`npx skills`](https://www.npmjs.com/package/skills):

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills
```

To install a specific skill, point at its directory:

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/supabase-declarative-schema
```

## Available Skills

### supabase-declarative-schema

Enforces a declarative schema workflow for Supabase database changes. Instead of
manually writing migration files, you define the desired state in
`supabase/schemas/*.sql` files and generate migrations with `supabase db diff`.

This skill takes priority over the base `supabase` skill for all schema-related
operations.

**Key workflow:**

1. Define schema in `supabase/schemas/*.sql`
2. Run `supabase stop`
3. Run `supabase db diff -f <migration_name>`

### ava-model-creation

Documents Avandar's conventions for creating new models with the Ava CLI,
including `shared/models`, `src/models`, Supabase-backed CRUD models,
Dexie-backed browser models, parsers, schema migrations, and client wiring.

### avandar-code-review

Provides an Avandar-specific code review checklist for general, TypeScript,
Rust, and SQL conventions, including the most common review mistakes around
functional programming, readonly placement, naming, typecheck, and linting.

### review-prep

Prepares a branch or working-tree diff for code review as its author: a diff
guide, a short summary, a manual test plan, explainer threads on the diff's
core units, and an as-built walkthrough with a compact PDF. It also manages
which files are viewed, reprints the review summary, and prunes review state
left by deleted branches. Every file lives under
`$XDG_STATE_HOME/ava-review/`, never in the repository.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/review-prep
```

**Prerequisites:** Python 3.10 or later and Git. Walkthrough PDFs also need
[`markdown-to-pdf`](https://github.com/jpsyx/markdown-to-pdf) on `PATH`: clone
it and run `./install.sh`. POSIX only (macOS and Linux).

**PDF profile:** to give your walkthrough PDFs your own header image,
watermark, footer, margins, or rights notice, commit
`.ava-review/pdf-profile.json` at the repository root. The renderer applies
it with no agent involvement, and a `when.gitEmailDomain` condition can limit
it to your own team so outside contributors get the plain PDF. The contract is
in the skill's `contracts/pdf-profile.md`. Applying any profile needs
`markdown-to-pdf` 0.16.0 or later.

**Subagents:** a round that writes a walkthrough runs your session as a
controller. It coordinates and decides, and fresh subagents write the guide
and the draft, run the four review passes, apply the accepted revisions, and
write the explainer threads, so your session's context stays small. By
default, the author, the reviser, and the thread writer use your session's
model at `high` effort, and the four review passes use the model and effort
the contract lists for your agent. To route a role to another model, say so in
your own agent rules. Such a round needs an agent that can start subagents;
the contract is in the skill's `contracts/orchestration.md`.

### review-critique

Critiques a pull request or a local diff as the reviewer, against the
project's own rules, and records each finding, with a severity, as a local
review thread. It never edits the code and never posts to the forge.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/review-critique
```

**Prerequisites:** Python 3.10 or later and Git, plus Git access to `origin`
for a pull request. `gh` is optional: without it, pull request metadata comes
from the GitHub REST API, and a private repository then needs `GITHUB_TOKEN`
or `GH_TOKEN`. POSIX only.

**Personal style override:** put your own reviewer voice rules in
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/review-comment-style.md`. It wins
on any conflict with the bundled voice.

### review-respond

Answers open human comments on local review threads as the engineer: it
answers questions, applies requested fixes under the comparison's commit
policy, replies on every thread it handles, and refreshes viewed files.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/review-respond
```

**Prerequisites:** Python 3.10 or later and Git. POSIX only.

**Personal style override:** put your own reply voice rules in
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/reply-style.md`. It wins on any
conflict with the bundled voice.

### video-capture

Records a scripted, captioned mp4 of a web app with headless Playwright and
ffmpeg: a bug report for a developer, a short feature showcase, or a before and
after of what a pull request changes. The agent writes one scene file per video.
The bundled scripts add a cursor that glides to every click, a click effect,
captions that move away from what is clicked, labeled boxes, zooms, a closing
card, an SRT sidecar, and review frames. It also covers posting the result to
Linear so the video plays inline.

```bash
npx skills add https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/video-capture
```

**Prerequisites:** Node 18 or later, Playwright with Chromium in the project
being recorded, and `ffmpeg` and `ffprobe` on `PATH`.

The three review skills install and run independently; each carries its own
copy of the review store helper. Personal overrides at the legacy
`~/.diff-review/` location are not read: copy them once to
`${XDG_CONFIG_HOME:-$HOME/.config}/ava-review/`.

## Adding Skills

Each skill lives in its own directory under `skills/` and contains a `SKILL.md`
file with frontmatter metadata and agent instructions.

## License

MIT. See [`LICENSE`](./LICENSE).
