import { List } from "@mantine/core";

type Props = Readonly<{ labelId: string; examples: readonly string[] }>;

/** The example addresses, named by the heading `labelId` points at. */
export function ExampleList(props: Props): JSX.Element {
  return (
    <List aria-labelledby={props.labelId} size="sm" spacing={2}>
      {props.examples.map((example, index) => {
        return <List.Item key={`${index}:${example}`}>{example}</List.Item>;
      })}
    </List>
  );
}
