# No translation function escape

`avandar/no-translation-function-escape` (avlint-ts-035) reports the reference
when the `t` macro translator is passed or stored as a value. It resolves the
named `t` import from `@lingui/core/macro`, a directly destructured `t` from the
`@lingui/react/macro` `useLingui()` hook (including renamed bindings), and the
corresponding direct `useLingui().t` member reference.

## Examples

```tsx
// Reported
const { t } = useLingui();
const label = buildLabel(kind, t);

// Expected when the message can be selected in the macro scope
const { t } = useLingui();
const label = kind === "number" ? t`Number` : t`Text`;
```

```ts
// Expected when the helper owns message selection
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";

function buildLabel(kind: string, i18n: I18n): string {
  return i18n._(kind === "number" ? msg`Number` : msg`Text`);
}
```

```tsx
const { i18n } = useLingui();
const label = buildLabel(kind, i18n);
```

## Repair

- Compute translated text directly in the lexical macro scope, and pass that
  text to the recipient. This is appropriate for arguments, returned text,
  aliases and stored props where the recipient needs the finished message.
  Preserve the point at which a message is selected and recomputed when the
  locale changes.
- When a helper selects or formats messages using its own inputs, pass the
  reactive `i18n` value from `useLingui()` instead. Define extractable `msg`
  descriptors at the helper's own call sites and resolve them with `i18n._`.
  Update the helper's parameter and all callers together.

Lingui extraction recognizes a macro in its own lexical scope. Calling a
translator received as a value can leave the helper's strings out of the
catalog. An automatic edit cannot determine the recipient's intended message
selection, preserve callback timing, or replace a callable with translated text
without knowing the recipient's contract.

## Exclusions

The rule covers arguments, explicit and concise returns, assignments and alias
initializers, parameter and destructuring defaults that reference an existing
translator, object values (including shorthand), and array storage in JS,
JSX, TS and TSX files. Direct JSX prop and expression child escapes are
checked in `.jsx` and `.tsx` files. Transparent TypeScript assertions around the
reference do not prevent reports. It leaves indirect or ambiguous translator
origins, including bindings with destructuring defaults, changed bindings,
computed and optional member access, unrelated imports and shadowed names for
review.

Direct macro tags or calls, their translated results, ordinary object keys,
type positions, `msg` descriptors and reactive `i18n` are valid. A nested
callback may call the macro lexically without passing the translator into the
callback. Direct elements of dependency arrays for the resolved React
`useEffect`, `useLayoutEffect`, `useMemo`, `useCallback` and
`useImperativeHandle` hooks are exempt, so dependencies can reflect locale
changes.

## Reasoned disables

Only disable a report if there is independent extraction evidence at the
recipient's call sites. For example, a custom build-time transform that
recognizes an additional macro registration must have an extraction test
covering the registered messages.

```ts
// oxlint-disable-next-line avandar/no-translation-function-escape -- Registration transform extraction is covered by its catalog test
registerExtractedFormatter(t);
```
