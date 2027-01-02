# Translated display copy

`avandar/translated-display-copy` (avlint-ts-035) reports literal text in JSX
children and the `label`, `placeholder`, `title`, `aria-label`,
`aria-description` and `alt` props. It also reports literal notification titles
and messages passed to the known notification APIs, including in plain modules.
The rule requires a Unicode letter and points to the text or string literal.
JSX text and directly quoted JSX attributes account for the letters, spaces and
symbols represented by character entities. Diagnostics point to the original
source. JavaScript string and template literals retain their literal contents.

## Examples

```tsx
// Reported
const view = <Button title="Save changes">Save</Button>;
notifyError("Save failed", "Try again");

// Expected
import { Trans, useLingui } from "@lingui/react/macro";

function SaveButton() {
  const { t } = useLingui();
  return <Button title={t`Save changes`}><Trans>Save</Trans></Button>;
}
```

```ts
// Expected in a plain module
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { notifyError } from "@/utils/notifications/notify";

notifyError(i18n._(msg`Save failed`), i18n._(msg`Try again`));
```

## Repair

- For JSX child text, use `<Trans>` around the whole message, including any
  formatting elements and interpolated values the translator needs to reorder.
  For a string-valued child expression, an extractable Lingui message can also
  supply the translated string.
- For a string-valued display prop, call the `t` macro in its own lexical
  scope or resolve a `msg` descriptor with `i18n._`. Some props require a
  string, so inserting a JSX element could change the value type. Translate
  a literal display prop independently even when the surrounding JSX belongs
  to a `<Trans>` element.
- Translate `title` and `message` values at the notification caller. For
  `notifyError` with positional title and message, translate both. Keep raw
  host text in the separate `detail` field. In components and hooks use the
  reactive Lingui instance so locale changes are reflected in rendered text.

An automatic edit cannot choose coherent message boundaries, interpolation
names, or the appropriate reactive translation scope. Choose the repair that
preserves the component and notification APIs, then verify extraction.

## Exclusions

The rule checks the direct JSX text and literal string or interpolation-free
template positions above in .jsx and .tsx files. Notification calls are also
checked in .js and .ts files. It exempts text owned by binding-resolved `Trans`,
`Plural`, `Select` and `SelectOrdinal` from `@lingui/react/macro`, including
nested formatting elements and choice macro options. Named aliases must be
component names, and namespace members must resolve to the macro import.
Shadowed names and lowercase intrinsic tags have no exemption. Independent
attributes, including JSX rendered in a formatting element's attribute, keep
their own display positions. Children of technical `code`, `pre`, `style` and
`script` elements are exempt, including JSX in conditional child expressions
and through transparent TypeScript wrappers. Their independent display props
are still checked. A fragment or wrapped expression inside a macro is not
proof that its child text is extracted, so those positions are still checked.

Notification checks resolve the named `notifySuccess`, `notifyWarning` and
`notifyError` imports from `@/utils/notifications/notify`, and `show` or
`update` on the named `notifications` import from `@mantine/notifications`.
They check ordinary static `title` and `message` properties, skipping objects
with spreads or unknown keys and repeated display keys. Unrelated receivers,
computed or optional calls, and dynamically selected strings remain for review.
The second positional `notifyError` argument is checked when its first argument
is a literal string or static template.

Internal props and values, IDs, technical details, logs, thrown non-display
errors, bare URL or email tokens, whitespace, numeric and symbolic text, and
already translated expressions are excluded. The rule does not infer which
arbitrary expressions eventually become display copy.

## Reasoned disables

Use a reason specific to the literal when it must remain an exact technical
or standardized name in every locale.

```tsx
// oxlint-disable-next-line avandar/translated-display-copy -- Standard protocol name used verbatim in every locale
const icon = <Icon title="OAuth 2.0" />;
```
