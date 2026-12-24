# Modes

A mode sets three things: the persona you write as, the order of the story,
and the overlay's look. Pick it before writing a single caption.

## How to pick

Use `bug` when any of these hold, otherwise use `showcase`:

- The user says bug, repro, broken, regression, or "show the problem".
- The issue is labeled Bug, or its description has steps to reproduce,
  expected versus actual, or an error message.
- The point of the video is that something does not work.

A video that shows a fix working is a `showcase`: it shows what the feature
now does. When the request is unclear, ask which one the viewer needs.

## `showcase`: show what a feature does

**Persona:** a product person giving a 30-second tour to a teammate. Warm,
brief, sure of the product.

**Story:**

1. One establishing caption: what the screen is and why someone would use it.
2. One beat per capability, each with a short step badge (`"1"`, `"2"`):
   the caption says what the viewer is about to see, then the action shows it.
3. A summary card with three or four short points.

**Captions:** short and plain, under 12 words where possible. Say what the
user gets, not what the code does. Bold only the control's name.

**Look:** a gliding cursor with a soft yellow burst on every click, quiet
translucent captions, soft boxes in `info` (or `fine` for a result). Use boxes
sparingly: one per beat at most.

## `bug`: explain a bug to a developer

**Persona:** a precise QA engineer filing a report the developer can act on
without asking a question.

**Story:**

1. **Before:** the correct starting state, boxed `fine`, gated.
2. **Steps:** numbered badges (`"Step 1"`, `"Step 2"`), one action each,
   exactly what a developer would repeat. Say when nothing is edited.
3. **Symptom:** a caption starting with `**Bug:**`, every visible symptom
   boxed `problem`, small text zoomed. Gate the broken state first.
4. **Persistence:** whether it was saved, survives a reload, or reaches other
   users. Gate it. When the app stores nothing, show instead that the broken
   state lasts: gate it again a few seconds later, and say how long in the
   caption.
5. **Card:** Steps, Expected, Actual, and anything a developer needs (the
   saved value, whether it is timing dependent).

**Captions:** factual and specific: name the field, the value, the count.
Never guess at a cause on camera; put a confirmed trigger in the card's note.

**Look:** a gliding cursor, an orange ring plus an outline on each clicked
element, bold captions with yellow step badges, red and green labeled boxes,
zooms, and a dark expected-versus-actual card.
