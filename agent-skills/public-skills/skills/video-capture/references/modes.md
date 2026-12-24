# Modes

A mode sets three things: the persona you write as, the order of the story,
and the overlay's look. Pick it before writing a single caption.

## How to pick

Ask what the viewer must take away. The first row that fits wins:

| The viewer must see | Signs | Mode |
| --- | --- | --- |
| What a change does: the app before it, then after it | The user says PR, pull request, before and after, or "what changed", or wants to see a fix working | `pr` |
| Something that does not work, with no fix to show | The user says bug, repro, broken, regression, or "show the problem". The issue is labeled Bug, or has steps to reproduce, expected versus actual, or an error message | `bug` |
| What a feature does, whatever was there before | Anything else: a demo, a walkthrough, a release note | `showcase` |

A defect that a pull request still has is a `bug` video: there is no fixed
version to compare it with. When the request is unclear, ask which one the
viewer needs.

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

## `pr`: show what a change does

**Persona:** the engineer who made the change, showing it to a reviewer who has
not read the diff: what was wrong, what works now, and what is new.

**Run both versions first:**

1. The old version is the commit the change started from
   (`git merge-base <target-branch> HEAD`), in its own checkout on its own port.
   The new version is the change. Give both the same data, viewport and steps:
   one function in the scene does the steps on either side. If they share a
   database, create the data for each side and remove it afterwards.
2. List what a user can see change, from the diff. Try each one on the old
   version. What happens there picks its badge, not what the change's own
   description calls it:

| On the old version | Badge on the new version | Closing card row |
| --- | --- | --- |
| It was there, and did nothing or the wrong thing | `Now works` | Fixed |
| It worked, and now works differently | `Changed` | Changed |
| It was there, and the change removes it | `Changed` | Removed |
| It did not exist | `New` | New |

Every caption has one of these badges as its `step`, or `Before` on the old
version. Never call a fix new, or something new fixed.

**Story:** (see [the example](../examples/pr-scene.mjs))

1. **Old version:** one caption says what the user wants to do, and the video
   does it.
2. **What was broken:** a caption starting with `**Broken:**` names every
   visible symptom, each boxed `problem`. Gate the broken state first. If the
   old version worked, say what it did instead, and do not call it broken.
3. **Same steps on the new version:** say they are the same, then box `fine`
   what was broken, in the same place. Gate it too.
4. **New things:** one beat each, boxed `info`. A gate on the old version shows
   that it was not there.
5. **Persistence:** when the change saves something, reload and gate that it is
   still there.
6. **Card:** `rows` of Fixed, Changed, Removed and New, then Not shown, which
   names the rest of the change without saying that it works. Claim only what
   the video shows.

With several fixes, show each as its own old and new pair, the most important
first.

**Captions:** say what the viewer sees, not what the code does. The badge
already says which version it is, so do not repeat it in words. Leave branch
names out.

**Look:** the `showcase` cursor and click burst. Each caption's edge and badge
have the color of its side, like a diff: red for `Before`, green for `Now works`
and `Changed`, blue for `New`. Any other badge stays grey.

### When the old version is hard to show

- **Everything is new.** Open on the old version where the new thing would be,
  with one `Before` caption on what people had to do without it. If even that
  place did not exist, start with `New`.
- **It does not start.** Repair only what stops it, for example with its own
  database at its own schema, or its own dependencies. Leave the code behind the
  old behavior alone. Say on the card and to the user what you repaired.
- **It cannot be made to run.** Record only the new version. Pick each badge
  from the old code and the issue, since you cannot try it. Say in words what
  the old version did and how you know, in a card row called
  `Before (not recorded)`, and tell the user why it is missing.
- **It is not broken the way the change says.** The gate fails. Tell the user
  instead of loosening the gate: the change may fix something else.

**Never stage the old version.** All `Before` footage comes from the old
version's own checkout. Do not undo the fix in the new version, edit the page,
or mock a response to bring the old behavior back, even labeled as recreated. A
reviewer takes the footage as proof, and a staged one only proves that you can
break the new version.

### When the new version misbehaves

A flash of a wrong value, a blank panel or a jump on the new version is a
finding about the change. Look for one in `clicks-sheet.jpg`, which shows the
moment after each click, and in any gate that only passes after a wait. Tell the
user what happens and when in the video. Never trim it out, hold past it, or
wait it out off camera. Record again once it is fixed. If the user wants the
video before that, name the defect on the card in a `Still wrong` row.
