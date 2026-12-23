import io, json, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import uharfbuzz as hb
src, weight, out = sys.argv[1], sys.argv[2], sys.argv[3]
f = TTFont(src); f.flavor = None
buf = io.BytesIO(); f.save(buf); data = buf.getvalue()
face = hb.Face(data); font = hb.Font(face)
upem = face.upem
text = "moveocompare"
b = hb.Buffer(); b.add_str(text); b.guess_segment_properties()
hb.shape(font, b, {"kern": True, "liga": False})
gs = f.getGlyphSet(); order = f.getGlyphOrder()
track = -0.035 * upem  # interlettrage du site (-.035em)
x = 0; parts = {"moveo": "", "compare": ""}
for i, (info, pos) in enumerate(zip(b.glyph_infos, b.glyph_positions)):
    name = order[info.codepoint]
    pen = SVGPathPen(gs)
    tp = TransformPen(pen, (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset))
    gs[name].draw(tp)
    parts["moveo" if info.cluster < 5 else "compare"] += pen.getCommands()
    x += pos.x_advance + (track if i < len(text) - 1 else 0)
os2 = f["OS/2"]
json.dump({"weight": int(weight), "upem": upem, "advance": round(x, 1), "xHeight": os2.sxHeight, "capHeight": os2.sCapHeight,
           "descender": f["hhea"].descent, "moveo": parts["moveo"], "compare": parts["compare"]}, open(out, "w"))
print(weight, upem, round(x), os2.sxHeight, os2.sCapHeight, f["hhea"].descent)
