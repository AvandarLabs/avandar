"""Build a small real TrueType input for offline generation regressions."""

import hashlib
import json
import sys
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

root = Path(sys.argv[1])
points = [32, *range(48, 58), 72, 120, 0x2192]
names = [".notdef", *["u%04X" % point for point in points]]
builder = FontBuilder(1000, isTTF=True)
builder.setupGlyphOrder(names)
builder.setupCharacterMap(dict(zip(points, names[1:])))
glyphs = {}
for name in names:
    pen = TTGlyphPen(None)
    if name != "u0020":
        height = 700 if name == "u0048" else 500
        pen.moveTo((0, 0))
        pen.lineTo((500, 0))
        pen.lineTo((500, height))
        pen.lineTo((0, height))
        pen.closePath()
    glyphs[name] = pen.glyph()
builder.setupGlyf(glyphs)
builder.setupHorizontalMetrics({name: (600, 0) for name in names})
builder.setupHorizontalHeader(ascent=900, descent=-250)
builder.setupOS2(
    version=4,
    sTypoAscender=800,
    sTypoDescender=-200,
    sTypoLineGap=20,
    usWinAscent=900,
    usWinDescent=250,
    fsSelection=0xC0,
)
builder.setupNameTable(
    {
        "familyName": "Fixture",
        "styleName": "Regular",
        "uniqueFontIdentifier": "Fixture",
        "fullName": "Fixture",
        "psName": "Fixture",
    }
)
builder.setupPost()
builder.setupMaxp()
builder.font["head"].created = builder.font["head"].modified = 3406620153
builder.save(root / "fixture.ttf")
(root / "OFL.txt").write_text("Fixture license notice\n")
sha = lambda filename: hashlib.sha256(
    (root / filename).read_bytes()
).hexdigest()
source = {
    "schemaVersion": 1,
    "repertoireVersion": 1,
    "requiredCodepoints": points,
    "legacyOnlyCodepoints": [0x4E09],
    "families": [
        {
            "fontId": "fixture",
            "familyName": "Avandar Fixture",
            "sourceFile": "fixture.ttf",
            "sourceSha256": sha("fixture.ttf"),
            "licenseFile": "OFL.txt",
            "licenseSha256": sha("OFL.txt"),
            "revision": "fixture-v1",
            "sourceUrl": "https://example.invalid/fixture.ttf",
            "licenseUrl": "https://example.invalid/OFL.txt",
            "weights": [400],
            "fixedAxes": {},
            "codepoints": points,
            "excludedCodepoints": [],
        }
    ],
}
(root / "sources.json").write_text(json.dumps(source))
