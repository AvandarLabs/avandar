# @avandar/utils

## 0.6.0

### Minor Changes

- feat: Added comment and documentation lint rules ([#355](https://github.com/AvandarLabs/avandar/issues/355))

- feat: Oxlint TypeScript guided lints ([#358](https://github.com/AvandarLabs/avandar/issues/358))

### Patch Changes

- chore(lint): enable name-large-inline-object-type and fix backlog ([#366](https://github.com/AvandarLabs/avandar/issues/366))

- chore(lint): enable no-double-assertion and fix backlog ([#367](https://github.com/AvandarLabs/avandar/issues/367))

- chore(lint): enable function-signature-shape and fix backlog ([#368](https://github.com/AvandarLabs/avandar/issues/368))

## 0.5.0

### Minor Changes

- feat: Added deterministic linting for several rules and removed them from non-deterministic reviews ([#330](https://github.com/AvandarLabs/avandar/issues/330))

- feat(lint)!: enforce guided rules with encoded exceptions ([#347](https://github.com/AvandarLabs/avandar/issues/347))

### Patch Changes

- refactor: clear lint backlog for native guided rules ([#342](https://github.com/AvandarLabs/avandar/issues/342))

- chore: upgrade TypeScript to 6.0 ([#351](https://github.com/AvandarLabs/avandar/issues/351))

## 0.4.0

## 0.3.0

### Minor Changes

- feat(filters): match an empty column with is null (e89d8cc)

### Patch Changes

- fix(filters): keep an is-null filter when bucketing by operator (3626c3d)

- chore(lint): replace eslint directives with canonical oxlint rules (605670e)

- refactor: Local supabase switching should use env vars instead of config.toml ([#320](https://github.com/AvandarLabs/avandar/issues/320))

## 0.2.0

### Minor Changes

- Replace prettier with oxfmt ([#289](https://github.com/AvandarLabs/avandar/issues/289))

- feat: Add guards for emptines to utils package ([#311](https://github.com/AvandarLabs/avandar/issues/311))

### Patch Changes

- Merged with GIS PDF export (a625efc)

- Redesigned dataset manager views ([#292](https://github.com/AvandarLabs/avandar/issues/292))

- refactor: Query columns and Query Result columns now use stable ids ([#304](https://github.com/AvandarLabs/avandar/issues/304))

- fix(billing): recover a missed subscription sync before showing the plan picker ([#315](https://github.com/AvandarLabs/avandar/issues/315))

## 0.1.2

## 0.1.1

### Patch Changes

- [`77b4eda`](https://github.com/AvandarLabs/avandar/commit/77b4eda7b1f18c333cac890d54d9d077ce651f76) Thanks [@jpsyx](https://github.com/jpsyx)! - Publish over npm trusted publishing (OIDC) instead of a long-lived npm token.
  No functional or API changes; package contents are identical to 0.1.0.
