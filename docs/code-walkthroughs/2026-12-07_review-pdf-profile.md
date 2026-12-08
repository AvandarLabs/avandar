# Walkthrough PDF profile: repository-owned formatting for review walkthrough PDFs

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>29</td><td>Insertions (+)</td><td>2,469</td></tr>
> <tr><td>Added</td><td>18</td><td>Deletions (-)</td><td>67</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+2,402</td></tr>
> </table>

</small>

## 1. Purpose

When an Avandar engineer prepares a code review, the review skill<sup>G10</sup> renders a
walkthrough<sup>G15</sup> PDF, and that PDF is plain. The Avandar logo header, the pale
watermark, the grey copyright footer, the page margins, and the rights notice<sup>G11</sup>
on public repositories were added later, when a personal publishing tool
outside this repository re-rendered the Markdown while opening the pull
request. So the PDF a reviewer read locally was not the PDF attached to the
pull request, and the branding rules lived in one person's tool. The review
skills cannot carry Avandar's branding, because they are published as a
public, MIT-licensed package that other teams install.

This change:

- Lets any repository commit a profile<sup>G8</sup> file that adds a header image,
  watermark, footer, margins, and a rights notice<sup>G11</sup> to its walkthrough<sup>G15</sup> PDFs (§4).
- Makes the PDF renderers<sup>G9</sup> of both review skills<sup>G10</sup>, old and new, apply that
  profile<sup>G8</sup> themselves, with no change to how an agent calls them (§5).
- Commits Avandar's profile<sup>G8</sup> and artwork here, and adds a script that copies
  them to every other AvandarLabs<sup>G1</sup> repository (§6).

## 2. Background technical context

```text
.ava-review/                             (new)
agent-skills/
├── public-skills/                       (changed)
│   └── skills/
│       ├── review-prep/                 (changed)
│       │   ├── contracts/pdf-profile.md (new)
│       │   └── scripts/
│       │       ├── render-pdf.py        (changed)
│       │       └── pdf_profile.py       (new)
│       └── diff-review/                 (changed)
│           ├── contracts/pdf-profile.md (new)
│           └── scripts/
│               ├── render-pdf.py        (changed)
│               ├── pdf_profile.py       (new)
│               └── pdf_converter.py     (new)
├── tests/review-skills/
│   ├── run-tests.sh                     (changed)
│   └── sync_review_skills.py            (changed)
└── review-pdf-profile/                  (new)
    └── source_checks.py                 (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `.ava-review/` | The directory at a repository's root that holds its walkthrough<sup>G15</sup> PDF profile<sup>G8</sup>, `pdf-profile.json`, and the images it names. This repository's copy is the source that the fan-out script<sup>G5</sup> copies to other AvandarLabs<sup>G1</sup> repositories. |
| `public-skills/` | The review skills<sup>G10</sup> package, published under the MIT licence for other teams to install. Nothing inside it names Avandar's PDF profile<sup>G8</sup>, email domain, or artwork. |
| `review-prep/` | The current review skill<sup>G10</sup>, which prepares a review's guide, summary, test plan, and walkthrough<sup>G15</sup>. It keeps them under the XDG state directory<sup>G16</sup>, outside the repository. |
| `contracts/pdf-profile.md` (both skills) | The documentation of the profile<sup>G8</sup> format that each skill ships, identical in both skills. |
| `render-pdf.py` (review-prep) | Turns `review-prep`'s `walkthrough.md` into a PDF by running the external `markdown-to-pdf` converter<sup>G3</sup>. It asks the skill's `review_store.py` helper where the review directory is. |
| `pdf_profile.py` (review-prep) | The canonical copy<sup>G2</sup> of the module that reads `.ava-review/pdf-profile.json` and turns it into `markdown-to-pdf` options. `review-prep`'s renderer<sup>G9</sup> calls it. |
| `diff-review/` | The older review skill<sup>G10</sup> that `review-prep` replaces, still in use until it is retired. It writes its walkthrough<sup>G15</sup> to `.difit/` inside the repository. |
| `render-pdf.py` (diff-review) | Turns a `diff-review` walkthrough<sup>G15</sup> into a PDF in `.difit/pdfs/`, through the same `markdown-to-pdf` converter<sup>G3</sup>. |
| `pdf_profile.py` (diff-review) | A byte-for-byte copy of `review-prep`'s module, so that `diff-review` works when installed alone. |
| `pdf_converter.py` (diff-review) | Runs `markdown-to-pdf` into a staging directory inside `pdfs/` and replaces the old PDF only after the converter<sup>G3</sup> succeeds. Moved out of `diff-review`'s `render-pdf.py` in this change. |
| `run-tests.sh` | The review skills<sup>G10</sup> test runner that `pnpm test:review-skills` starts. |
| `sync_review_skills.py` | Copies files shared between the review skills<sup>G10</sup> from their canonical<sup>G2</sup> location into each skill, such as the `review_store.py` helper. Its `--check` mode reports any copy that differs. |
| `review-pdf-profile/` | An internal directory outside `public-skills/`, never installed, holding `sync_review_pdf_profile.py`, the script behind `pnpm review-profile:sync`, and its tests. |
| `source_checks.py` | The checks the fan-out script<sup>G5</sup> runs on this repository's profile<sup>G8</sup> before touching any target<sup>G14</sup>. |

</small>

## 3. Shape of the solution

The profile<sup>G8</sup> is a file in the repository being reviewed, not a setting of the
skill or of the machine. The skills know only the generic format; Avandar's
values are one instance of it, committed in Avandar's repositories.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  Agent["An agent runs render-pdf.py<br/>(diff-review or review-prep),<br/>with the same arguments as before"]
  Module["pdf_profile.resolve_profile_args<br/>finds the repository root, reads<br/>.ava-review/pdf-profile.json,<br/>checks it, and checks whether the<br/>Git email's domain is one it lists"]
  Git["git rev-parse --show-toplevel<br/>and git config user.email"]
  Version["markdown-to-pdf --version<br/>(asked only when<br/>a profile applies)"]
  Convert["markdown-to-pdf --compact<br/>plus the profile's options<br/>writes a staged PDF,<br/>which then replaces<br/>the old one atomically"]
  Agent -->|"passes the directory the<br/>repository is found from"| Module
  Module -->|"reads the root<br/>and the email"| Git
  Module -->|"refuses a converter<br/>older than 0.16.0"| Version
  Module -->|"returns extra options<br/>and a one-line note,<br/>or raises ProfileError<br/>(render exits 1)"| Convert
```

