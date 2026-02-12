/* ============================================================
   charts.js  –  Canvas / SVG chart library
   Cardiometabolic Health Platform
   ============================================================ */

// ── Palette ──────────────────────────────────────────────────
const COLORS = {
  blue:        '#5B7CF7',
  green:       '#3EBD8C',
  purple:      '#9B7BF7',
  pink:        '#F27BA5',
  orange:      '#F5A623',
  red:         '#F06060',
  teal:        '#14B8A6',
  pastelBlue:  '#E8EEFF',
  pastelGreen: '#E0F7EE',
  pastelPurple:'#F0EBFF',
  pastelPink:  '#FFEAF2',
  pastelOrange:'#FFF3E0',
  pastelRed:   '#FFECEC',
  text:        '#1A1D2B',
  muted:       '#6E7489',
  border:      '#EAECF4'
};

const FONT = { display: "'Plus Jakarta Sans', sans-serif", body: "'Inter', sans-serif" };

// ── Helpers ──────────────────────────────────────────────────
function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function prepCanvas(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  const dpr = window.devicePixelRatio || 1;
  const rect = el.getBoundingClientRect();
  el.width  = rect.width  * dpr;
  el.height = rect.height * dpr;
  const ctx = el.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, rect.width, rect.height);
  return { ctx, w: rect.width, h: rect.height, el };
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── 1. drawSankey ────────────────────────────────────────────
function drawSankey(canvasId, data) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const pad = { top: 30, bot: 20, left: 20, right: 20 };
  const nodeW = 18, gap = 6, radius = 4;

  function layoutNodes(nodes, x, areaH, topY) {
    const total = nodes.reduce((s, n) => s + n.value, 0);
    let y = topY;
    return nodes.map(n => {
      const nh = Math.max(12, (n.value / total) * areaH);
      const rect = { x, y, w: nodeW, h: nh, color: n.color, label: n.label, value: n.value };
      y += nh + gap;
      return rect;
    });
  }

  const areaH = h - pad.top - pad.bot - (data.left.length - 1) * gap;
  const leftNodes  = layoutNodes(data.left,  pad.left, areaH, pad.top);
  const rightNodes = layoutNodes(data.right, w - pad.right - nodeW, areaH, pad.top);

  // flows
  data.flows.forEach(f => {
    const ln = leftNodes[f.from];
    const rn = rightNodes[f.to];
    if (!ln || !rn) return;
    const lTotal  = data.flows.filter(ff => ff.from === f.from).reduce((s, ff) => s + ff.value, 0);
    const rTotal  = data.flows.filter(ff => ff.to   === f.to).reduce((s, ff) => s + ff.value, 0);
    const lBefore = data.flows.filter(ff => ff.from === f.from).slice(0, data.flows.indexOf(f)).reduce((s, ff) => s + ff.value, 0);
    const rBefore = data.flows.filter(ff => ff.to   === f.to).slice(0, data.flows.indexOf(f)).reduce((s, ff) => s + ff.value, 0);
    const lh = (f.value / lTotal) * ln.h;
    const rh = (f.value / rTotal) * rn.h;
    const ly = ln.y + (lBefore / lTotal) * ln.h;
    const ry = rn.y + (rBefore / rTotal) * rn.h;
    const x0 = ln.x + nodeW, x1 = rn.x;
    const cp = (x1 - x0) * 0.5;

    ctx.beginPath();
    ctx.moveTo(x0, ly);
    ctx.bezierCurveTo(x0 + cp, ly, x1 - cp, ry, x1, ry);
    ctx.lineTo(x1, ry + rh);
    ctx.bezierCurveTo(x1 - cp, ry + rh, x0 + cp, ly + lh, x0, ly + lh);
    ctx.closePath();
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, hexToRgba(ln.color, 0.35));
    grad.addColorStop(1, hexToRgba(rn.color, 0.35));
    ctx.fillStyle = grad;
    ctx.fill();
  });

  // nodes
  [leftNodes, rightNodes].forEach((list, side) => {
    list.forEach(n => {
      roundRect(ctx, n.x, n.y, n.w, n.h, radius);
      ctx.fillStyle = n.color;
      ctx.fill();
      ctx.font = `600 11px ${FONT.body}`;
      ctx.fillStyle = COLORS.text;
      const tx = side === 0 ? n.x + nodeW + 6 : n.x - 6;
      ctx.textAlign = side === 0 ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.label, tx, n.y + n.h / 2);
    });
  });
}

