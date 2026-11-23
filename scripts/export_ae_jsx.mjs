// S40 M260: mô tả layer (scripts/export_ae_map.mjs) → build.jsx cho After Effects (ExtendScript ES3: không let/const, không
// arrow, không JSON, không Array.forEach). Dữ liệu nhúng thẳng dạng literal; mọi ký tự ngoài ASCII thoát \uXXXX để file chỉ
// có ASCII (ExtendScript đọc file theo mã của hệ điều hành). Chạy: AE → File → Scripts → Run Script File… → build.jsx.

// JSON.stringify ra literal hợp lệ ES3; thoát ký tự > 0x7e (gồm U+2028/2029) sang \uXXXX
export const asciiLiteral = v => JSON.stringify(v).replace(/[\u007f-￿]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// phần chạy trong AE (giữ ES3 thuần; test chạy nó trong vm với AE giả)
const RUNTIME = String.raw`
function S(v) { return v; }
function join(a, b) { return a + "/" + b; }
function isKeys(ch) { return ch !== null && typeof ch === "object" && !(ch instanceof Array) && ch.t; }
function setCh(prop, ch, fn) {
  if (ch === undefined || ch === null) return;
  if (isKeys(ch)) {
    var vs = [], i;
    for (i = 0; i < ch.v.length; i++) vs.push(fn ? fn(ch.v[i]) : ch.v[i]);
    prop.setValuesAtTimes(ch.t, vs);
  } else prop.setValue(fn ? fn(ch) : ch);
}
function tr(layer) { return layer.property("ADBE Transform Group"); }
function fxOf(layer) { return layer.property("ADBE Effect Parade"); }
function addFx(layer, L) {
  var list = L.fx || [], i, f, e;
  for (i = 0; i < list.length; i++) {
    f = list[i];
    try {
      if (f.type === "shadow") {
        e = fxOf(layer).addProperty("ADBE Drop Shadow");
        e.property("ADBE Drop Shadow-0001").setValue(f.color);
        e.property("ADBE Drop Shadow-0002").setValue(f.opacity);
        e.property("ADBE Drop Shadow-0003").setValue(f.dir);
        e.property("ADBE Drop Shadow-0004").setValue(f.dist);
        e.property("ADBE Drop Shadow-0005").setValue(f.soft);
      } else if (f.type === "ramp") {
        e = fxOf(layer).addProperty("ADBE Ramp");
        e.property("ADBE Ramp-0001").setValue(f.start);
        e.property("ADBE Ramp-0002").setValue(f.from);
        e.property("ADBE Ramp-0003").setValue(f.end);
        e.property("ADBE Ramp-0004").setValue(f.to);
      } else if (f.type === "wipe") {
        e = fxOf(layer).addProperty("ADBE Linear Wipe");
        e.property("ADBE Linear Wipe-0001").setValue(f.completion);
        e.property("ADBE Linear Wipe-0002").setValue(f.angle);
        e.property("ADBE Linear Wipe-0003").setValue(f.feather);
      }
    } catch (err) { WARN.push(L.name + ": " + f.type + " " + err); }
  }
  // phần lộ ra từ trái (wipe / clip của engine): Linear Wipe hoàn thành = 100 - lộ
  if (L.anim && L.anim.rev !== undefined) {
    try {
      e = fxOf(layer).addProperty("ADBE Linear Wipe");
      e.name = "Reveal";
      e.property("ADBE Linear Wipe-0002").setValue(270);
      setCh(e.property("ADBE Linear Wipe-0001"), L.anim.rev, function (v) { return 100 - v; });
    } catch (err2) { WARN.push(L.name + ": reveal " + err2); }
  }
}
function setTimes(layer, L) {
  if (L.start !== undefined) layer.startTime = L.start;
  if (L.stretch !== undefined && L.stretch !== 100) layer.stretch = L.stretch;
  if (L["in"] !== undefined) layer.inPoint = L["in"];
  if (L.out !== undefined) layer.outPoint = L.out;
}
function setAnim(layer, L, off, scl) {
  var a = L.anim || {}, t = tr(layer);
  setCh(t.property("ADBE Position"), a.p, function (v) { return [v[0] + off[0], v[1] + off[1]]; });
  setCh(t.property("ADBE Scale"), a.s, function (v) { return [v[0] * scl, v[1] * scl]; });
  setCh(t.property("ADBE Rotate Z"), a.r);
  var op = L.opacity === undefined ? 1 : L.opacity;
  setCh(t.property("ADBE Opacity"), a.o, function (v) { return v * op; });
}
function roundRect(w, h, r) {
  var k = 0.5523, x0 = 0, y0 = 0, x1 = w, y1 = h, s = new Shape();
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (!r) { s.vertices = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; s.closed = true; return s; }
  s.vertices = [[x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - r], [x1 - r, y1], [x0 + r, y1], [x0, y1 - r], [x0, y0 + r]];
  var c = r * k;
  s.inTangents = [[-c, 0], [0, 0], [0, -c], [0, 0], [c, 0], [0, 0], [0, c], [0, 0]];
  s.outTangents = [[0, 0], [c, 0], [0, 0], [0, c], [0, 0], [-c, 0], [0, 0], [0, -c]];
  s.closed = true;
  return s;
}
function addMask(layer, m) {
  var mk = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
  mk.property("ADBE Mask Shape").setValue(roundRect(m.w, m.h, m.r));
}
function fitScale(item, fit) {
  if (!fit || !item || !item.width) return 1;
  var sx = fit.box[0] / item.width, sy = fit.box[1] / item.height;
  return fit.mode === "contain" ? Math.min(sx, sy) : Math.max(sx, sy);
}
function addShapeLayer(comp, L) {
  var layer = comp.layers.addShape(), root = layer.property("ADBE Root Vectors Group"), i, j, g, grp, c, p, sh, st, fl, d;
  layer.name = L.name;
  for (i = L.groups.length - 1; i >= 0; i--) {
    g = L.groups[i];
    grp = root.addProperty("ADBE Vector Group");
    c = grp.property("ADBE Vectors Group");
    if (g.prim === "rect") {
      p = c.addProperty("ADBE Vector Shape - Rect");
      p.property("ADBE Vector Rect Size").setValue(g.size);
      p.property("ADBE Vector Rect Position").setValue(g.c);
      p.property("ADBE Vector Rect Roundness").setValue(g.r || 0);
    } else if (g.prim === "ellipse") {
      p = c.addProperty("ADBE Vector Shape - Ellipse");
      p.property("ADBE Vector Ellipse Size").setValue(g.size);
      p.property("ADBE Vector Ellipse Position").setValue(g.c);
    } else {
      for (j = 0; j < g.paths.length; j++) {
        p = c.addProperty("ADBE Vector Shape - Group");
        sh = new Shape();
        sh.vertices = g.paths[j].v; sh.inTangents = g.paths[j].i; sh.outTangents = g.paths[j].o; sh.closed = g.paths[j].closed;
        p.property("ADBE Vector Shape").setValue(sh);
      }
    }
    if (g.stroke) {
      st = c.addProperty("ADBE Vector Graphic - Stroke");
      st.property("ADBE Vector Stroke Color").setValue(g.stroke.c);
      st.property("ADBE Vector Stroke Opacity").setValue(g.stroke.a * 100);
      st.property("ADBE Vector Stroke Width").setValue(g.sw);
      if (g.cap === "round") st.property("ADBE Vector Stroke Line Cap").setValue(2);
      if (g.dash && g.dash.length > 1) {
        try {
          d = st.property("ADBE Vector Stroke Dashes");
          d.addProperty("ADBE Vector Stroke Dash 1").setValue(Math.max(0.1, g.dash[0]));
          d.addProperty("ADBE Vector Stroke Gap 1").setValue(Math.max(0.1, g.dash[1]));
        } catch (e) { WARN.push(L.name + ": dash " + e); }
      }
    }
    if (g.fill) {
      fl = c.addProperty("ADBE Vector Graphic - Fill");
      fl.property("ADBE Vector Fill Color").setValue(g.fill.c);
      fl.property("ADBE Vector Fill Opacity").setValue(g.fill.a * 100);
      if (g.evenodd) fl.property("ADBE Vector Fill Rule").setValue(2);
    }
  }
  tr(layer).property("ADBE Anchor Point").setValue([0, 0]);
  return layer;
}
var JUST = null;
function justOf(j) {
  if (!JUST) JUST = { left: ParagraphJustification.LEFT_JUSTIFY, center: ParagraphJustification.CENTER_JUSTIFY, right: ParagraphJustification.RIGHT_JUSTIFY };
  return JUST[j] || JUST.center;
}
function fontKnown(ps) {
  try { if (app.fonts && app.fonts.getFontsByPostScriptName) { var r = app.fonts.getFontsByPostScriptName(ps); return !!(r && r.length); } } catch (e) {}
  return true;
}
function addTextLayer(comp, L) {
  var txt = L.text.replace(/\n/g, "\r"), layer, bh;
  if (L.box) { bh = L.boxH || Math.max(L.size * 3, L.leading * 6); layer = comp.layers.addBoxText([L.box, bh * 2], txt); }
  else layer = comp.layers.addText(txt);
  layer.name = L.name;
  var tp = layer.property("ADBE Text Properties").property("ADBE Text Document"), td = tp.value;
  try { td.resetCharStyle(); td.resetParagraphStyle(); } catch (e0) {}
  td.text = txt;
  try { td.font = L.font.ps; } catch (e1) {}
  if (!fontKnown(L.font.ps) && !FONTS_MISSING[L.font.ps]) FONTS_MISSING[L.font.ps] = L.font.family;
  td.fontSize = L.size;
  td.applyFill = true; td.fillColor = L.color;
  if (L.stroke) { td.applyStroke = true; td.strokeColor = L.stroke.color; td.strokeWidth = L.stroke.w; td.strokeOverFill = false; } else td.applyStroke = false;
  td.tracking = L.tracking || 0;
  td.justification = justOf(L.just);
  try { td.autoLeading = false; td.leading = L.leading; } catch (e2) {}
  tp.setValue(td);
  // chữ một dòng: anchor ở tâm chữ thật, căn trái / phải dời nửa bề rộng (engine đặt x ở mép, xoay / scale quanh tâm như CSS).
  // chữ trong hộp: anchor ở mép chữ theo căn lề, vị trí dời boxOff (mép hộp) do mô tả tính sẵn
  var rc = layer.sourceRectAtTime(L["in"] || 0, false), ay = rc.top + rc.height / 2, ax = rc.left + rc.width / 2, ox = L.alignOff * rc.width;
  if (L.valign === "top") ay = rc.top; else if (L.valign === "bottom") ay = rc.top + rc.height;
  if (L.box) { ax = L.just === "left" ? rc.left : L.just === "right" ? rc.left + rc.width : ax; ox = L.boxOff || 0; }
  tr(layer).property("ADBE Anchor Point").setValue([ax, ay]);
  var dy = L.valign === "top" ? -L.boxH / 2 : L.valign === "bottom" ? L.boxH / 2 : 0;
  return { layer: layer, off: [ox, L.boxH && L.valign && L.valign !== "middle" ? dy : 0] };
}
function addLayer(comp, L) {
  var layer = null, off = [0, 0], scl = 1, r;
  if (L.type === "text") { r = addTextLayer(comp, L); layer = r.layer; off = r.off; }
  else if (L.type === "shape") layer = addShapeLayer(comp, L);
  else if (L.type === "footage" || L.type === "audio") { layer = comp.layers.add(FT[L.src]); scl = fitScale(FT[L.src], L.fit); }
  else if (L.type === "comp") layer = comp.layers.add(CM[L.comp]);
  else if (L.type === "baked") { if (!BK[L.bake]) { WARN.push(L.name + ": thiếu file baked"); return null; } layer = comp.layers.add(BK[L.bake]); }
  if (!layer) return null;
  layer.name = L.name;
  setTimes(layer, L);
  if (L.type === "audio") {
    var lv = layer.property("ADBE Audio Group").property("ADBE Audio Levels");
    setCh(lv, L.db, function (v) { return [v, v]; });
    if (L.enabled === false) layer.audioEnabled = false;
    return layer;
  }
  if (L.audio) {
    if (L.audio.db === null) layer.audioEnabled = false;
    else if (L.audio.db) setCh(layer.property("ADBE Audio Group").property("ADBE Audio Levels"), L.audio.db, function (v) { return [v, v]; });
  }
  setAnim(layer, L, off, scl);
  if (L.mask) addMask(layer, L.mask);
  addFx(layer, L);
  if (L.caption) layer.comment = "caption";
  return layer;
}
function importFile(path, seq) {
  var f = new File(path);
  if (!f.exists) { WARN.push("thiếu file " + path); return null; }
  var io = new ImportOptions(f);
  if (seq) io.sequence = true;
  var it = app.project.importFile(io);
  it.parentFolder = FOLDER;
  return it;
}
function build() {
  var root = (new File($.fileName)).parent.fsName, i, j, c, f, it;
  if (!app.project) app.newProject();
  FOLDER = app.project.items.addFolder(D.name);
  for (i = 0; i < D.footage.length; i++) {
    f = D.footage[i];
    it = importFile(join(root, f.file), f.sequence);
    if (it && f.kind === "seq" && it.mainSource && it.mainSource.conformFrameRate !== undefined && f.fps) it.mainSource.conformFrameRate = f.fps;
    FT[f.id] = it;
  }
  for (i = 0; i < D.bakes.length; i++) {
    f = D.bakes[i];
    if (!f.file) continue;
    it = importFile(join(root, f.file), f.sequence);
    if (it && f.sequence && it.mainSource) it.mainSource.conformFrameRate = D.fps;
    BK[f.id] = it;
  }
  for (i = 0; i < D.comps.length; i++) {
    c = D.comps[i];
    CM[c.id] = app.project.items.addComp(c.name, Math.max(4, Math.round(c.w)), Math.max(4, Math.round(c.h)), 1, Math.max(1 / D.fps, c.dur), D.fps);
    CM[c.id].parentFolder = FOLDER;
  }
  // pre-comp con trước, comp chính cuối (comp chính là phần tử đầu)
  for (i = D.comps.length - 1; i >= 0; i--) {
    c = D.comps[i];
    for (j = c.layers.length - 1; j >= 0; j--) {
      try { addLayer(CM[c.id], c.layers[j]); } catch (e) { WARN.push(c.layers[j].name + ": " + e); }
    }
    if (c.audio) for (j = 0; j < c.audio.length; j++) {
      try { addLayer(CM[c.id], c.audio[j]); } catch (e3) { WARN.push(c.audio[j].name + ": " + e3); }
    }
  }
  CM[D.comps[0].id].openInViewer();
}
var FT = {}, BK = {}, CM = {}, FOLDER = null, WARN = [], FONTS_MISSING = {};
app.beginUndoGroup("AI Video Studio: " + D.name);
try { build(); } catch (e) { WARN.push("dừng: " + e); }
app.endUndoGroup();
var msg = "AI Video Studio: đã dựng " + D.comps.length + " comp.", fm = [], k;
for (k in FONTS_MISSING) if (FONTS_MISSING.hasOwnProperty(k)) fm.push(FONTS_MISSING[k] + " (" + k + ")");
if (fm.length) msg += "\rThiếu font: " + fm.join(", ");
if (WARN.length) msg += "\rCảnh báo (" + WARN.length + "):\r" + WARN.slice(0, 15).join("\r");
if (!D.quiet) alert(msg);
RESULT = { warn: WARN, fonts: fm };
`;

// mô tả → nội dung build.jsx (chỉ ASCII)
export function buildJsx(desc, o = {}) {
  const data = { name: desc.name || 'Studio', fps: desc.fps, footage: desc.footage, bakes: desc.bakes, comps: desc.comps, quiet: !!o.quiet };
  const body = `// build.jsx - AI Video Studio -> After Effects (${desc.w}x${desc.h} @ ${desc.fps} fps)\n// File > Scripts > Run Script File... chon file nay; assets/ phai nam canh no.\n` +
    `var RESULT = null;\n(function () {\nvar D = ${asciiLiteral(data)};\n${RUNTIME}\n})();\n`;
  return body.replace(/[\u007f-￿]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
