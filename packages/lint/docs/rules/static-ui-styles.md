# Static UI styles

`avandar/static-ui-styles` (avlint-ts-039) reports fully static `style` and
`styles` objects and a finite set of Tailwind utility class tokens.

```tsx
<Box style={{ color: "red" }} className="w-full" />
```

Move static declarations into a CSS Module or use an equivalent Mantine prop:

```tsx
<Box className={css.box} />
<Box p="md" style={{ width }} />
```

Choose the replacement after checking inheritance, selector specificity, and
responsive and interaction states. An automatic edit cannot guarantee those
behaviors or select the appropriate module and prop. Dynamic objects, Mantine
shorthands and ambiguous class names remain outside this rule. When an inline
style or utility is necessary, use a reasoned next-line disable explaining why.
