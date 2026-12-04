# Handler names

`avandar/handler-names` (avlint-ts-021) reports a variable or function
declaration whose name starts with `handle` followed by an uppercase letter,
such as `handleClick`. Handlers in this codebase are named with an `on`
prefix. The rule reports each binding once, at its first declaration, with no
fix, so a function with overload signatures is reported once.

```text
avlint-ts-021: Name event handlers with an on prefix, not handle.
`handleClick` starts with handle. Rename it to start with on, such as onClick
for handleClick. See packages/lint/docs/rules/handler-names.md.
```

## Examples

```tsx
// Reported
export function SaveButton(props: Props): React.JSX.Element {
  const handleClick = (): void => {
    props.onSave();
  };
  return <button onClick={handleClick}>Save</button>;
}

// Expected
export function SaveButton(props: Props): React.JSX.Element {
  const onClick = (): void => {
    props.onSave();
  };
  return <button onClick={onClick}>Save</button>;
}
```

## Repair

- **Swap the prefix.** Rename `handleClick` to `onClick`. This is the usual
  repair.
- **Add the subject.** When the `on` name would collide with a prop or
  another binding in scope, such as an `onClick` prop the component also
  receives, name what the handler reacts to: `onRowClick`, `onSaveClick`.
- **Alias a destructured key.** When the name is a key a library or caller
  chose, keep the key and rename the binding:
  `const { handleClick: onClick } = props`. The aliased form is not
  reported.

## Not reported

Only names this file declares as variables or functions are reported:
`const`, `let` and `var` declarators, including each name a destructuring
pattern binds and `for...of` variables, plus function declarations and
`declare function` signatures. Names that keep a choice made elsewhere are
not reported:

- object keys and methods (`{ handlePaste() {} }`), which a library API often
  dictates;
- JSX attribute names (`<Field handleRef={ref} />`);
- type members (`type Props = { handleKey: () => void }`);
- class members (`class Editor { handlePaste() {} }`);
- parameters, including destructured props (`function Row({ handleClick })`);
- imports (`import { handleClick } from "x"`);
- function expression and class names (`function handleRead() {}` used as a
  value, `class handleStore {}`);
- member access (`editor.handlePaste()`);
- names where `handle` is not followed by an uppercase letter, such as
  `handle`, `handler`, `handles` and `handle_click`.

## Reasoned disables

A reasoned disable fits a declaration whose name a library or framework reads
by name, such as a function another tool looks up as `handleEvent`:

```ts
// oxlint-disable-next-line avandar/handler-names -- Library callback name
const handleEvent = (): void => {
```

When the reason does not fit on one line, use the two-line block form:

```ts
/* oxlint-disable-next-line avandar/handler-names --
   The worker runtime calls the exported handleMessage function by name */
export function handleMessage(event: MessageEvent): void {
```
