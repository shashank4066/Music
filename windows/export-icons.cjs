// Convert the web app's lucide icon set (docs/icons.js) into WPF path geometry data so the
// native Windows app uses the same icon family. Every element is flattened into one path string.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'docs', 'icons.js'), 'utf8');
const ctx = {};
vm.runInNewContext(src + ';this.__icons=icons', ctx);
const num = v => { const n = Number(v); return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : '0'; };
const attr = (attrs, name) => { const m = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(attrs); return m ? m[1] : null; };
const pairs = points => {
  const nums = String(points || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
  const out = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  return out;
};
function convert(markup) {
  const out = [];
  const re = /<(path|circle|ellipse|line|rect|polyline|polygon)\b([^>]*?)\/?>/g;
  let m;
  while ((m = re.exec(String(markup || '')))) {
    const tag = m[1], a = m[2];
    if (tag === 'path') {
      const d = attr(a, 'd');
      if (d) out.push(d.trim());
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = Number(attr(a, 'cx') || 0), cy = Number(attr(a, 'cy') || 0);
      const rx = Number(attr(a, tag === 'circle' ? 'r' : 'rx') || 0), ry = Number(attr(a, tag === 'circle' ? 'r' : 'ry') || 0);
      if (rx > 0 && ry > 0) out.push(`M ${num(cx - rx)} ${num(cy)} A ${num(rx)} ${num(ry)} 0 1 0 ${num(cx + rx)} ${num(cy)} A ${num(rx)} ${num(ry)} 0 1 0 ${num(cx - rx)} ${num(cy)} Z`);
    } else if (tag === 'line') {
      out.push(`M ${num(attr(a, 'x1'))} ${num(attr(a, 'y1'))} L ${num(attr(a, 'x2'))} ${num(attr(a, 'y2'))}`);
    } else if (tag === 'rect') {
      const x = Number(attr(a, 'x') || 0), y = Number(attr(a, 'y') || 0), w = Number(attr(a, 'width') || 0), h = Number(attr(a, 'height') || 0);
      const rx = Math.min(Number(attr(a, 'rx') || 0), w / 2), ry = Math.min(Number(attr(a, 'ry') || attr(a, 'rx') || 0), h / 2);
      if (w <= 0 || h <= 0) continue;
      if (rx > 0 || ry > 0) {
        out.push(`M ${num(x + rx)} ${num(y)} H ${num(x + w - rx)} A ${num(rx)} ${num(ry)} 0 0 1 ${num(x + w)} ${num(y + ry)} V ${num(y + h - ry)} A ${num(rx)} ${num(ry)} 0 0 1 ${num(x + w - rx)} ${num(y + h)} H ${num(x + rx)} A ${num(rx)} ${num(ry)} 0 0 1 ${num(x)} ${num(y + h - ry)} V ${num(y + ry)} A ${num(rx)} ${num(ry)} 0 0 1 ${num(x + rx)} ${num(y)} Z`);
      } else {
        out.push(`M ${num(x)} ${num(y)} H ${num(x + w)} V ${num(y + h)} H ${num(x)} Z`);
      }
    } else if (tag === 'polyline' || tag === 'polygon') {
      const p = pairs(attr(a, 'points'));
      if (p.length) out.push('M ' + p.map(q => num(q[0]) + ' ' + num(q[1])).join(' L ') + (tag === 'polygon' ? ' Z' : ''));
    }
  }
  return out.join(' ');
}
const result = {};
for (const name of Object.keys(ctx.__icons)) result[name] = convert(ctx.__icons[name]);
fs.writeFileSync(path.join(__dirname, 'icons.json'), JSON.stringify(result));
console.log('icons.json: ' + Object.keys(result).length + ' icons');
