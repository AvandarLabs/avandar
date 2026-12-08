# Review protocol v1 conformance fixtures

Byte-for-byte copies of the review protocol v1 conformance fixtures:
`paths.json`, `invalid_expectations.json`, and every valid and invalid
`threads`, `viewed`, and `guide` document. `dif` tests its addressing,
validation, and serialization against them.

Never edit these files by hand. When the protocol fixtures change, copy them
again and run the byte-for-byte comparison in the M4 plan's final
verification.
