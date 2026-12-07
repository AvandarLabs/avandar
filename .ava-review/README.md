# Walkthrough PDF profile

`pdf-profile.json` formats the walkthrough PDFs that the review skills render
in this repository: a logo header, a watermark, a footer, page margins, and a
rights notice. It applies only when `git config user.email` ends in
`@avandarlabs.com`. Everyone else gets the plain PDF.

The profile contract is documented in
`agent-skills/public-skills/skills/review-prep/contracts/pdf-profile.md`.

## Source of truth

This directory in the `avandar` repository is the single source. Other
AvandarLabs repositories receive a copy from `pnpm review-profile:sync`, so
edit the files here and rerun that script. A private repository's copy omits
the rights notice.

## Rights

`assets/header.png` and `assets/watermark.png` are Avandar Labs artwork from
the official document template. They are the property of Avandar Labs. They
are not covered by this repository's CPAL-1.0 license or by the MIT license
of `agent-skills/public-skills/`, and they may not be reused without written
permission.