// ── 2. drawSankeyMulti ──────────────────────────────────────
function drawSankeyMulti(canvasId, data, tooltipId) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h, el } = c;
  const tooltip = tooltipId ? document.getElementById(tooltipId) : null;
  const cols = data.columns; // array of 4: each {title, nodes[{label,value,color}]}
  const flows = data.flows;  // [{from:[col,idx], to:[col,idx], value}]
  const pad = { top: 40, bot: 20, side: 30 };
  const nodeW = 22, gap = 8, colCount = cols.length;
  const usableW = w - pad.side * 2;
  const colSpacing = usableW / (colCount - 1);
  const areaH = h - pad.top - pad.bot;

  // layout
  const colLayouts = cols.map((col, ci) => {
    const x = pad.side + ci * colSpacing - nodeW / 2;
    const total = col.nodes.reduce((s, n) => s + n.value, 0);
    let y = pad.top;
    const nodes = col.nodes.map(n => {
      const nh = Math.max(18, (n.value / total) * (areaH - (col.nodes.length - 1) * gap));
      const rect = { x, y, w: nodeW, h: nh, color: n.color, label: n.label, value: n.value, col: ci };
      y += nh + gap;
      return rect;
    });
    return nodes;
  });

  // column titles
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 12px ${FONT.display}`;
  ctx.fillStyle = COLORS.text;
  cols.forEach((col, ci) => {
    ctx.fillText(col.title, pad.side + ci * colSpacing, 8);
  });

  // track flow paths for hit-testing
  const flowPaths = [];

  // draw flows
  flows.forEach(f => {
    const srcNode = colLayouts[f.from[0]][f.from[1]];
    const dstNode = colLayouts[f.to[0]][f.to[1]];
    if (!srcNode || !dstNode) return;
    const srcFlows = flows.filter(ff => ff.from[0] === f.from[0] && ff.from[1] === f.from[1]);
    const dstFlows = flows.filter(ff => ff.to[0] === f.to[0] && ff.to[1] === f.to[1]);
    const srcTotal = srcFlows.reduce((s, ff) => s + ff.value, 0);
    const dstTotal = dstFlows.reduce((s, ff) => s + ff.value, 0);
    const srcBefore = srcFlows.slice(0, srcFlows.indexOf(f)).reduce((s, ff) => s + ff.value, 0);
    const dstBefore = dstFlows.slice(0, dstFlows.indexOf(f)).reduce((s, ff) => s + ff.value, 0);
    const sh = (f.value / srcTotal) * srcNode.h;
    const dh = (f.value / dstTotal) * dstNode.h;
    const sy = srcNode.y + (srcBefore / srcTotal) * srcNode.h;
    const dy = dstNode.y + (dstBefore / dstTotal) * dstNode.h;
    const x0 = srcNode.x + nodeW, x1 = dstNode.x;
    const cp = (x1 - x0) * 0.45;

    ctx.beginPath();
    ctx.moveTo(x0, sy);
    ctx.bezierCurveTo(x0 + cp, sy, x1 - cp, dy, x1, dy);
    ctx.lineTo(x1, dy + dh);
    ctx.bezierCurveTo(x1 - cp, dy + dh, x0 + cp, sy + sh, x0, sy + sh);
    ctx.closePath();
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, hexToRgba(srcNode.color, 0.28));
    grad.addColorStop(1, hexToRgba(dstNode.color, 0.28));
    ctx.fillStyle = grad;
    ctx.fill();
    flowPaths.push({ x0, sy, sh, x1, dy, dh, cp, flow: f, srcNode, dstNode });
  });

  // draw nodes
  colLayouts.forEach((nodes, ci) => {
    nodes.forEach(n => {
      roundRect(ctx, n.x, n.y, n.w, n.h, 4);
      ctx.fillStyle = n.color;
      ctx.fill();
      ctx.font = `600 10px ${FONT.body}`;
      ctx.fillStyle = COLORS.text;
      ctx.textBaseline = 'middle';
      const labelY = n.y + n.h / 2;
      if (n.h < 20) {
        // label outside
        if (ci < colCount - 1) {
          ctx.textAlign = 'left';
          ctx.fillText(n.label, n.x + nodeW + 4, labelY);
        } else {
          ctx.textAlign = 'right';
          ctx.fillText(n.label, n.x - 4, labelY);
        }
      } else {
        if (ci === 0) {
          ctx.textAlign = 'right';
          ctx.fillText(n.label, n.x - 4, labelY);
        } else if (ci === colCount - 1) {
          ctx.textAlign = 'left';
          ctx.fillText(n.label, n.x + nodeW + 4, labelY);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(n.label, n.x + nodeW + 4, labelY);
        }
      }
    });
  });

  // hover interaction
  if (tooltip) {
    el.addEventListener('mousemove', e => {
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let hit = null;
      // check nodes first
      for (const nodes of colLayouts) {
        for (const n of nodes) {
          if (mx >= n.x && mx <= n.x + n.w && my >= n.y && my <= n.y + n.h) {
            hit = { type: 'node', label: n.label, value: n.value, color: n.color };
            break;
          }
        }
        if (hit) break;
      }
      if (!hit) {
        for (const fp of flowPaths) {
          const midX = (fp.x0 + fp.x1) / 2;
          const midY = (fp.sy + fp.sh / 2 + fp.dy + fp.dh / 2) / 2;
          const bandH = Math.max(fp.sh, fp.dh) * 1.2;
          if (mx > fp.x0 && mx < fp.x1 && Math.abs(my - midY) < bandH) {
            hit = { type: 'flow', label: `${fp.srcNode.label} → ${fp.dstNode.label}`, value: fp.flow.value };
            break;
          }
        }
      }
      if (hit) {
        tooltip.style.display = 'block';
        tooltip.style.left = (e.clientX + 12) + 'px';
        tooltip.style.top  = (e.clientY - 10) + 'px';
        tooltip.innerHTML = `<strong>${hit.label}</strong><br>Value: ${hit.value.toLocaleString()}`;
      } else {
        tooltip.style.display = 'none';
      }
    });
    el.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
  }
}

// ── 3. drawRadar ─────────────────────────────────────────────
function drawRadar(canvasId, data) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const labels = data.labels;
  const n = labels.length;
  const cx = w / 2, cy = h / 2 - 18;
  const R = Math.min(cx, cy) - 44;
  const rings = 5;
  const angleStep = (Math.PI * 2) / n;
  const startAngle = -Math.PI / 2;

  function vertexX(i, r) { return cx + Math.cos(startAngle + i * angleStep) * r; }
  function vertexY(i, r) { return cy + Math.sin(startAngle + i * angleStep) * r; }

  // grid rings
  for (let ring = 1; ring <= rings; ring++) {
    const r = (ring / rings) * R;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = vertexX(i, r), y = vertexY(i, r);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // axis lines + labels
  ctx.font = `500 10px ${FONT.body}`;
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(vertexX(i, R), vertexY(i, R));
    ctx.strokeStyle = COLORS.border;
    ctx.stroke();
    const lx = vertexX(i, R + 16), ly = vertexY(i, R + 16);
    ctx.fillText(labels[i], lx, ly);
  }

  // datasets
  data.datasets.forEach(ds => {
    ctx.beginPath();
    ds.values.forEach((v, i) => {
      const r = (v / 100) * R;
      const x = vertexX(i, r), y = vertexY(i, r);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = hexToRgba(ds.color, 0.18);
    ctx.fill();
    ctx.strokeStyle = ds.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    // dots
    ds.values.forEach((v, i) => {
      const r = (v / 100) * R;
      ctx.beginPath();
      ctx.arc(vertexX(i, r), vertexY(i, r), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = ds.color;
      ctx.fill();
    });
  });

  // legend
  const legendY = h - 14;
  let lx = w / 2 - (data.datasets.length * 70) / 2;
  data.datasets.forEach(ds => {
    ctx.fillStyle = ds.color;
    ctx.fillRect(lx, legendY - 4, 10, 10);
    ctx.fillStyle = COLORS.text;
    ctx.font = `500 10px ${FONT.body}`;
    ctx.textAlign = 'left';
    ctx.fillText(ds.label, lx + 14, legendY + 2);
    lx += ctx.measureText(ds.label).width + 28;
  });
}

// ── 4. drawDonut ─────────────────────────────────────────────
function drawDonut(canvasId, data) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const cx = w / 2, cy = h / 2;
  const outerR = Math.min(cx, cy) - 50;
  const innerR = outerR * 0.58;
  const total = data.reduce((s, d) => s + d.value, 0);
  let angle = -Math.PI / 2;

  data.forEach((seg, i) => {
    const sweep = (seg.value / total) * Math.PI * 2;
    // arc
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, angle, angle + sweep);
    ctx.arc(cx, cy, innerR, angle + sweep, angle, true);
    ctx.closePath();
    ctx.fillStyle = seg.color;
    ctx.fill();

    // label line
    const mid = angle + sweep / 2;
    const lx1 = cx + Math.cos(mid) * (outerR + 6);
    const ly1 = cy + Math.sin(mid) * (outerR + 6);
    const lx2 = cx + Math.cos(mid) * (outerR + 26);
    const ly2 = cy + Math.sin(mid) * (outerR + 26);
    const dir = Math.cos(mid) >= 0 ? 1 : -1;
    const lx3 = lx2 + dir * 14;
    ctx.beginPath();
    ctx.moveTo(lx1, ly1);
    ctx.lineTo(lx2, ly2);
    ctx.lineTo(lx3, ly2);
    ctx.strokeStyle = COLORS.muted;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = `600 10px ${FONT.body}`;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = dir === 1 ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${seg.label} ${Math.round(seg.value / total * 100)}%`, lx3 + dir * 4, ly2);

    angle += sweep;
  });

  // center
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 22px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(total.toLocaleString(), cx, cy - 6);
  ctx.font = `500 11px ${FONT.body}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('Total', cx, cy + 14);
}

// ── 5. drawSimDonut ──────────────────────────────────────────
function drawSimDonut(canvasId, segments, centerText) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const cx = w / 2, cy = h / 2;
  const outerR = Math.min(cx, cy) - 10;
  const innerR = outerR * 0.62;
  const total = segments.reduce((s, d) => s + d.value, 0);
  let angle = -Math.PI / 2;

  segments.forEach(seg => {
    const sweep = (seg.value / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, angle, angle + sweep);
    ctx.arc(cx, cy, innerR, angle + sweep, angle, true);
    ctx.closePath();
    ctx.fillStyle = seg.color;
    ctx.fill();
    angle += sweep;
  });

  if (centerText) {
    ctx.fillStyle = COLORS.text;
    ctx.font = `700 20px ${FONT.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centerText.value, cx, cy - 6);
    ctx.font = `500 10px ${FONT.body}`;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(centerText.label, cx, cy + 12);
  }
}