> *Both renderers<sup>G9</sup> make one call into the same module and append what it
> returns; the module is the only code in either renderer that reads the profile<sup>G8</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **ProfileError** | The error `pdf_profile.py` raises for an invalid profile<sup>G8</sup> or a converter<sup>G3</sup> too old to apply one. |

The three strands<sup>G12</sup> depend on each other in one direction. §4 defines the file
format and the module that interprets it. §5 connects that module to the two
renderers<sup>G9</sup> and keeps its two copies equal. §6 is Avandar's own profile<sup>G8</sup> and the
script that distributes it; it depends on §4's format but on none of §5's
code, and the renderers never call the script.

## 4. A repository's PDF profile file, and how the skills' shared module, pdf_profile.py, decides whether and how to apply it

This strand<sup>G12</sup> covers the file a repository commits and the rules
`pdf_profile.py` applies to it. Both renderers<sup>G9</sup> in §5 call this module and
nothing else to read the file.

### 4.1 The profile is one JSON file of page settings, and each page setting becomes one or more markdown-to-pdf options

A repository opts in by committing `.ava-review/pdf-profile.json` at its root.
Image paths inside it are relative to `.ava-review/`. Positions, widths, and
margins are in PDF points (1/72 inch) on a 612 by 792 point US Letter page,
and `x` and `y` place an element's lower-left corner, measured from the
page's bottom left. This is Avandar's file,
with the long rights notice<sup>G11</sup> cut short:

**File: `.ava-review/pdf-profile.json`**

```json
{
  "version": 1,
  "when": { "gitEmailDomain": "avandarlabs.com" },
  "header": { "image": "assets/header.png", "x": 235.5, "y": 730, "width": 141, "opacity": 1 },
  "watermark": { "image": "assets/watermark.png", "x": 72, "y": 72, "width": 318.75, "opacity": 1 },
  "footer": {
    "template": "<font color=\"#94A4B8\">Avandar Labs | Copyright © ${year}</font>",
    ...
  },
  "margins": { "left": 66, "right": 66, "top": 72, "bottom": 54 },
  "callout": "**Copyright © ${year} Avandar Labs. All rights reserved.**\n\nThis document ..."
}
```

`version` and `when` decide whether the file is read at all and whether it
applies. Every other key is a page setting<sup>G7</sup>, and `build_converter_args` turns
each into `markdown-to-pdf` options in a fixed order:

| Profile key | Converter options it produces |
| --- | --- |
| `header`, `watermark` | `--header=<absolute image path>`, then `--header-x`, `-y`, `-width`, `-opacity` for each one present (same for `--watermark`) |
| `footer` | `--footer=<template>`, then `--footer-x`, `-y`, `-width`, `-opacity` |
| `margins` | `--margin-left`, `--margin-right`, `--margin-top`, `--margin-bottom` |
| `callout` | `--copyright-callout=<text>` |

This is what those settings produce on the first page of a short sample
walkthrough<sup>G15</sup>, rendered once with no profile<sup>G8</sup> and once with Avandar's:

