# Visual direction for explainers and demos

Start with the **proof frame**, the still that lets someone verify a claim.
Finish the sentence “I can tell ___ because I can see ___.” If the only
evidence is a headline, find the actual relationship, result or state change.

## Direct the still

| Term | Decision in the frame | Test |
| --- | --- | --- |
| Subject | Give the decisive number, path or object the strongest contrast or largest type. | Cover the title. What draws the eye first? |
| Support | Group related inputs with alignment, spacing or a shared surface. Keep units and qualifiers next to the value. | Can you count the inputs and read the unit? |
| Structural edge | A quiet rule or change of ground separates groups. | Remove one border. Restore it if grouping gets harder. |
| Data edge | A line that carries a relationship has clear endpoints and enough weight to follow. | Trace a single input to its destination without guessing. |
| Colour key | Give colour a stable job. Separate identity, quantity and state. Pair status with a mark, label or position. | Does a completed step still differ from the current one without hue? |
| Continuity | Keep the same identifiable object, value or aligned axis across views. | Can the viewer find it again after the cut? |

Reserve large shifts in colour for a change that matters. A continuous scale
can explain magnitude. A gradient behind unrelated labels adds a second
signal the viewer has to interpret. Use a rounded enclosure for a genuine
group or control. When every row has a pill, a shadow and a border, try
removing one layer at a time. Preserve useful row bands in dense tables.

For a comparison, keep scale and positions comparable. For a metric, set the
number and its unit above supporting labels in the type hierarchy. A series
of decorative bars cannot establish a trend. For a process, distinguish
pending, current and complete through the existing marks and their contrast.

### Use the existing theme

Read [video theme](../../../../docs/video-theme.md). Start with the narrowest
scope that expresses the choice. Use a preset override for an isolated issue,
such as `overrides["source-merge"].components.SourceMerge.defaultProps.outEdgeAlpha`.
Look at `Panel` for framing, `Edge` for paths and the preset's own component
defaults for marks. Use `other.video.semantic.text.graphic` for type roles
and `other.video.semantic.color` for colour roles. Check every consumer before
changing a shared atomic swatch. Keep the renderer free of literal styling.

### Still review

Compare the same preset, content, frame and viewport side by side. Change
only static tokens. At roughly 350 pixels wide, point to the subject, trace
the relationship and identify the result. At delivery size check labels,
units, contrast, clipping and overlaps. Inspect an intermediate state and
the settled one. Reject a cleaner version if it makes a relationship harder
to follow. Record any missing content or timing problem separately.

For overlays, name what each layer is attached to. A label on an object
follows that object. A screen caption keeps its margin. Check the thinnest
line and smallest label over the brightest, darkest and busiest frames,
including a frame between settled views. If the background swallows a mark,
quiet the local background or strengthen that role before adding a halo.

### Read a reference

Compare a page recording with its embedded media when both are available.
Track two fixed landmarks inside the app and the outer frame. If the page
moves as a unit relative to a pinned header, check for scrolling. In a
zoom, glyphs and landmark spacing scale together. Reflow can move a panel
while the type stays the same size. A moving bright region over unchanged
landmarks is a focus mask. Check its position between stops as well as at
each target. A manual scroll recording gives the order of events.
Its pauses are a poor basis for film timing.

Name what depth explains before using it. A stack can locate a failed batch
under a processing step. Parallel edges help compare layers. Perspective
and occlusion can show travel between views. If a flat diagram makes the
same relationship easier to see, keep it flat. Reserve camera and depth
changes for the shot brief, outside a static theme pass.

### Action review

Use interface references for framing, pointer behaviour and the interval
between an action and its visible result. Preserve the actual product's
appearance and data. Hold a stable landmark, show the target before the
pointer acts, then let the result settle before moving on. A close-up earns
its place when it reveals a detail the wider view hides.

For example, four feeds converge on one named dataset. Keep the inputs
countable, give the outgoing path more weight than the panel rules and
show the validation result only when supported by the data. Carry the
same dataset name into the product. Show the user opening that dataset,
then hold its recorded validation status and count together. A click or
a success toast alone cannot verify the count.

Inspect setup, action and consequence as three stills. Then watch the
sequence muted at normal speed to judge whether the eye can follow it and
the result stays readable. Static theme review ends with the stills.