// ── 6. drawArea ──────────────────────────────────────────────
function drawArea(canvasId, data) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const pad = { top: 24, right: 20, bot: 50, left: 46 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bot;

  const allVals = data.series.flatMap(s => s.values);
  const maxVal = Math.ceil(Math.max(...allVals) / 10) * 10 || 100;
  const steps = 5;

  // grid + y labels
  ctx.font = `400 10px ${FONT.body}`;
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= steps; i++) {
    const y = pad.top + plotH - (i / steps) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillText(Math.round((i / steps) * maxVal), pad.left - 8, y);
  }

  // x labels
  const n = data.labels.length;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  data.labels.forEach((lb, i) => {
    const x = pad.left + (i / (n - 1)) * plotW;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(lb, x, pad.top + plotH + 8);
  });

  // series
  data.series.forEach(s => {
    const pts = s.values.map((v, i) => ({
      x: pad.left + (i / (n - 1)) * plotW,
      y: pad.top + plotH - (v / maxVal) * plotH
    }));
    // fill
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pad.top + plotH);
    pts.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(s.color, 0.13);
    ctx.fill();
    // line
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    // dots
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  });

  // legend
  let lx = pad.left;
  const ly = h - 10;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  data.series.forEach(s => {
    ctx.fillStyle = s.color;
    ctx.fillRect(lx, ly - 4, 10, 10);
    ctx.fillStyle = COLORS.text;
    ctx.font = `500 10px ${FONT.body}`;
    ctx.fillText(s.label, lx + 14, ly + 2);
    lx += ctx.measureText(s.label).width + 30;
  });
}

