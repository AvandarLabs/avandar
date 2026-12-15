# No double assertion

`avandar/no-double-assertion` (avlint-ts-026) reports a type assertion made
through `unknown`: `value as unknown as Target`, `<Target><unknown>value`, or
the two mixed. Routing a value through `unknown` turns off the check that the
two types are related, so the cast keeps compiling after they drift apart and
the mismatch surfaces at runtime. It reports each double assertion once, with
no fix.

```text
avlint-ts-026: Do not assert a type through `unknown`. This assertion casts
through `unknown`, which skips the check that the value's type and the target
type are related. Delete it if the value already fits, otherwise fix the
upstream type, and keep it only with a reasoned disable when TypeScript
cannot prove the relationship. See
packages/lint/docs/rules/no-double-assertion.md.
```

## Examples

```ts
// Reported
type Props = { tooltipProps?: unknown };
<Chart tooltipProps={tooltipProps as unknown as TooltipProps} />;

// Expected
type Props = {
  tooltipProps?: ComponentProps<typeof Chart>["tooltipProps"];
};
<Chart tooltipProps={tooltipProps} />;
```

## Repair

Delete the whole assertion, then read what the type checker says:

- **No error: leave it deleted.** The value already fits, and the cast only
  hid future drift.
- **An error: fix the type upstream.** The cause is usually a parameter or
  field typed `unknown` that should carry a real type. Fixing it there
  removes the cast at every use.
- **Narrow it to one assertion.** When a single `as Target` compiles, use it.
  It still checks that the two types overlap.
- **Keep it with a reasoned disable.** Only when TypeScript genuinely cannot
  prove the relationship, which in practice means a generic boundary such as
  a runtime string checked against `Paths<T>`. Name the type it cannot
  prove.

```ts
/* oxlint-disable-next-line avandar/no-double-assertion --
   A runtime path string cannot prove Paths<TConfig> */
const path = rawPath as unknown as Paths<TConfig>;
```

A partial test double is not an exception: build it with a typed factory or
`satisfies Partial<T>` instead.

## Not reported

- A single assertion, including `value as unknown` on its own and
  `as const`.
- `value as any as Target`. `typescript/no-explicit-any` already reports its
  `any`, and replacing that with `unknown` leads here.
