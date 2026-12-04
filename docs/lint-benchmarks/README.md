# Lint benchmarks

The files in this folder (`oxlint-phase-3.md`, `oxlint-phase-4.md`, and any
later ones) are only intended for planning purposes. They act as stop rules
that keep us from adding lint plugins and rules that slow down lint too much.

Each note records cold and warm lint timings per batch of rules. If a batch
adds too much to the warm median, it needs profiling before it ships. See the
stop rule in `oxlint-phase-3.md` for the exact thresholds.

Nothing in the code, CI, or tooling reads these files. Once we are confident
in our Oxlint suite, they can be deleted. Until then they are helpful for
planning and for developing the lint suite.