// ── 7. drawGauge ─────────────────────────────────────────────
function drawGauge(canvasId, value, max, label, color) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const cx = w / 2, cy = h * 0.62;
  const R = Math.min(cx, cy) - 16;
  const lineW = 14;
  const startA = 0.8 * Math.PI;
  const endA   = 2.2 * Math.PI;
  const sweep  = endA - startA;
  const pct    = Math.min(value / max, 1);

  // background arc
  ctx.beginPath();
  ctx.arc(cx, cy, R, startA, endA);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.stroke();

  // value arc
  ctx.beginPath();
  ctx.arc(cx, cy, R, startA, startA + sweep * pct);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.stroke();

  // center text
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 24px ${FONT.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(Math.round(pct * 100) + '%', cx, cy - 4);
  ctx.font = `500 11px ${FONT.body}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(label, cx, cy + 18);
}

// ── 8. drawHBar ──────────────────────────────────────────────
function drawHBar(canvasId, data) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const labelPad = 180;
  const pad = { top: 10, bot: 10, right: 16 };
  const barH = 28, gap = 10;
  const barArea = w - labelPad - pad.right;

  data.forEach((row, ri) => {
    const y = pad.top + ri * (barH + gap);

    // label
    ctx.font = `600 12px ${FONT.body}`;
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.label, labelPad - 12, y + barH / 2);

    // stacked segments
    const total = row.segments.reduce((s, v) => s + v, 0);
    let x = labelPad;
    row.segments.forEach((seg, si) => {
      const sw = (seg / total) * barArea;
      roundRect(ctx, x, y, sw, barH, si === 0 && si === row.segments.length - 1 ? 4 : si === 0 ? 4 : si === row.segments.length - 1 ? 4 : 0);
      ctx.fillStyle = row.colors[si] || COLORS.blue;
      ctx.fill();
      // label inside if wide enough
      if (sw > 36) {
        ctx.font = `600 10px ${FONT.body}`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(Math.round(seg / total * 100) + '%', x + sw / 2, y + barH / 2);
      }
      x += sw;
    });
  });
}

// ── 9. drawSparkline ─────────────────────────────────────────
function drawSparkline(canvasId, values, color) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h } = c;
  const pad = 4;
  const mn = Math.min(...values), mx = Math.max(...values);
  const range = mx - mn || 1;
  const n = values.length;

  const pts = values.map((v, i) => ({
    x: pad + (i / (n - 1)) * (w - pad * 2),
    y: pad + (1 - (v - mn) / range) * (h - pad * 2)
  }));

  // filled area
  ctx.beginPath();
  ctx.moveTo(pts[0].x, h - pad);
  pts.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(pts[pts.length - 1].x, h - pad);
  ctx.closePath();
  ctx.fillStyle = hexToRgba(color, 0.15);
  ctx.fill();

  // line
  ctx.beginPath();
  pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ── 10. drawInteractiveCohort ────────────────────────────────
function drawInteractiveCohort(canvasId, data, detailCallback) {
  const c = prepCanvas(canvasId);
  if (!c) return;
  const { ctx, w, h, el } = c;
  const labelPad = 180;
  const pad = { top: 10, bot: 10, right: 16 };
  const barH = 32, gap = 10;
  const barArea = w - labelPad - pad.right;
  let selectedRow = -1;

  function draw(hoverRow, hoverX, hoverY) {
    ctx.clearRect(0, 0, w, h);
    data.forEach((row, ri) => {
      const y = pad.top + ri * (barH + gap);
      const isSelected = ri === selectedRow;
      const isHover = ri === hoverRow;

      // highlight background
      if (isSelected || isHover) {
        ctx.fillStyle = hexToRgba(COLORS.blue, isSelected ? 0.08 : 0.04);
        ctx.fillRect(0, y - 2, w, barH + 4);
      }

      // label
      ctx.font = isSelected ? `700 12px ${FONT.body}` : `600 12px ${FONT.body}`;
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.label, labelPad - 12, y + barH / 2);

      // stacked bars
      const total = row.segments.reduce((s, v) => s + v, 0);
      let x = labelPad;
      row.segments.forEach((seg, si) => {
        const sw = (seg / total) * barArea;
        roundRect(ctx, x, y, Math.max(sw, 1), barH, 3);
        ctx.fillStyle = row.colors[si] || COLORS.blue;
        ctx.fill();
        if (sw > 36) {
          ctx.font = `600 10px ${FONT.body}`;
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          ctx.fillText(Math.round(seg / total * 100) + '%', x + sw / 2, y + barH / 2);
        }
        x += sw;
      });
    });

    // tooltip on hover
    if (hoverRow >= 0 && hoverX !== undefined) {
      const row = data[hoverRow];
      const total = row.segments.reduce((s, v) => s + v, 0);
      const lines = row.segments.map((seg, si) => `${Math.round(seg / total * 100)}%`).join(' | ');
      const txt = `${row.label}: ${lines}`;
      ctx.font = `500 11px ${FONT.body}`;
      const tw = ctx.measureText(txt).width + 16;
      const tx = Math.min(hoverX + 10, w - tw - 4);
      const ty = Math.max(hoverY - 30, 4);
      roundRect(ctx, tx, ty, tw, 24, 4);
      ctx.fillStyle = 'rgba(26,29,43,0.9)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, tx + 8, ty + 12);
    }
  }

  draw(-1);

  function getRow(my) {
    for (let ri = 0; ri < data.length; ri++) {
      const y = pad.top + ri * (barH + gap);
      if (my >= y && my <= y + barH) return ri;
    }
    return -1;
  }

  el.addEventListener('mousemove', e => {
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const row = getRow(my);
    el.style.cursor = row >= 0 ? 'pointer' : 'default';
    draw(row, mx, my);
  });

  el.addEventListener('mouseleave', () => { draw(-1); });

  el.addEventListener('click', e => {
    const rect = el.getBoundingClientRect();
    const my = e.clientY - rect.top;
    const row = getRow(my);
    if (row >= 0) {
      selectedRow = row;
      draw(row);
      if (detailCallback) detailCallback(row);
    }
  });
}

// ── 11. drawArkansasMap ──────────────────────────────────────
function drawArkansasMap(containerId, countyData, onClickCallback) {
  const container = document.getElementById(containerId);
  if (!container) return;

  // Arkansas-shaped grid mask (12 cols x 10 rows)
  // 1 = valid county cell, 0 = empty. Wider south/east, narrower northwest.
  const mask = [
    //0 1 2 3 4 5 6 7 8 9 10 11
    [0,0,0,1,1,1,1,1,1,1, 0, 0], // row 0 (north)
    [0,0,1,1,1,1,1,1,1,1, 1, 0], // row 1
    [0,1,1,1,1,1,1,1,1,1, 1, 0], // row 2
    [0,1,1,1,1,1,1,1,1,1, 1, 1], // row 3
    [1,1,1,1,1,1,1,1,1,1, 1, 1], // row 4
    [1,1,1,1,1,1,1,1,1,1, 1, 1], // row 5
    [1,1,1,1,1,1,1,1,1,1, 1, 0], // row 6
    [0,1,1,1,1,1,1,1,1,1, 0, 0], // row 7
    [0,0,1,1,1,1,1,1,1,0, 0, 0], // row 8
    [0,0,0,1,1,1,1,1,0,0, 0, 0], // row 9 (south)
  ];

  // collect valid positions
  const positions = [];
  for (let r = 0; r < mask.length; r++) {
    for (let c = 0; c < mask[r].length; c++) {
      if (mask[r][c]) positions.push({ r, c });
    }
  }

  // map counties to positions (fill available slots)
  const usedCounties = countyData.slice(0, positions.length);
  while (usedCounties.length < positions.length) {
    usedCounties.push({ name: '', fips: '', risk: 0, population: 0, pmpm: 0, conditions: [] });
  }

  const cellW = 44, cellH = 34, gapX = 3, gapY = 3;
  const svgW = 12 * (cellW + gapX) + 20;
  const svgH = 10 * (cellH + gapY) + 20;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.style.maxWidth = svgW + 'px';

  // tooltip div
  let tooltip = container.querySelector('.map-tooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.className = 'map-tooltip';
    tooltip.style.cssText = 'display:none;position:absolute;background:rgba(26,29,43,.92);color:#fff;padding:8px 12px;border-radius:6px;font:500 12px Inter,sans-serif;pointer-events:none;z-index:10;white-space:nowrap;';
    container.style.position = 'relative';
    container.appendChild(tooltip);
  }

  function riskColor(risk) {
    if (risk < 0.25) return COLORS.green;
    if (risk < 0.50) return COLORS.orange;
    if (risk < 0.75) return '#E8913A';
    return COLORS.red;
  }

  let selectedEl = null;

  positions.forEach((pos, i) => {
    const county = usedCounties[i];
    const x = 10 + pos.c * (cellW + gapX);
    const y = 10 + pos.r * (cellH + gapY);

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', cellW);
    rect.setAttribute('height', cellH);
    rect.setAttribute('rx', 4);
    rect.setAttribute('ry', 4);
    rect.setAttribute('fill', county.name ? riskColor(county.risk) : '#f5f5f5');
    rect.setAttribute('stroke', '#fff');
    rect.setAttribute('stroke-width', 1.5);
    rect.setAttribute('class', 'county-path');
    rect.style.cursor = county.name ? 'pointer' : 'default';
    rect.style.transition = 'opacity 0.15s';

    if (county.name) {
      // abbreviation inside cell
      const abbr = document.createElementNS(ns, 'text');
      abbr.setAttribute('x', x + cellW / 2);
      abbr.setAttribute('y', y + cellH / 2 + 1);
      abbr.setAttribute('text-anchor', 'middle');
      abbr.setAttribute('dominant-baseline', 'middle');
      abbr.setAttribute('font-size', '8');
      abbr.setAttribute('font-family', 'Inter, sans-serif');
      abbr.setAttribute('font-weight', '600');
      abbr.setAttribute('fill', '#fff');
      abbr.setAttribute('pointer-events', 'none');
      abbr.textContent = county.name.length > 6 ? county.name.slice(0, 5) + '.' : county.name;
      svg.appendChild(abbr);

      rect.addEventListener('mouseenter', e => {
        rect.setAttribute('opacity', '0.8');
        tooltip.style.display = 'block';
        tooltip.innerHTML = `<strong>${county.name}</strong><br>Risk: ${Math.round(county.risk * 100)}%<br>Pop: ${county.population.toLocaleString()}<br>PMPM: $${county.pmpm}`;
      });
      rect.addEventListener('mousemove', e => {
        const cr = container.getBoundingClientRect();
        tooltip.style.left = (e.clientX - cr.left + 14) + 'px';
        tooltip.style.top  = (e.clientY - cr.top - 10) + 'px';
      });
      rect.addEventListener('mouseleave', () => {
        rect.setAttribute('opacity', '1');
        tooltip.style.display = 'none';
      });
      rect.addEventListener('click', () => {
        if (selectedEl) selectedEl.classList.remove('selected');
        rect.classList.add('selected');
        rect.setAttribute('stroke', COLORS.blue);
        rect.setAttribute('stroke-width', 3);
        if (selectedEl && selectedEl !== rect) {
          selectedEl.setAttribute('stroke', '#fff');
          selectedEl.setAttribute('stroke-width', 1.5);
        }
        selectedEl = rect;
        if (onClickCallback) onClickCallback(county);
      });
    }

    svg.appendChild(rect);
  });

  container.appendChild(svg);
}

// ── 12. Auto-init with sample data ──────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Sankey sample
  if (document.getElementById('sankeyChart')) {
    drawSankey('sankeyChart', {
      left: [
        { label: 'High Risk',   value: 340, color: COLORS.red },
        { label: 'Medium Risk', value: 520, color: COLORS.orange },
        { label: 'Low Risk',    value: 280, color: COLORS.green }
      ],
      right: [
        { label: 'Improved',  value: 390, color: COLORS.green },
        { label: 'Stable',    value: 480, color: COLORS.blue },
        { label: 'Declined',  value: 270, color: COLORS.red }
      ],
      flows: [
        { from: 0, to: 0, value: 80 },
        { from: 0, to: 1, value: 160 },
        { from: 0, to: 2, value: 100 },
        { from: 1, to: 0, value: 200 },
        { from: 1, to: 1, value: 250 },
        { from: 1, to: 2, value: 70 },
        { from: 2, to: 0, value: 110 },
        { from: 2, to: 1, value: 70 },
        { from: 2, to: 2, value: 100 }
      ]
    });
  }

  // Radar sample
  if (document.getElementById('radarChart')) {
    drawRadar('radarChart', {
      labels: ['BMI', 'A1C', 'BP', 'Cholesterol', 'Activity', 'Diet'],
      datasets: [
        { label: 'Current', values: [72, 65, 58, 80, 45, 60], color: COLORS.blue },
        { label: 'Target',  values: [50, 50, 50, 50, 70, 70], color: COLORS.green }
      ]
    });
  }

  // Donut sample
  if (document.getElementById('donutChart')) {
    drawDonut('donutChart', [
      { label: 'Diabetes',     value: 3200, color: COLORS.blue },
      { label: 'Hypertension', value: 4100, color: COLORS.purple },
      { label: 'Obesity',      value: 2800, color: COLORS.pink },
      { label: 'Heart Disease', value: 1900, color: COLORS.red },
      { label: 'Other',        value: 1200, color: COLORS.teal }
    ]);
  }

  // Heatmap grid (draw colored cells in a table-like canvas)
  if (document.getElementById('heatmapGrid')) {
    const c = prepCanvas('heatmapGrid');
    if (c) {
      const { ctx, w, h } = c;
      const rows = 6, cols = 8, pad = 4;
      const cellW = (w - pad * 2) / cols;
      const cellH = (h - pad * 2) / rows;
      const palette = [COLORS.pastelGreen, COLORS.pastelBlue, COLORS.pastelOrange, COLORS.pastelPink, COLORS.pastelRed];
      for (let r = 0; r < rows; r++) {
        for (let cl = 0; cl < cols; cl++) {
          const ci = Math.floor(Math.random() * palette.length);
          roundRect(ctx, pad + cl * cellW + 1, pad + r * cellH + 1, cellW - 2, cellH - 2, 3);
          ctx.fillStyle = palette[ci];
          ctx.fill();
        }
      }
    }
  }
});

// ── Export ────────────────────────────────────────────────────
window.HCharts = {
  drawSankey,
  drawRadar,
  drawDonut,
  drawArea,
  drawGauge,
  drawHBar,
  drawSparkline,
  drawSankeyMulti,
  drawSimDonut,
  drawInteractiveCohort,
  drawArkansasMap,
  COLORS,
  hexToRgba
};
