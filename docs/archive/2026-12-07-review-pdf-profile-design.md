# Walkthrough PDF Profile (Design)

## Intent

Walkthrough PDFs written by the review skills get a repository's own
formatting at render time: a logo header, a watermark, a footer, margins, and
an optional rights notice. Today `jpr mk`, a personal tool outside this
repository, re-renders an AvandarLabs walkthrough with Avandar branding when
it publishes a pull request. That step moves into the skills, so a walkthrough
is branded the moment it is rendered and `jpr mk` only uploads it.

The review skills are public and MIT licensed. They must not ship or enforce
Avandar formatting. So the skills gain a generic, optional feature, the
**PDF profile**, and Avandar's formatting becomes one profile committed in
each AvandarLabs repository.

## Decisions

Every decision below was proposed during brainstorming and approved before
this spec was drafted.

| ID | Decision | Choice |
| --- | --- | --- |
| A1 | How the template is applied | The renderer script reads a declarative profile. No agent hook and no agent-evaluated prose. Rendering already runs through a script, so this costs no tokens and behaves the same on every agent frontend. |
| A2 | Which repositories are branded | Every AvandarLabs repository, public or private, except `homebrew-tap` and `homebrew-diff-duet`. Each one commits its own profile. |
| A3 | Where the artwork lives | Committed in this public repository, outside the MIT `public-skills` package, with a rights note. |
| A4 | Which skills get the feature | Legacy `diff-review` and its successor `review-prep`, through one module with byte-identical copies. |
| A6 | Removing the branding from `jpr mk` | A separate agent does it in `jpsyx-configs` after this work ships. See [Handoff](#handoff-jpr-mk). |
| B1 | How profiles reach the other repositories | A fan-out script commits and pushes to each default branch. |

## Non-goals

- No user-level or machine-level profile. A profile exists only where a
  repository commits one.
- No lookup of repository visibility or ownership at render time. Rendering
  stays offline.
- No profile inheritance, remote includes, or executable profiles.
- No change to where either skill writes its PDF.

## The PDF profile contract

### Location

`<repository root>/.ava-review/pdf-profile.json`, where the repository root
is `git rev-parse --show-toplevel` for the repository the review belongs to.
Image paths inside the profile are relative to the `.ava-review/` directory.
The file read is the one in the working tree.

### Shape

```json
{
  "version": 1,
  "when": { "gitEmailDomain": "example.com" },
  "header": { "image": "assets/header.png", "x": 235.5, "y": 730, "width": 141, "opacity": 1 },
  "watermark": { "image": "assets/watermark.png", "x": 72, "y": 72, "width": 318.75, "opacity": 1 },
  "footer": { "template": "Example Inc | Copyright © ${year}", "x": 77.25, "y": 20, "width": 440, "opacity": 1 },
  "margins": { "left": 66, "right": 66, "top": 72, "bottom": 54 },
  "callout": "**Copyright © ${year} Example Inc.** All rights reserved."
}
```

| Key | Required | Meaning |
| --- | --- | --- |
| `version` | Yes | Must be `1`. |
| `when` | No | Conditions that must all pass for the profile to apply. Absent means it always applies. |
| `when.gitEmailDomain` | No | A domain, or a list of domains. Passes when the part of `git config user.email` after the last `@` equals one of them, ignoring case. An unset email fails the condition. |
| `header`, `watermark` | No | A raster image repeated on every page. `image` is required. `x`, `y`, `width`, and `opacity` are optional and fall back to the converter's defaults. |
| `footer` | No | `template` is required and is passed to the converter unchanged, so the converter's own footer variables work. `x`, `y`, `width`, and `opacity` are optional. |
| `margins` | No | Any of `left`, `right`, `top`, `bottom`, in PDF points. |
| `callout` | No | Inline Markdown shown once in a shaded box before the content. The renderer replaces `${year}` with the current year. |

Each key maps to one `markdown-to-pdf` option. `--compact` is always passed,
as it is today.

### Validation

Validation runs in two steps, both before the converter starts. The envelope
(valid JSON, a JSON object, `version`, and the `when` block) is checked
first, then `when` is evaluated. The body (every other key) is checked only
when the profile applies. The rules:

- Unknown keys at any level, including under `when`, are rejected. A profile
  written for a newer contract is never half-applied by an older skill.
- Numbers must be finite. Opacity must be between 0 and 1. Coordinates,
  widths, and margins must not be negative.
- An `image` must be a relative path that, after symlinks are resolved,
  stays inside `.ava-review/`, names a regular file, and ends in `.png`,
  `.jpg`, or `.jpeg`.

A profile is data. It cannot name a command, pass a raw converter option, or
read a file outside `.ava-review/`. This matters because a pull request
review renders inside another author's branch, so the profile in the working
tree may be untrusted. The worst an untrusted profile can do is change how a
local PDF looks.

### Outcomes

| Situation | Result |
| --- | --- |
| No profile file | Plain PDF, exactly as today. Nothing is printed about profiles. |
| Envelope invalid | The render fails with exit 1, naming the problem and the fix. No PDF is written or replaced. |
| Envelope valid, a `when` condition fails | Plain PDF. One stderr line says the profile was skipped and which condition failed. The body is not checked. |
| Profile applies and its body is valid | Formatted PDF. One stderr line names the profile. |
| Profile applies, and its body is invalid or `markdown-to-pdf` is older than 0.16.0 | The render fails with exit 1, naming the problem and the fix. No PDF is written or replaced. |

A profile that applies but is invalid fails the render instead of falling
back to a plain PDF, so a rights notice is never dropped silently. Because
the body is checked only when the profile applies, an outside contributor is
not blocked by a mistake in formatting that would never have applied to
them.

## Components

### `pdf_profile.py`

One standard-library module with no imports from either skill. It exposes:

- `find_profile(repository_root)`: returns the profile path or `None`.
- `load_profile(path)`: parses the file and validates the envelope, raising
  `ProfileError` with a message and a remedy.
- `is_profile_applicable(profile, repository_root, env)`: evaluates `when`,
  reading the email with `git -C <root> config user.email`. Returns the
  result and the reason.
- `build_converter_args(profile, profile_dir, year)`: validates the body and
  returns the extra `markdown-to-pdf` arguments, raising `ProfileError` on
  an invalid body.
- `check_converter_version(converter)`: parses `markdown-to-pdf --version`
  and raises `ProfileError` below 0.16.0.

The canonical copy is `review-prep/scripts/pdf_profile.py`. The copy at
`diff-review/scripts/pdf_profile.py` is byte-identical.
`agent-skills/tests/review-skills/sync_review_skills.py` copies the canonical
file to the legacy skill, and its `--check` mode reports drift, the same way
it already handles the vendored review store helper.

### Renderer changes

Both `render-pdf.py` scripts keep their command lines. Each one resolves the
repository root, asks `pdf_profile` for the extra arguments, and appends them
to the converter call.

- `diff-review/scripts/render-pdf.py` resolves the root from the directory of
  the Markdown file it is given.
- `review-prep/scripts/render-pdf.py` resolves it from `--repo`, or the
  current directory, since its Markdown lives in the XDG state directory.

A `ProfileError` becomes the renderer's existing error output with exit 1.
When the root cannot be resolved, the renderer behaves as if no profile
exists.

### Skill prose

The agent does nothing new. Each skill gains one short statement that the
renderer applies a repository's PDF profile on its own, plus a contract file
(`contracts/pdf-profile.md` in `review-prep`, the matching reference in
`diff-review`) holding the contract above. The public skills README gains a
"PDF profile" section so any team can format its own walkthroughs. Nothing
inside `agent-skills/public-skills/` names Avandar's profile, domain, or
artwork. Examples use `example.com`.

### Avandar's profile in this repository

```text
.ava-review/
  pdf-profile.json     the Avandar profile, public variant
  assets/header.png    logo header, from the official document template
  assets/watermark.png pale watermark, from the official document template
  README.md            what this directory is, and the rights note
```

The values match what `jpr mk` passes today:

| Element | Value |
| --- | --- |
| Condition | `gitEmailDomain: "avandarlabs.com"` |
| Header | 141 pt wide at (235.5, 730), opaque |
| Watermark | 318.75 pt wide at (72, 72), opaque |
| Footer | `<font color="#94A4B8">Avandar Labs \| Copyright © ${year}</font>`, 440 pt wide at (77.25, 20) |
| Margins | left 66, right 66, top 72, bottom 54 |
| Callout | The rights notice `jpr mk` adds for public repositories, with `${year}` in place of the year |

The README states that the artwork is the property of Avandar Labs and is
not covered by this repository's CPAL-1.0 license or the MIT license of the
public skills.

### Fan-out script

`agent-skills/review-pdf-profile/sync_review_pdf_profile.py`, a
standard-library Python script exposed as the `package.json` script
`review-profile:sync`. This repository's `.ava-review/` is the single source.

- **Targets:** the AvandarLabs organization's repositories from `gh repo
  list`, minus this repository, minus archived repositories, minus an
  explicit exclusion list that starts as `homebrew-tap` and
  `homebrew-diff-duet`.
- **Variant:** a public repository gets the profile as is. A private or
  internal repository gets the same profile without `callout`. This keeps
  the rule `jpr mk` applies today: branding everywhere, the rights notice
  only on public repositories.
- **Isolation:** each target is cloned fresh and shallow into a temporary
  directory. The script never touches a local working clone.
- **Modes:** the default prints what would change and writes nothing.
  `--check` exits 1 when any target differs. `--push` commits as the caller's
  Git identity and pushes to the target's default branch.
- **Commit:** `chore: sync the walkthrough PDF profile [skip ci]`. A target
  that is already in sync gets no commit.
- **Failures:** a rejected push, such as a protected branch, is reported for
  that repository and the run continues. The script exits 1 when any target
  failed and prints one summary line per repository.

A repository created later is picked up by the next run. `quickstarter` is a
normal target, so repositories created from it start with the profile.

## Data flow

```text
agent runs render-pdf.py
  -> resolve repository root
  -> pdf_profile.find_profile          none -> plain render, as today
  -> pdf_profile.load_profile          bad envelope -> exit 1, no PDF written
  -> pdf_profile.is_profile_applicable no -> plain render, one stderr line
  -> pdf_profile.check_converter_version too old -> exit 1
  -> pdf_profile.build_converter_args  bad body -> exit 1
  -> markdown-to-pdf <md> --out <staged> --compact <profile arguments>
  -> atomic replace of the PDF, as today
```

## Testing

Written red then green.

| Suite | Covers |
| --- | --- |
| `review-prep/scripts/tests/test_pdf_profile.py` | Every key mapped to its converter option. Each validation rule. Path escapes through `..`, absolute paths, and symlinks. Email matching: case, list of domains, unset email, no `when`. `${year}` replacement. Converter version parsing. An invalid body in a profile that does not apply. |
| Both `test_render_pdf.py` suites | With a fake converter: no profile gives today's exact argument list, an applicable profile appends the arguments, a failed condition does not, an invalid profile exits 1 and leaves an existing PDF untouched. |
| `agent-skills/tests/review-skills` | Drift between the two `pdf_profile.py` copies. The existing coupling and self-containment rules still pass for `review-prep`. |
| `agent-skills/review-pdf-profile/tests` | Target selection and exclusions, the public and private variants, dry run, `--check`, an in-sync target producing no commit, and a rejected push, against local bare repositories and a fake `gh`. |
| Manual end to end | Render one real walkthrough in this repository with each skill and compare its pages against the PDF `jpr mk` produces for the same Markdown. Render once with a non-matching Git email and confirm a plain PDF. |

## Rollout

1. Land the module, both renderers, the docs, this repository's profile, and
   the fan-out script on `develop`.
2. Run `review-profile:sync` as a dry run, review the list, then run it with
   `--push`. This pushes to the default branch of 13 repositories. A push to
   `avandar-website` may start a deploy that changes nothing visible.
3. Hand off the `jpr mk` change.

Branding appears in a repository only once the skills installed on that
machine are updated to a version that contains this feature. Until then a
committed profile is inert.

## Handoff: `jpr mk`

Not part of this repository's implementation plan. When steps 1 and 2 are
done, an Antigravity agent on `gemini-4-neon-xhigh` is dispatched through
Orca in `jpsyx-configs` with this scope:

- Remove the Avandar branding, the rights notice, the repository policy
  lookup that exists only to choose them, and the artwork that only they use.
- Upload the PDF the skill already rendered, looking in `.difit/pdfs/` first.
  Render plain Markdown only when no PDF exists.
- Refresh the globally installed `diff-review` and `review-prep` skills so
  every repository on the machine renders with profile support.
- Update that repository's docs and tests, merge to `main`, push, and run
  `jpsyx update`.

## Risks

| Risk | Handling |
| --- | --- |
| A window where walkthroughs publish unbranded | The `jpr mk` change is dispatched only after the skills and profiles have shipped. |
| The artwork becomes public | Accepted in A3. The logo already appears in PDFs attached to public pull requests. The README carries the rights note. |
| A Git email is easy to change | The condition chooses a default format. It is not access control and the docs say so. |
| An artwork or notice change needs every repository updated | One rerun of `review-profile:sync --push`. |
| Legacy `diff-review` is retired at M6 | The canonical module lives in `review-prep`. Retirement deletes one copy and one sync rule. |
