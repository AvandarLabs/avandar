# PDF profile

A repository can give its walkthrough PDFs its own formatting by committing a
profile. The renderer finds and applies it on its own. No mode passes
formatting options, and the agent has nothing to do.

## Location

`<repository root>/.ava-review/pdf-profile.json`. Image paths in the profile
are relative to the `.ava-review/` directory. The renderer reads the file in
the working tree. It looks in the repository that contains the current
directory, or the `--repo` path when the renderer takes one. A renderer given
a Markdown file looks in the repository that contains that file instead.
Outside any repository, the plain PDF is used.

## Shape

```json
{
  "version": 1,
  "when": { "gitEmailDomain": "example.com" },
  "header": { "image": "assets/header.png", "x": 235.5, "y": 730, "width": 141, "opacity": 1 },
  "headerText": { "template": "${right}pages ${pageNum} of ${totalPages}", "x": 66, "y": 746, "width": 480, "opacity": 1 },
  "watermark": { "image": "assets/watermark.png", "x": 72, "y": 72, "width": 318.75, "opacity": 1 },
  "footer": { "template": "${left}Example Inc | Copyright © ${year}${right}${title}", "x": 77.25, "y": 20, "width": 440, "opacity": 1 },
  "margins": { "left": 66, "right": 66, "top": 72, "bottom": 54 },
  "callout": "**Copyright © ${year} Example Inc.** All rights reserved."
}
```

| Key | Required | Meaning |
| --- | --- | --- |
| `version` | Yes | Must be `1`. |
| `when` | No | Conditions that must all pass for the profile to apply. Absent means it always applies. |
| `when.gitEmailDomain` | No | A domain, or a list of domains. Passes when the part of `git config user.email` after the last `@` equals one of them, ignoring case. An unset email fails. |
| `header`, `watermark` | No | A raster image repeated on every page. `image` is required. `x`, `y`, `width`, and `opacity` are optional. |
| `headerText` | No | `template` is required and goes to `markdown-to-pdf` as `--header-text`, so its footer variables work. Drawn on every page from the top band. `x`, `y`, `width`, and `opacity` are optional. |
| `footer` | No | `template` is required and goes to `markdown-to-pdf` unchanged, so its footer variables work. `x`, `y`, `width`, and `opacity` are optional. |
| `margins` | No | Any of `left`, `right`, `top`, `bottom`, in PDF points. |
| `callout` | No | Inline Markdown shown once in a shaded box before the content. `${year}` becomes the current year. |

Coordinates, widths, and margins are in PDF points. Opacity runs from 0 to 1.

The page is US Letter, 612 by 792 points. `x` and `y` set the lower-left
corner of an element, measured from the page's bottom left. For an image,
`width` sets its width, and the height follows the image's aspect ratio.
Margins are insets from each page edge. Numbers must be between 0 and 100000
(opacity between 0 and 1), and an element must fit on the page.

## Rules

- Unknown keys are rejected at every level of a profile that applies. A profile
  whose `when` condition fails is not checked beyond its envelope.
- An `image` must be a relative path that stays inside `.ava-review/` after
  symlinks are resolved, and must name a `.png`, `.jpg`, or `.jpeg` file.
- A profile is data. It cannot name a command, pass a raw converter option,
  or read a file outside `.ava-review/`.
- The `when` condition picks a default format. It is not access control.

## Outcomes

| Situation | Result |
| --- | --- |
| No profile | The plain compact PDF. |
| Something other than a regular file at the profile path, such as a directory or a broken symlink | The render fails with exit 1. No PDF is written or replaced. |
| The file cannot be read, is not valid JSON or a JSON object, or has an invalid `version` or `when` | The render fails with exit 1. No PDF is written or replaced. |
| A `when` condition fails | The plain compact PDF, with one stderr line saying why. The rest of the profile is not checked. |
| The profile applies | The formatted PDF, with one stderr line naming the profile. |
| The profile applies but another key is invalid, or `markdown-to-pdf` is older than 0.16.0 or its version cannot be read | The render fails with exit 1. No PDF is written or replaced. |
| `markdown-to-pdf` rejects an option the profile produced (for example, an element that does not fit on the page, an unknown footer `${token}`, or a link or image in the callout) | The render fails with exit 1 and the converter's message. No PDF is written or replaced. |

A profile that applies never falls back to a plain PDF, so a rights notice is
not dropped silently.
