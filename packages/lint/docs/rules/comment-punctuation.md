# Comment punctuation

`avlint-common-003` is reported by `avandar/no-comment-em-dash` in Oxlint and
Stylelint. Each comment token containing U+2014 gets one diagnostic. Strings,
templates, regular expressions, JSX text and CSS values are outside the rule.
CSS comments inside selectors and values still count as comments.

## Repair

Choose punctuation for the relationship between the clauses. Use a period for
separate sentences, a colon for an explanation or a hyphen for a short aside.

```ts
// Invalid: A record can be absent — the cache may still be empty.
// Valid: A record can be absent. The cache may still be empty.
```

Fix punctuation only in comments. Keep U+2014 in literals when it is part
of displayed copy, a regular expression or an external data format.
For verbatim third-party text that must stay intact, use a narrowly scoped
disable with a reason identifying the source or requirement. See the
[disable syntax](README.md#require-disable-reason).