![The first page of the same sample walkthrough rendered without the profile (left) and with Avandar's profile (right)](feat-review-pdf-profile-difit-at-develop-walkthrough-assets/plain-and-profile-pages.png)

> *The profile<sup>G8</sup> adds a header image, a watermark, a footer, and a rights
> notice<sup>G11</sup>, and changes the margins; the body text, its
> size, and the headings are the same on both pages.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | The header image, `assets/header.png`, repeated on every page. |
> | **B** | The rights notice<sup>G11</sup> from `callout`, printed once before the content. The copy of the profile<sup>G8</sup> that the fan-out script<sup>G5</sup> writes to private repositories has no `callout`, so their PDFs do not show it (§6.2). |
> | **C** | The watermark, `assets/watermark.png`, repeated on every page. |
> | **D** | The footer from `footer.template`, which replaces the default footer that shows the document title and page numbers. |

Numbers are written into the converter's<sup>G3</sup> arguments in the form the converter
expects: `1.0` becomes `1`, while
`318.75` stays `318.75`. Both renderers<sup>G9</sup> always pass `--compact` first, as
they did before, and the profile<sup>G8</sup>'s options follow it.

The `${year}` token is replaced by two different programs: the converter<sup>G3</sup>
replaces it in the footer, and the module replaces it in the rights notice<sup>G11</sup>.
In `footer.template` the module passes the text unchanged, because the
converter's `--footer` template has its own variables, `${year}` and
`${pageNum}` among them, and rejects a token it does not know. The
`--copyright-callout` option has no variables, so `_callout_arg` replaces
`${year}` with the current year before passing the text.

### 4.2 pdf_profile.py checks the profile's version and condition for everyone, and checks its page settings only for people whose Git email domain the profile lists

Both renderers<sup>G9</sup> call one function in the module, `resolve_profile_args`, which
runs the checks in a fixed order:

**File: `agent-skills/public-skills/skills/review-prep/scripts/pdf_profile.py`**

```python {7,8,11,12}
def resolve_profile_args(directory: Path, converter: str, env: Mapping[str, str], year: int) -> tuple[list[str], str]:
    ...
    root = resolve_repository_root(directory, env)
    path = find_profile(root) if root is not None else None
    if root is None or path is None:
        return [], ""
    profile = load_profile(path)
    is_applicable, reason = is_profile_applicable(profile, root, env)
    if not is_applicable:
        return [], f"PDF profile {path} skipped: {reason}."
    check_converter_version(converter, env)
    return build_converter_args(profile, path.parent, year), f"Applying PDF profile {path}."
```

`load_profile` checks only the envelope<sup>G4</sup>: the file is valid JSON, its top level
is an object, `version` is the integer `1` (not `true`, not `"1"`, not `1.0`),
and `when` holds only known keys with a valid domain list. The page settings<sup>G7</sup>
are not looked at yet. `is_profile_applicable` then reads
`git -C <root> config user.email`, takes the part after the last `@`, and
compares it, ignoring case, with the domain or list of domains in
`when.gitEmailDomain`. A profile<sup>G8</sup> with no `when` always applies. Only an
applicable profile reaches `check_converter_version` and
`build_converter_args`, which rejects unknown keys and invalid values in the
page settings.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  Start["Renderer passes a directory"]
  Root{"Inside a Git repository,<br/>and .ava-review/pdf-profile.json<br/>exists there?"}
  Envelope{"Envelope valid:<br/>JSON object, version is 1,<br/>when is well formed?"}
  When{"when.gitEmailDomain absent,<br/>or the Git email's<br/>domain is listed?"}
  Plain["Plain PDF, nothing printed"]
  Fail["Render exits 1 with the problem<br/>and a fix; no PDF written or replaced"]
  Start --> Root
  Root -->|"no"| Plain
  Root -->|"yes"| Envelope
  Envelope -->|"no"| Fail
  Envelope -->|"yes"| When
```

> *A wrong `version` or a malformed `when` fails the render for everyone,
> before the Git email domain is checked.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **version** | The profile<sup>G8</sup> key that names the format version. Only `1` is valid. |
> | **when** | The profile<sup>G8</sup> key that holds the condition on the Git email domain. |

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  When{"when.gitEmailDomain absent,<br/>or the Git email's<br/>domain is listed?"}
  Body{"markdown-to-pdf is<br/>0.16.0 or later, and every<br/>page setting is valid?"}
  Skipped["Plain PDF, one stderr line:<br/>PDF profile ... skipped: reason"]
  Applied["Formatted PDF, one stderr line:<br/>Applying PDF profile ..."]
  Fail["Render exits 1 with the problem<br/>and a fix; no PDF written or replaced"]
  When -->|"no"| Skipped
  When -->|"yes"| Body
  Body -->|"no"| Fail
  Body -->|"yes"| Applied
```

> *Invalid page settings<sup>G7</sup> fail the render only for people whose Git email
> domain the profile<sup>G8</sup> lists.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **when.gitEmailDomain** | The profile<sup>G8</sup> field that holds the email domain, or list of domains, the profile applies to. |

A worked example, with Avandar's profile<sup>G8</sup> committed and four different
situations at render time:

| Situation | What the module does | Result |
| --- | --- | --- |
| `git config user.email` is `dev@AvandarLabs.com` | Domain `avandarlabs.com` matches, ignoring case; converter<sup>G3</sup> 0.21.0 passes; the page settings<sup>G7</sup> produce 36 converter arguments | Formatted PDF, stderr `Applying PDF profile .../.ava-review/pdf-profile.json.` |
| Email is `someone@example.com` | Domain not listed; the page settings<sup>G7</sup> and the converter<sup>G3</sup> version are never checked | Plain PDF, stderr `... skipped: the Git email domain example.com is not listed in when.gitEmailDomain.` |
| Email is `someone@example.com`, and a contributor's branch also misspelled `footer` as `fotter` | Same as above: the unknown key is in the page settings<sup>G7</sup>, which are not checked for this email | Plain PDF, same skipped line |
| Any email, and the branch changed `version` to `"1"` | `load_profile` rejects the envelope<sup>G4</sup> before the condition is evaluated | Exit 1, `Invalid PDF profile ...: "version" must be 1.`, previous PDF kept |

Checking the file in these two stages protects two different people. An outside contributor rendering a
walkthrough<sup>G15</sup> in an Avandar repository is never blocked by a mistake in page
settings<sup>G7</sup> that would not have applied to them. A profile<sup>G8</sup> written for a newer
version of this format is never half-applied by an older skill, because the
version check runs for everyone.

### 4.3 A profile in another author's branch can only change how the reviewer's PDF looks, or make its render fail

A reviewer who prepares a review of another author's pull request renders the
walkthrough<sup>G15</sup> inside that author's branch, so the profile<sup>G8</sup> in the working tree may
have been written by anyone. The module treats it as data: it builds only the
named options from a fixed list, never passes a raw converter<sup>G3</sup> option, never
runs a command named in the file, and never reads a file outside
`.ava-review/`. The image rule is where that last guarantee is enforced:

**File: `agent-skills/public-skills/skills/review-prep/scripts/pdf_profile.py`**

```python {8-10}
def _resolve_image(value: Any, name: str, profile_dir: Path) -> Path:
    path = profile_dir / PROFILE_FILE_NAME
    if not isinstance(value, str) or not value or Path(value).is_absolute():
        raise _invalid(path, f'"{name}.image" must be a relative path inside {PROFILE_DIR_NAME}/')
    problem = f'"{name}.image" must name a .png, .jpg, or .jpeg file inside {PROFILE_DIR_NAME}/'
    ...
    try:
        image = (profile_dir / value).resolve()
        is_inside = image.is_relative_to(profile_dir.resolve())
        is_image_file = is_inside and image.suffix.lower() in IMAGE_SUFFIXES and image.is_file()
    except (OSError, RuntimeError, ValueError) as exc:
        raise _invalid(path, problem) from exc
    ...
```

The containment check runs on the resolved path, after symlinks are followed,
so `assets/../../secret.png` and a symlink inside `.ava-review/` that points
elsewhere both fail. The module passes the converter<sup>G3</sup> the resolved
absolute path, never the text written in the profile<sup>G8</sup>.

The other value checks close the remaining ways a file could break the
converter<sup>G3</sup> call. A number must be an `int` or `float` (not a JSON `true`)
between 0 and 100000, and opacity between 0 and 1. `NaN` fails because any
comparison with it is false, and infinity fails because it is above the
maximum. Footer and callout text must be
non-empty and must not contain a NUL character or text that cannot be encoded
as UTF-8, either of which would make the argument unusable. A file that cannot
be decoded, nests deeper than Python's recursion limit, or holds an integer
longer than the digit limit recent Python releases enforce is reported as an
invalid profile<sup>G8</sup> rather than a traceback.

What the module does not check is left to the converter<sup>G3</sup>: whether an element
fits on the 612 by 792 point page, whether a footer `${token}` is one the
converter knows, and whether the callout holds a link or an image. The
converter rejects each of those, and the render exits 1 with the converter's
message. The worst an untrusted profile<sup>G8</sup> can therefore do is change how a local
PDF looks, or make its render fail.

### 4.4 Matching the Git email domain decides who gets the formatted PDF by default, and restricts access to nothing

§4.2 showed that the Git email condition<sup>G6</sup> decides whether the profile<sup>G8</sup> applies;
this section says what that condition does not protect. `when.gitEmailDomain`
answers "is this person on the team that owns this
format", using information already on the machine. A Git email is one
`git config` command away from any value, so anyone can turn the branding on
or off for themselves. That is acceptable because nothing secret is behind the
condition: the artwork is committed in a public repository (§6.1), and the
profile format's documentation, `contracts/pdf-profile.md` in each skill,
states that the condition is not access control.

## 5. Both review skills' renderers apply the profile with no change to their command lines

This strand<sup>G12</sup> connects §4's module to the two skills that render walkthrough<sup>G15</sup>
PDFs: `diff-review`, the older skill, and
`review-prep`, its successor. An agent calls each renderer<sup>G9</sup> exactly as before;
neither renderer has a new flag.

### 5.1 Each renderer finds the repository from a different directory, because their walkthroughs are stored in different places

`diff-review` writes its walkthrough<sup>G15</sup> to `.difit/` inside the repository, so its
renderer<sup>G9</sup> finds the repository from the Markdown file it is given:

**File: `agent-skills/public-skills/skills/diff-review/scripts/render-pdf.py`**

```python {9}
def resolve_profile_args(
    markdown_path: Path,
    converter_bin: str,
    env: Mapping[str, str],
    stderr: TextIO,
    theme: Theme,
) -> list[str] | None:
    try:
        args, note = pdf_profile.resolve_profile_args(markdown_path.resolve().parent, converter_bin, env, date.today().year)
    except pdf_profile.ProfileError as exc:
        emit_error(stderr, theme, str(exc), exc.remedy)
        return None
    ...
```

`review-prep` stores its walkthrough<sup>G15</sup> under the XDG state directory<sup>G16</sup>
(`$XDG_STATE_HOME/ava-review/...`), outside any repository, so the Markdown's
directory would never find a profile<sup>G8</sup>. Its renderer<sup>G9</sup> uses the `--repo` path it
already accepts for locating the review, or the current directory:

**File: `agent-skills/public-skills/skills/review-prep/scripts/render-pdf.py`**

```python {2}
def resolve_profile_args(repo: str | None, converter: str, env: Mapping[str, str], stderr: TextIO) -> list[str]:
    directory = Path(repo) if repo else Path.cwd()
    try:
        args, note = pdf_profile.resolve_profile_args(directory, converter, env, date.today().year)
    except pdf_profile.ProfileError as exc:
        raise RenderError(str(exc), exc.remedy) from exc
    ...
```

Outside any Git repository, `git rev-parse --show-toplevel` fails, the module
returns no options and no note, and both renderers<sup>G9</sup> produce the plain PDF.

### 5.2 A profile error stops the render before the converter starts, so the previous PDF is kept

Both renderers<sup>G9</sup> resolve the profile<sup>G8</sup> after they have found `markdown-to-pdf` and
the Markdown file, and before they start the converter<sup>G3</sup>. A `ProfileError`
therefore becomes each renderer's existing error output, a red message line and
an indented fix line, with exit 1, and the converter never runs. The PDF from
the last successful render stays where it was.

When the profile<sup>G8</sup> passes every check, its options are appended to the existing
converter<sup>G3</sup> call. Both renderers<sup>G9</sup> already render into a staging directory inside
`pdfs/` and move the finished file over the old one in a single rename, so a
converter that rejects an option the profile produced (§4.3) also leaves the
previous PDF in place. In `diff-review`, that staging code moved out of
`render-pdf.py` into a new `pdf_converter.py` as part of this change, with one
addition: the `extra_args` parameter that carries the profile's options.

### 5.3 Each skill carries its own copy of the module, and the review-skills sync tool keeps the two copies identical

The two skills are installed separately and must each work alone, so
`diff-review` cannot import the module from `review-prep`'s folder. The
review-skills test suite enforces self-containment for `review-prep`,
`review-critique`, and `review-respond`, not for `diff-review`:
`test_skill_self_containment.py` runs each of those three skill folders by
itself, and `test_zero_coupling.py` rejects a file in one of them that names
another skill, `diff-review` included. Instead of an import, `review-prep/scripts/pdf_profile.py` is the
canonical copy<sup>G2</sup>, and `diff-review/scripts/pdf_profile.py` is a byte-for-byte
copy, the same arrangement the suite already uses for the vendored review
store helper.

`agent-skills/tests/review-skills/sync_review_skills.py` copies `review-prep`'s
file over the copy in `diff-review`. Its `--check` mode and
`test_pdf_profile_drift.py` both call the same comparison,
`compare_profile_module_copy`, which fails when the copy is changed, a symlink, or
missing while the `diff-review/` folder still exists. Once that folder is
deleted, the check skips the rule, so deleting `diff-review` does not break the
sync tool<sup>G13</sup>, and its one sync rule can be removed afterwards. The
contract file `contracts/pdf-profile.md` is also identical in both skills
today, but the sync tool does not copy or check it.

## 6. Avandar's profile is committed in this repository and copied to every other AvandarLabs repository by a script

This strand<sup>G12</sup> is the one Avandar-specific part of the change. It uses §4's file
format and no code from §5.

### 6.1 Avandar's profile and artwork live in `.ava-review/` at this repository's root, outside the MIT-licensed skills

The skills' folder, `agent-skills/public-skills/`, never names Avandar's
profile<sup>G8</sup>, domain, or artwork; its examples use `example.com`. Avandar's files
sit at the repository root instead:

| File | What it holds |
| --- | --- |
| `.ava-review/pdf-profile.json` | The profile<sup>G8</sup> in §4.1: applies to `@avandarlabs.com` emails; logo header 141 points wide centred near the top; watermark 318.75 points wide at the lower left; grey footer `Avandar Labs \| Copyright © <year>`; margins 66, 66, 72, 54; and the rights notice<sup>G11</sup> |
| `.ava-review/assets/header.png`, `watermark.png` | The logo and watermark from Avandar's official document template |
| `.ava-review/README.md` | States that this directory is the single source, and that the artwork belongs to Avandar Labs and is not covered by any open-source licence of the repository that contains it |

`agent-skills/review-pdf-profile/tests/test_avandar_profile.py` loads this
profile<sup>G8</sup> through the canonical<sup>G2</sup> module and asserts the exact converter<sup>G3</sup>
arguments for every page setting<sup>G7</sup> except the rights notice<sup>G11</sup>, whose opening line
and substituted year it checks, so a change that breaks the committed profile fails the
review-skills test suite.

### 6.2 How `pnpm review-profile:sync` makes each other repository's `.ava-review/` match this repository's

The script never works in a developer's existing clone. Each target repository<sup>G14</sup>
is cloned fresh, one commit deep, into a temporary directory that is deleted at
the end of the run, and `.ava-review/` there is replaced wholesale. With no
option the script reports what would change and writes nothing; `--check` does
the same and exits 1 when any repository differs; `--push` commits and pushes.

Before any target<sup>G14</sup> is touched, `load_source_files` builds two variants of the
source files, one for public targets and one for private ones. A public repository gets every file in this repository's
`.ava-review/` byte for byte, except `.DS_Store`. A private or internal
repository gets the same files with the `callout` key removed from the
profile<sup>G8</sup>, so the rights notice<sup>G11</sup> appears only on public repositories:

**File: `agent-skills/review-pdf-profile/sync_review_pdf_profile.py`**

```python {8-10}
def build_profile_files(source_dir: Path, is_public: bool) -> dict[Path, bytes]:
    files = {
        path.relative_to(source_dir): path.read_bytes()
        for path in sorted(source_dir.rglob("*"))
        if path.is_file() and path.name not in IGNORED_FILE_NAMES
    }
    if not is_public:
        profile = json.loads(files[Path(PROFILE_FILE_NAME)])
        profile.pop("callout", None)
        files[Path(PROFILE_FILE_NAME)] = (json.dumps(profile, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    return files
```

The private variant's `pdf-profile.json` is re-serialized with two-space
indentation, so its layout
differs from the source file even where the values are the same.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  List["Step 1. gh repo list AvandarLabs<br/>keeps every repository except avandar,<br/>homebrew-tap, homebrew-diff-duet,<br/>archived ones, and empty ones"]
  Clone["Step 2. git clone --depth 1<br/>the default branch into a temporary directory"]
  Write["Step 3. Delete the clone's .ava-review/<br/>and write the public or private variant"]
  Add["Step 4. git add --force --all .ava-review"]
  Diff{"Step 5. git diff --cached --quiet:<br/>anything staged?"}
  InSync["Status: in sync"]
  Differs["Status: differs<br/>(no option, or --check)"]
  Push["Step 6. git commit, then<br/>git push origin HEAD:default branch<br/>(--push only). Status: pushed"]
  List --> Clone --> Write --> Add --> Diff
  Diff -->|"no"| InSync
  Diff -->|"yes"| Differs
  Diff -->|"yes, with --push"| Push
```

> *Steps 2 to 6 run once per repository, and a failure at any of them becomes
> that repository's status, "failed: step: reason", without stopping the
> others.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **--check** | The script's option that exits 1 when any repository differs. With no option, the script only reports. |
> | **--push** | The script's option that commits and pushes each repository that differs. |

#### Step 1. `gh repo list AvandarLabs`

Lists up to 1000 repositories with their visibility, archived flag, and
default branch, and `select_targets` keeps the targets in name order. This
repository is skipped as the source, the two Homebrew tap repositories are
excluded by name, archived repositories are skipped, and a repository with no
default branch (an empty one) is
skipped because there is nothing to clone. A repository created later is
picked up by the next run.

#### Step 2. `git clone --depth 1 --branch <default branch>`

Produces a clone of the default branch's newest commit. It depends on nothing
from the other targets.

#### Step 3. `write_profile_files`

Deletes the clone's `.ava-review/` if it exists, then writes exactly the files
of the variant that matches the target<sup>G14</sup>'s visibility. Without the delete, a file removed from the source
would survive in the target forever.

#### Step 4. `git add --force --all .ava-review`

Stages every addition, change, and deletion under `.ava-review/` and nothing
else. `--force` stages a file even when the target<sup>G14</sup>'s `.gitignore` matches it;
without it, a target that ignores `*.png` would receive the profile<sup>G8</sup> without
its images, and every render there by someone whose Git email domain the
profile lists would fail on a missing image.

#### Step 5. `git diff --cached --quiet`

Exit 0 means nothing is staged and the repository is in sync, so no commit is
made. Exit 1 means it differs. Any other exit is a failure of the `diff` step,
rather than being read as "differs".

#### Step 6. `git commit` and `git push origin HEAD:<default branch>`

Runs only with `--push`. The commit message is
`chore: sync the walkthrough PDF profile [skip ci]`, made as the caller's Git
identity. A rejected push, such as one to a protected branch, fails only that
repository.

### 6.3 A push changes nothing outside `.ava-review/` in each target repository

A pushed commit touches nothing outside `.ava-review/`, because step 4 stages
that path alone. A test in `test_sync_review_pdf_profile_guard.py` checks that
the pushed commit's file list is exactly the profile<sup>G8</sup>'s files.

### 6.4 A push never distributes profile files that are not committed in this repository

Before listing any target<sup>G14</sup>,
`ensure_source_committed`, in `agent-skills/review-pdf-profile/source_checks.py`,
runs `git status --porcelain -z --untracked-files=all --ignored=matching` on the
source `.ava-review/` and stops the run when it reports a modified, untracked,
or ignored file other than `.DS_Store`. The check is skipped only when Git
says the source is not inside a repository at all; any other Git failure, such
as a `.git` file that points nowhere, stops the run rather than skipping the
check. Committed is not the same as merged: the check compares the source
files with the current checkout's own commit, so a push from a feature branch
distributes that branch's committed profile<sup>G8</sup>.

In every mode, `validate_source_profile`, in the same file, also confirms that the source
profile<sup>G8</sup> is a JSON object with `"version": 1`. It does not run the page-setting
checks from §4, so a profile with an invalid `footer`, for example, would pass
this check and be pushed; `test_avandar_profile.py` in §6.1 is what catches
that, when the test suite runs.

### 6.5 When the fan-out script fails on one repository, it records that repository's failure and continues with the rest

Every step for a target<sup>G14</sup> runs inside `sync_target`, which turns a
non-zero exit, a command that cannot start, or a file that cannot be written
into that repository's status, so the fan-out script<sup>G5</sup> moves on to the
next repository. Every Git command runs with `GIT_TERMINAL_PROMPT=0`, so a
clone or push that needs credentials fails at once instead of waiting for
input. At the end the script prints one `<name><TAB><status>` line per
repository on stdout. On stderr it prints an error and exits 1 if any
repository failed, and otherwise prints a one-line count of the statuses. An interrupted run still prints the repositories it finished and exits
130.

## 7. Interface changes

The only user-visible change is the PDF itself, shown in the figure in §4.1.
With a matching Git email, a walkthrough<sup>G15</sup> rendered in this repository looks
like the right-hand page there as soon as the renderer<sup>G9</sup> runs. With any other
email, or in a repository with no profile<sup>G8</sup>, it looks like the left-hand page,
which is how every walkthrough PDF looked before.

## 8. Decisions

- **The renderer<sup>G9</sup> script reads a declarative profile<sup>G8</sup> file, rather than the
  agent applying formatting by following skill instructions.** Rendering
  already runs through a script, so a data file costs no agent tokens and
  behaves the same whichever agent runs the skill. A formatting rule that needs
  judgment per document would reverse this.
- **A profile<sup>G8</sup> that applies but is invalid fails the render, rather than
  falling back to a plain PDF with a warning.** A fallback would silently drop
  the rights notice<sup>G11</sup> from a PDF that is about to be attached to a public pull
  request. Evidence that engineers routinely lose renders to profile mistakes
  would argue for a fallback.
- **A profile<sup>G8</sup>'s `version` and `when` keys are checked on every render, and its
  page settings<sup>G7</sup> only for people whose Git email domain it lists, rather than
  checking the whole file on every render.** This keeps an outside contributor from being blocked by a
  page-setting mistake that would not apply to them, at the cost that a broken
  page setting goes unnoticed until someone with a matching email renders. The
  `test_avandar_profile.py` test covers that gap for this repository's own
  profile. A broken page setting reaching other repositories unnoticed,
  because nobody with a matching email rendered there, would argue for
  checking the whole file every time.
- **The profile<sup>G8</sup> applies by Git email domain, rather than by looking up the
  repository's owner or visibility at render time.** The email is already on
  the machine, so rendering stays offline. A need to keep branding off reliably
  for non-Avandar authors would reverse this, since the email can be set to
  anything.
- **`pdf_profile.py` ships as two byte-identical copies, one in each skill,
  with a test that fails when they differ, rather than one skill importing it
  from the other.** The skills are installed
  separately, and the suite forbids `review-prep` from naming any other
  skill (§5.3). Retiring
  `diff-review` removes the duplication.
- **Avandar's artwork is committed in this public repository outside
  `public-skills/`, with a rights note, rather than inside the MIT-licensed
  package or in a private location.** The logo already appears in PDFs attached
  to public pull requests, and outside `public-skills/` it is not part of what
  other teams install. A requirement to keep the artwork out of public view
  would reverse this, and would move it to a private source for the fan-out
  script<sup>G5</sup> to read.
- **Private and internal repositories receive the profile<sup>G8</sup> without the rights
  notice<sup>G11</sup>, rather than the same file public repositories receive.** This keeps
  the rule the earlier publishing tool applied: branding everywhere, the
  rights notice only on public repositories. The code does not record a
  reason beyond that rule.
- **The script that copies the profile<sup>G8</sup> to other AvandarLabs<sup>G1</sup> repositories
  commits straight to each one's default branch, rather than opening a pull
  request per repository.** The code does not record
  why; see Open question 3.

## 9. Deliberately not handled

- There is no profile<sup>G8</sup> per user or per machine, no inheritance between
  profiles, and no way for a profile to include another file or run code.
- Rendering never asks GitHub about the repository; the only condition is the
  Git email domain.
- Neither renderer<sup>G9</sup> changes where it writes its PDF.
- The module does not check that an element fits on the page or that a footer
  token exists; the converter<sup>G3</sup> rejects those (§4.3).
- The personal publishing tool that re-renders PDFs today is changed
  separately, outside this repository, after this change and the fan-out have
  shipped.
- `diff-review`'s own script tests, including the new
  `test_render_pdf_profile.py`, are not run by `pnpm test:review-skills`,
  which runs only `review-prep`, `review-critique`, and `review-respond`
  script suites. That was already true of `diff-review`'s older
  `test_render_pdf.py`.

## 10. Open questions

1. Should the fan-out script<sup>G5</sup> run the full module checks
   (`load_profile` and `build_converter_args`) on the source profile<sup>G8</sup> before a
   push, instead of only confirming `"version": 1`? Today an invalid page
   setting<sup>G7</sup> committed without running the test suite would be pushed to every
   target<sup>G14</sup>, and every render there by an Avandar engineer would exit 1.
2. Should `run-tests.sh` also run `diff-review/scripts/test_*.py`, so the
   legacy renderer's<sup>G9</sup> profile<sup>G8</sup> tests run in CI until that skill is retired?
3. Was pushing straight to each default branch chosen over opening a pull
   request per repository for a reason the code does not record? A protected
   default branch makes that repository fail on every run.
4. When the converter<sup>G3</sup> rejects an option the profile<sup>G8</sup> produced, both renderers<sup>G9</sup>
   still print their existing fix line, which tells the reader to fix the
   Markdown or Mermaid syntax. Should a render with profile options say that
   the profile may be the cause?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. No database, seed data, or app is needed. Confirm the converter<sup>G3</sup> is 0.16.0
   or later:

   ```sh
   markdown-to-pdf --version
   ```

2. From the repository root, run the review skills<sup>G10</sup> suites. They cover the
   module, `review-prep`'s renderer<sup>G9</sup>, the drift check, Avandar's profile<sup>G8</sup>, and
   the fan-out script<sup>G5</sup>. A pass ends with `All review skills suites passed.`

   ```sh
   pnpm test:review-skills
   ```

3. Run `diff-review`'s renderer<sup>G9</sup> tests, which step 2 does not run. A pass ends
   with `OK`.

   ```sh
   cd agent-skills/public-skills/skills/diff-review/scripts && python3 -m unittest test_render_pdf test_render_pdf_profile
   ```

4. Back at the repository root, write a small Markdown file and render it with
   `diff-review`'s renderer<sup>G9</sup>:

   ```sh
   mkdir -p .difit && printf '# Profile check\n\nHello.\n' > .difit/profile-check.md
   ```

   ```sh
   python3 agent-skills/public-skills/skills/diff-review/scripts/render-pdf.py .difit/profile-check.md
   ```

   With an `@avandarlabs.com` Git email, stderr starts with
   `Applying PDF profile`.

   Open `.difit/pdfs/profile-check.pdf` and confirm the logo header, the
   watermark, the grey footer, and the rights notice<sup>G11</sup> box, as in the figure in §4.1.

5. Render again with a different Git email for this one command:

   ```sh
   GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=user.email GIT_CONFIG_VALUE_0=someone@example.com python3 agent-skills/public-skills/skills/diff-review/scripts/render-pdf.py .difit/profile-check.md
   ```

   stderr says the profile<sup>G8</sup> was skipped because the Git email domain
   `example.com` is not listed, and the PDF is plain.

6. Preview the fan-out. It needs `gh auth login`, clones each repository into
   a temporary directory, and pushes nothing:

   ```sh
   pnpm review-profile:sync
   ```

   Each repository prints its name and `in sync` or `differs`.

7. Delete the scratch files:

   ```sh
   rm -f .difit/profile-check.md .difit/pdfs/profile-check.pdf
   ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** AvandarLabs | The GitHub organization that holds Avandar's repositories. The fan-out script<sup>G5</sup> copies the PDF profile<sup>G8</sup> to every repository in it except this one, the two Homebrew tap repositories, and archived or empty ones. |
| **G2** Canonical copy (canonical) | The one file that is edited by hand when the same file must exist in several places. The sync tool<sup>G13</sup> copies it over every other copy, and its check fails when any copy differs. |
| **G3** Converter | The external command-line program `markdown-to-pdf`, which turns a walkthrough's<sup>G15</sup> Markdown into a PDF. Both renderers<sup>G9</sup> run it, and a profile<sup>G8</sup>'s page settings<sup>G7</sup> become options passed to it. |
| **G4** Envelope | The two keys that decide whether a PDF profile<sup>G8</sup> is read at all and whether it applies: `version`, which must be `1`, and `when`. They are checked on every render, before the Git email condition<sup>G6</sup>. |
| **G5** Fan-out script | The script behind `pnpm review-profile:sync` (`sync_review_pdf_profile.py`), which copies this repository's `.ava-review/` to every other AvandarLabs<sup>G1</sup> repository, or reports which ones differ. |
| **G6** Git email condition | The profile<sup>G8</sup>'s `when.gitEmailDomain` key: one domain or a list of domains. The profile applies only when the part of the person's `git config user.email` after the last `@` matches one of them, ignoring case. |
| **G7** Page setting | Any profile<sup>G8</sup> key other than the envelope<sup>G4</sup>: `header`, `watermark`, `footer`, `margins`, or `callout`. Each becomes one or more converter<sup>G3</sup> options, and each is checked only when the profile applies. |
| **G8** PDF profile (profile) | A JSON file, `.ava-review/pdf-profile.json`, that a repository commits to add a header image, watermark, footer, margins, and a rights notice<sup>G11</sup> to the walkthrough<sup>G15</sup> PDFs rendered in it. |
| **G9** Renderer | The script in each review skill<sup>G10</sup>, `render-pdf.py`, that an agent runs to turn a walkthrough<sup>G15</sup> into a PDF. It runs the converter<sup>G3</sup>, and now adds the profile<sup>G8</sup>'s options to that call. |
| **G10** Review skill | A packaged set of instructions and scripts that an AI coding agent follows to prepare a code review, including the walkthrough<sup>G15</sup>. This repository has two that render PDFs: the older `diff-review` and its successor `review-prep`. |
| **G11** Rights notice | The copyright and usage notice that the profile<sup>G8</sup>'s `callout` key holds. It prints once, in a shaded box, before the walkthrough's<sup>G15</sup> content. Private repositories' copies of the profile leave it out. |
| **G12** Strand | One separate piece of work inside this change. Each strand has its own numbered section: the profile<sup>G8</sup> format (§4), the renderers<sup>G9</sup> (§5), and Avandar's profile and its fan-out (§6). |
| **G13** Sync tool | The script `agent-skills/tests/review-skills/sync_review_skills.py`, which copies files shared between the review skills<sup>G10</sup> from their canonical copy<sup>G2</sup> into each skill. It is separate from the fan-out script<sup>G5</sup>. |
| **G14** Target repository (target) | A repository that the fan-out script<sup>G5</sup> copies the profile<sup>G8</sup> into. It is cloned fresh into a temporary directory for each run. |
| **G15** Walkthrough | The design document a review skill<sup>G10</sup> writes for one change, read before the code. It is a Markdown file that the renderer<sup>G9</sup> turns into a PDF. |
| **G16** XDG state directory | The per-user folder for program state under the XDG Base Directory convention: `$XDG_STATE_HOME`, or `~/.local/state` when that is unset. `review-prep` keeps its review files there, outside any repository. |

</small>
