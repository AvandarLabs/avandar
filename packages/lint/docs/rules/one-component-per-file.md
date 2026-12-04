# One component per file

One component per file (avlint-ts-033) is enforced by the built-in
`react/no-multi-comp` rule, printed as `react(no-multi-comp)`, configured with
`{ "ignoreStateless": false }` so function components count as well as class
components. It reports every component after the first in a file, naming it.
It offers no fix.

```text
src/components/Card.tsx:7:17: error react(no-multi-comp): Declare only one
React component per file. Found: CardTitle help: Move this component to a
separate file.
```

## Examples

```tsx
// Reported: Card.tsx declares two components
export function CardTitle(props: TitleProps): React.JSX.Element {
  return <h2>{props.title}</h2>;
}

export function Card(props: Props): React.JSX.Element {
  return (
    <section>
      <CardTitle title={props.title} />
    </section>
  );
}

// Expected: CardTitle.tsx holds CardTitle, and Card.tsx imports it
import { CardTitle } from "./CardTitle";

export function Card(props: Props): React.JSX.Element {
  return (
    <section>
      <CardTitle title={props.title} />
    </section>
  );
}
```

## Repair

- **Move the component to its own file.** Give it a file named after the
  component, next to the one that uses it, and import it. This is the usual
  repair, and it applies to private components as well as exported ones.
- **Inline it.** When the second component is a few lines of JSX used once,
  write that JSX in place in the first component.
- **Turn it into data.** When the second component only maps values to
  fixed markup, such as a label per status, replace it with a lookup object
  the first component reads.

The catalog entry also asks for no JSX-only render helper, a function that
returns JSX without being a component. The built-in rule does not check that
part, so review still does.

## Not reported

- A file with one component, whatever else it exports.
- Functions that do not return JSX.

## Reasoned disables

A reasoned disable fits a test file that defines small components only to
render them in its tests, where moving each one to its own file would
separate it from the only test that uses it:

```tsx
// oxlint-disable-next-line react/no-multi-comp -- Test-only probe component
function Probe(): React.JSX.Element {
```

When the reason does not fit on one line, use the two-line block form:

```tsx
/* oxlint-disable-next-line react/no-multi-comp --
   Probe components exist only to render this hook under test */
function Probe(): React.JSX.Element {
```

`avandar/require-disable-reason` lists this rule in its `ruleNames` option,
so a disable without a reason is reported.
