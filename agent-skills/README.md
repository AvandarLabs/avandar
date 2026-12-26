# agent-skills/

Internal home for agent skills that live **inside this repository** (as opposed
to third-party skills pulled in via `npx skills` and tracked in
`skills-lock.json` at the repo root).

Skills here are part of our source tree: they are versioned with the repo,
edited in place, and do **not** depend on `npx skills` or `skills-lock.json` to
stay up to date.

## Layout

- [`public-skills/`](./public-skills) — a **public package**. These skills are
  written to be useful to the general public (no Avandar-specific or
  repo-specific dependencies) and are licensed separately under MIT (see
  `public-skills/LICENSE`). The rest of this repo is licensed under CPAL-1.0.
- [`private-skills/`](./private-skills) — **Avandar-repo-specific** skills that
  operate on files only present in this checkout (for example the source of
  our other skills, or our repo-local review checklists). They are **not**
  meant to be installed into other repositories and have **no** `npx skills`
  install command; installing one elsewhere would do nothing useful.
- [`tests/review-skills/`](./tests/review-skills): **internal** cross-skill
  tests for the public review skills (vendored helper drift, shared prose
  drift, zero coupling, self-containment, and wiring) plus the sync tool. It
  holds no `SKILL.md` and is never installed.
- [`review-pdf-profile/`](./review-pdf-profile): **internal** fan-out for the
  walkthrough PDF profile. The repository root's `.ava-review/` directory is
  the single source of Avandar's profile and artwork. `pnpm
  review-profile:sync` reports which AvandarLabs repositories differ from it,
  and `pnpm review-profile:sync --push` commits and pushes the copy to each
  one's default branch. It holds no `SKILL.md` and is never installed.

Treat `agent-skills/` itself as internal. Treat `agent-skills/public-skills/`
as a public, independently-licensed package, and `agent-skills/private-skills/`
as internal, repo-only skills.

## Every skill here must be symlinked

Agents discover skills from their own directories, not from `agent-skills/`. So
every skill under `agent-skills/` must be symlinked into each supported agent
frontend's project skills directory:

- `.claude/skills/`: Claude Code
- `.agents/skills/`: Codex, Cursor, Antigravity, and Muse Code, which all read
  it natively

The frontend list lives in `scripts/agent-frontends/agent-frontends.json`; see
[`docs/agent-frontends.md`](../docs/agent-frontends.md).

Do not create these symlinks by hand. Run the script:

```bash
./agent-skills/symlink-skills-dirs.sh
```

It finds every directory under `agent-skills/` that contains a `SKILL.md` and
creates (or refreshes) a relative symlink to it in each frontend skills
directory. Run it whenever you **add, remove, or rename** a skill under
`agent-skills/`. `pnpm skills:update` runs it too.
