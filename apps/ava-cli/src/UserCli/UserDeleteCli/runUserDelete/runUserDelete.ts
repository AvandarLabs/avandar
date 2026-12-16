/** Who to delete, from `--email` or `--id`. */
export type UserDeleteTarget =
  | Readonly<{ kind: "email"; email: string }>
  | Readonly<{ kind: "id"; id: string }>;
