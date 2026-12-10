# Walkthrough PDF profile

`pdf-profile.json` formats the walkthrough PDFs that the review skills render
in this repository: a logo header, a page label, a watermark, a footer,
page margins, and a rights notice. The page label sits at the top right
(`1 of N`). The document title sits on one line at the bottom right of the
footer. It may reach the footer's midpoint, and a longer title ends with an
ellipsis. It applies only when `git config user.email` ends in
`@avandarlabs.com`. Everyone else gets the plain PDF.

The profile contract is documented in
[`pdf-profile.md`](https://github.com/AvandarLabs/avandar/blob/develop/agent-skills/public-skills/skills/review-prep/contracts/pdf-profile.md).

## Source of truth

This directory in the `avandar` repository is the single source. Other
AvandarLabs repositories receive a copy from `pnpm review-profile:sync`, so
edit the files here and rerun that script. A private repository's copy omits
the rights notice.

## Rights

`assets/header.png` and `assets/watermark.png` are Avandar Labs artwork from
the official document template. They are the property of Avandar Labs. They
are not covered by any open-source license that applies to the repository
that contains them, and may not be reused without written permission.
