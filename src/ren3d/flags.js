// Label flags for ren-3d figures: small paper flags in a row above and a row
// below the object (or a column beside it for labels asked on a side), each
// joined to its part by a straight leader ending in a ringed dot.
//
// Layout is a 1D problem per row: every flag wishes to sit centred over its
// anchor; flags that would overlap merge into clusters centred on the mean
// of their wishes, clusters are kept inside the frame and merged again until
// none overlap (spread). Rows are chosen by where the anchor is (above or
// below the middle of the object) with a little hysteresis so flags do not
// jump rows while the figure turns, and a crowded row hands its farthest
// flags to the other row or a second line.
(function attachFlags(global) {
  "use strict";

  // starts[i] for items of width lengths[i] wishing to be centred at wishes[i]
  // (left to right in the order of keys, the wishes by default).
  function spread(wishes, lengths, gap = 8, low = 0, high = Infinity, keys = wishes) {
    const n = wishes.length;
    const order = wishes.map((wish, i) => i).sort((a, b) => keys[a] - keys[b] || a - b);
    const clusters = [];
    const total = (items) => items.reduce((sum, i) => sum + lengths[i], 0) + gap * Math.max(0, items.length - 1);
    const place = (cluster) => {
      // Least squares: the start that puts each item nearest its wish.
      let offset = 0;
      let sum = 0;
      for (const i of cluster.items) { sum += wishes[i] - (offset + lengths[i] / 2); offset += lengths[i] + gap; }
      cluster.len = total(cluster.items);
      cluster.start = sum / cluster.items.length;
      const max = high - cluster.len;
      cluster.start = max < low ? low + (max - low) / 2 : Math.min(Math.max(cluster.start, low), max);
    };
    for (const i of order) {
      const cluster = { items: [i], start: 0, len: 0 };
      place(cluster);
      clusters.push(cluster);
      while (clusters.length > 1) {
        const b = clusters[clusters.length - 1];
        const a = clusters[clusters.length - 2];
        if (a.start + a.len + gap <= b.start + 1e-6) break;
        clusters.splice(clusters.length - 2, 2, { items: [...a.items, ...b.items], start: 0, len: 0 });
        place(clusters[clusters.length - 1]);
      }
    }
    const starts = new Array(n);
    for (const cluster of clusters) {
      let at = cluster.start;
      for (const i of cluster.items) { starts[i] = at; at += lengths[i] + gap; }
    }
    return starts;
  }

  // Order along a row: the order the flags had last time (rank), new flags
  // put in by anchor, then only pairs whose anchors are clearly the other
  // way round (more than STICK px) trade places. Flags so keep their places
  // while the figure turns, and the layout has no frame-to-frame flicker.
  const STICK = 14;
  function stickyOrder(list) {
    const out = list.filter((entry) => Number.isFinite(entry.rank)).sort((a, b) => a.rank - b.rank);
    for (const entry of list.filter((item) => !Number.isFinite(item.rank)).sort((a, b) => a.sx - b.sx)) {
      const at = out.findIndex((other) => other.sx > entry.sx);
      out.splice(at < 0 ? out.length : at, 0, entry);
    }
    for (let pass = 0, swapped = true; swapped && pass <= out.length; pass += 1) {
      swapped = false;
      for (let i = 0; i + 1 < out.length; i += 1) {
        if (out[i].sx - out[i + 1].sx > STICK) { [out[i], out[i + 1]] = [out[i + 1], out[i]]; swapped = true; }
      }
    }
    return out;
  }

  // entries: [{ id, sx, sy, w, h, side?, row? (the row it wanted last time), rank? (its place in that row last time),
  //   last? (the row it was drawn in last time), keep? (a row to stay in while a change settles) }]
  // The result's want and rank are what to pass back as row and rank next time.
  // object: { x0, y0, x1, y1 } screen box of the object; frame: { w, h, pad }.
  // Returns Map id → { row, x, y, line: [x1, y1, x2, y2] }.
  function layout(entries, object, frame, options = {}) {
    const pad = frame.pad ?? 8;
    const gap = options.gap ?? 8;
    const rowGap = options.rowGap ?? 6;
    const lift = options.lift ?? 22;
    const cy = (object.y0 + object.y1) / 2;
    const hy = Math.max(1, (object.y1 - object.y0) / 2);
    const out = new Map();
    const wants = new Map();
    const rows = { top: [], bottom: [], left: [], right: [] };
    for (const entry of entries) {
      if (entry.side === "left" || entry.side === "right") { rows[entry.side].push(entry); continue; }
      let row = entry.sy < cy ? "top" : "bottom";
      // Hysteresis: stay in the last row unless the anchor is clearly past
      // the middle (a part that moves, a piston, must cross far further).
      if ((entry.row === "top" || entry.row === "bottom") && entry.row !== row && Math.abs(entry.sy - cy) < hy * (entry.moving ? 0.75 : 0.22)) row = entry.row;
      wants.set(entry.id, row);
      rows[row].push(entry);
    }
    const width = frame.w - pad * 2;
    const rowWidth = (list) => list.reduce((sum, entry) => sum + entry.w, 0) + gap * Math.max(0, list.length - 1);
    // Two anchors almost above one another in one row would have leaders
    // running into each other: the one farther from the row goes to the
    // other row (when it fits there and has no near neighbour of its own).
    const near = options.near ?? 34;
    for (const [name, other] of [["bottom", "top"], ["top", "bottom"]]) {
      const list = rows[name].slice().sort((a, b) => a.sx - b.sx);
      for (let i = 1; i < list.length; i += 1) {
        const a = list[i - 1]; const b = list[i];
        if (!rows[name].includes(a) || !rows[name].includes(b)) continue;
        const far = name === "bottom" ? (a.sy < b.sy ? a : b) : (a.sy > b.sy ? a : b);
        // Hysteresis: a flag moved over last time (entry.last, the row it
        // was drawn in) stays over until its anchor is clearly clear of the
        // other's, or it flips row and back as the figure turns.
        if (Math.abs(a.sx - b.sx) >= (far.last === other ? near * 1.6 : near)) continue;
        // Only an anchor already on the other half of the object moves over.
        if (name === "bottom" ? far.sy >= cy : far.sy <= cy) continue;
        if (rows[other].some((entry) => Math.abs(entry.sx - far.sx) < near) || rowWidth([...rows[other], far]) > width) continue;
        rows[name].splice(rows[name].indexOf(far), 1);
        rows[other].push(far);
      }
    }
    // A lopsided pair of rows (four or more flags over the object, one or
    // none under it) fans its leaders across the body: the flags whose
    // anchors sit nearest the middle (in its middle half) go to the other
    // row until the rows differ by two at most (when they fit there).
    for (const [from, to] of [["top", "bottom"], ["bottom", "top"]]) {
      while (rows[from].length >= 4 && rows[from].length - rows[to].length > 2) {
        const pick = rows[from].slice().sort((a, b) => (from === "top" ? b.sy - a.sy : a.sy - b.sy))[0];
        if (Math.abs(pick.sy - cy) > hy * 0.5 || rowWidth([...rows[to], pick]) > width) break;
        rows[from].splice(rows[from].indexOf(pick), 1);
        rows[to].push(pick);
        wants.set(pick.id, to);
      }
    }
    // A crowded row gives its flags farthest from it to the other row.
    for (const [from, to] of [["top", "bottom"], ["bottom", "top"]]) {
      while (rowWidth(rows[from]) > width && rows[from].length > 1 && rowWidth(rows[to]) + (rows[from][0]?.w || 0) < width) {
        rows[from].sort((a, b) => (from === "top" ? b.sy - a.sy : a.sy - b.sy));
        rows[to].push(rows[from].shift());
      }
    }
    // A flag whose row change is not settled yet (entry.keep, from the
    // caller: the new row has not been wanted for long) stays in its row
    // when that row has room for it.
    for (const entry of entries) {
      const keep = entry.keep;
      if (keep !== "top" && keep !== "bottom" || rows[keep].includes(entry)) continue;
      const from = rows.top.includes(entry) ? "top" : rows.bottom.includes(entry) ? "bottom" : null;
      if (!from || rowWidth([...rows[keep], entry]) > width) continue;
      rows[from].splice(rows[from].indexOf(entry), 1);
      rows[keep].push(entry);
    }
    const placeRow = (list, name) => {
      if (!list.length) return;
      // Lines: a row too wide for the frame wraps onto more lines, its flags
      // dealt to them in turn (1st, 2nd, 1st, …) so every line keeps the
      // anchors' left-to-right order and an outer line's leaders pass
      // between the inner line's instead of across them.
      const sorted = stickyOrder(list);
      const rankOf = new Map(sorted.map((entry, i) => [entry.id, i]));
      const deal = (n) => Array.from({ length: n }, (_, k) => sorted.filter((_, i) => i % n === k));
      let lines = [sorted];
      for (let n = 2; n <= 4 && lines.some((line) => rowWidth(line) > width); n += 1) lines = deal(n);
      const h = Math.max(...list.map((entry) => entry.h));
      // The rows of a crowded side stack as one block that hugs the object
      // and never overlaps itself (it may overlap the object when the frame
      // has no room left).
      const top = frame.top ?? pad;
      const bottom = frame.h - (frame.bottom ?? pad);
      const blockH = lines.length * h + (lines.length - 1) * rowGap;
      const blockTop = name === "top"
        ? Math.max(top, Math.min(object.y0 - lift, bottom) - blockH)
        : Math.max(top, Math.min(Math.max(object.y1 + lift, top), bottom - blockH));
      const rowPlaced = [];
      lines.forEach((line, k) => {
        const starts = spread(line.map((entry) => entry.sx), line.map((entry) => entry.w), gap, pad, frame.w - pad, line.map((entry) => rankOf.get(entry.id)));
        // Line 0 is the one nearest the object.
        const y = name === "top" ? blockTop + (lines.length - 1 - k) * (h + rowGap) : blockTop + k * (h + rowGap);
        const placed = line.map((entry, i) => {
          const x = starts[i];
          const flagY = y + (h - entry.h) / 2;
          const edgeY = name === "top" ? flagY + entry.h : flagY;
          const inset = Math.min(12, entry.w / 2);
          return { entry, x, y: flagY, edgeY, ex: Math.min(Math.max(entry.sx, x + inset), x + entry.w - inset) };
        });
        // Leaders that still cross: the two flags trade places.
        for (let pass = 0; pass < 2; pass += 1) {
          for (let i = 0; i + 1 < placed.length; i += 1) {
            const a = placed[i]; const b = placed[i + 1];
            if (!crosses([a.ex, a.edgeY, a.entry.sx, a.entry.sy], [b.ex, b.edgeY, b.entry.sx, b.entry.sy])) continue;
            const ax = a.x; const bx = b.x;
            a.x = bx + b.entry.w - a.entry.w; b.x = ax;
            [placed[i], placed[i + 1]] = [b, a];
            for (const item of [a, b]) { const inset = Math.min(12, item.entry.w / 2); item.ex = Math.min(Math.max(item.entry.sx, item.x + inset), item.x + item.entry.w - inset); }
          }
        }
        rowPlaced.push(...placed);
      });
      // A leader still crossing another gets one elbow: straight down (or
      // up) from its flag, then across to its anchor, where that removes
      // crossings.
      for (const item of rowPlaced) item.points = [[item.ex, item.edgeY], [item.entry.sx, item.entry.sy]];
      const crossCount = (item, points = item.points) => rowPlaced.reduce((count, other) => count + (other !== item && polylinesCross(points, other.points) ? 1 : 0), 0);
      for (let pass = 0; pass < 2; pass += 1) {
        for (const item of rowPlaced) {
          let best = crossCount(item);
          if (!best) continue;
          const [ex, ey] = item.points[0];
          const { sx, sy } = item.entry;
          for (const f of [0.35, 0.6, 0.85]) {
            const ky = ey + (sy - ey) * f;
            const candidate = [[ex, ey], [ex, ky], [sx, sy]];
            const count = crossCount(item, candidate);
            if (count < best) { best = count; item.points = candidate; }
          }
        }
      }
      for (const item of rowPlaced) out.set(item.entry.id, { row: name, want: wants.get(item.entry.id) || name, rank: rankOf.get(item.entry.id), x: item.x, y: item.y, line: [item.ex, item.edgeY, item.entry.sx, item.entry.sy], points: item.points });
    };
    const placeColumn = (list, name) => {
      if (!list.length) return;
      const ys = spread(list.map((entry) => entry.sy), list.map((entry) => entry.h), 6, pad, frame.h - pad);
      list.forEach((entry, i) => {
        const x = name === "left" ? Math.max(pad, object.x0 - lift - entry.w) : Math.min(frame.w - pad - entry.w, object.x1 + lift);
        const edgeX = name === "left" ? x + entry.w : x;
        const ey = Math.min(Math.max(entry.sy, ys[i] + 6), ys[i] + entry.h - 6);
        out.set(entry.id, { row: name, x, y: ys[i], line: [edgeX, ey, entry.sx, entry.sy] });
      });
    };
    placeRow(rows.top, "top");
    placeRow(rows.bottom, "bottom");
    placeColumn(rows.left, "left");
    placeColumn(rows.right, "right");
    return out;
  }

  // Do two polylines [[x,y],…] cross anywhere?
  function polylinesCross(a, b) {
    for (let i = 0; i + 1 < a.length; i += 1) {
      for (let j = 0; j + 1 < b.length; j += 1) {
        if (crosses([a[i][0], a[i][1], a[i + 1][0], a[i + 1][1]], [b[j][0], b[j][1], b[j + 1][0], b[j + 1][1]])) return true;
      }
    }
    return false;
  }

  // The hull of a cloud of screen points, in order round it.
  function hull(points) {
    const list = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (list.length < 3) return list;
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (from) => { const out = []; for (const point of from) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], point) <= 0) out.pop(); out.push(point); } out.pop(); return out; };
    return [...half(list), ...half(list.reverse())];
  }

  // Flags of a close shot. The figure fills the picture, so there is no row
  // outside it: each flag goes where it hides least of what the shot is about
  // (the empty page first, then what is only around it), near its part, and
  // stays there until that place has clearly become a bad one. Its leader is
  // short, and does not run across a part that is not its own.
  //   items: [{id, part? (whose flag it is, as in keep), sx, sy (its dot), w, h, last: {x, y}|null, stick? (what staying is worth)}], the subject first
  //   keep: what must stay in sight: [{id, hull: [[x, y] …] | points: [[x, y] …], weight 0…1}]
  //   frame: {w, h, pad, top, bottom}
  // Returns Map id → {x, y, row, cover} (cover: how much of it lies on what matters).
  const CELL = 12;
  function close(items, keep, frame) {
    const { w: W, h: H, pad = 8, top = 8, bottom = 8 } = frame;
    const cols = Math.ceil(W / CELL); const rows = Math.ceil(H / CELL);
    const grid = new Float32Array(cols * rows);
    const owner = new Int16Array(cols * rows); const owners = new Map(); let mine = 0;
    const mark = (x, y, weight) => { if (x >= 0 && y >= 0 && x < cols && y < rows && grid[y * cols + x] < weight) { grid[y * cols + x] = weight; owner[y * cols + x] = mine; } };
    for (const area of keep) {
      if (!owners.has(area.id)) owners.set(area.id, owners.size + 1);
      mine = owners.get(area.id);
      for (const [x, y] of area.points || []) { const cx = Math.floor(x / CELL); const cy = Math.floor(y / CELL); for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) mark(cx + dx, cy + dy, area.weight); }
      const ring = area.hull || [];
      for (let y = 0; ring.length > 2 && y < rows; y += 1) {
        const at = (y + 0.5) * CELL; let x0 = Infinity; let x1 = -Infinity;
        ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; if ((p[1] <= at) === (q[1] <= at)) return; const x = p[0] + ((at - p[1]) / (q[1] - p[1])) * (q[0] - p[0]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); });
        for (let x = Math.max(0, Math.floor(x0 / CELL)); x <= Math.min(cols - 1, Math.floor(x1 / CELL)); x += 1) mark(x, y, area.weight);
      }
    }
    // (sums over any rectangle in four look-ups)
    const sums = new Float32Array((cols + 1) * (rows + 1));
    for (let y = 0; y < rows; y += 1) for (let x = 0, run = 0; x < cols; x += 1) { run += grid[y * cols + x]; sums[(y + 1) * (cols + 1) + x + 1] = sums[y * (cols + 1) + x + 1] + run; }
    const cover = (x, y, w, h) => {
      const x0 = Math.max(0, Math.floor((x - 6) / CELL)); const y0 = Math.max(0, Math.floor((y - 6) / CELL));
      const x1 = Math.min(cols, Math.ceil((x + w + 6) / CELL)); const y1 = Math.min(rows, Math.ceil((y + h + 6) / CELL));
      if (x1 <= x0 || y1 <= y0) return 0;
      const at = (cx, cy) => sums[cy * (cols + 1) + cx];
      return (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / ((x1 - x0) * (y1 - y0));
    };
    const rowOf = (item, x, y) => (item.sx > x - 8 && item.sx < x + item.w + 8 ? (item.sy > y + item.h / 2 ? "top" : "bottom") : item.sy > y - 4 && item.sy < y + item.h + 4 ? (item.sx > x ? "left" : "right") : item.sy > y + item.h / 2 ? "top" : "bottom");
    // Where the leader leaves the flag.
    const end = (item, x, y, row) => (row === "left" || row === "right" ? [row === "left" ? x + item.w : x, Math.min(Math.max(item.sy, y + 7), y + item.h - 7)] : [Math.min(Math.max(item.sx, x + 12), x + item.w - 12), row === "top" ? y + item.h : y]);
    // How much of a leader lies across parts that are not its own (pixels, by their weight).
    const across = (item, ex, ey) => {
      const own = owners.get(item.part ?? item.id) || -1; const far = Math.hypot(ex - item.sx, ey - item.sy); const n = Math.ceil(far / CELL); let sum = 0;
      for (let i = 1; i <= n; i += 1) { const cx = Math.floor((item.sx + ((ex - item.sx) * i) / n) / CELL); const cy = Math.floor((item.sy + ((ey - item.sy) * i) / n) / CELL); if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue; const at = cy * cols + cx; if (owner[at] !== own) sum += grid[at]; }
      return n ? (sum * far) / n : 0;
    };
    const reach = Math.min(W, H) * 0.26;
    const options = items.map((item) => {
      const list = [];
      const add = (x0, y0, kept) => {
        const x = Math.min(Math.max(x0, pad), Math.max(pad, W - pad - item.w)); const y = Math.min(Math.max(y0, top), Math.max(top, H - bottom - item.h));
        if (item.sx > x - 6 && item.sx < x + item.w + 6 && item.sy > y - 6 && item.sy < y + item.h + 6) return; // (never on its own dot)
        const row = rowOf(item, x, y); const [ex, ey] = end(item, x, y, row);
        const long = Math.hypot(ex - item.sx, ey - item.sy); const lies = cover(x, y, item.w, item.h);
        const askew = row === "left" || row === "right" ? Math.abs(ey - item.sy) : Math.abs(ex - item.sx);
        list.push({ x, y, row, ex, ey, cover: lies, cost: 260 * lies + 0.2 * long + 1.1 * Math.max(0, long - reach) + 0.45 * across(item, ex, ey) + 0.3 * askew + (long < 26 ? 40 : 0) - (kept ? item.stick ?? 60 : 0) });
      };
      if (item.last) add(item.last.x, item.last.y, true);
      for (let y = top; y <= H - bottom - item.h + 15; y += 16) { add(item.sx - item.w / 2, y); for (let x = pad; x <= W - pad - item.w + 17; x += 18) add(x, y); }
      for (let x = pad; x <= W - pad - item.w + 17; x += 18) add(x, item.sy - item.h / 2);
      return list.sort((a, b) => a.cost - b.cost).slice(0, items.length > 3 ? 90 : 140);
    });
    // The few flags there are: every order tried, the cheapest picture kept.
    const orders = items.length > 4 ? [items.map((_, i) => i)] : items.reduce((all, _, i) => all.flatMap((order) => Array.from({ length: order.length + 1 }, (__, at) => [...order.slice(0, at), i, ...order.slice(at)])), [[]]);
    let best = null;
    for (const order of orders) {
      const taken = []; let total = 0;
      for (const i of order) {
        const item = items[i]; let pick = null;
        for (const spot of options[i]) {
          if (pick && spot.cost >= pick.cost) break;
          let cost = spot.cost;
          for (const other of taken) {
            if (spot.x < other.x + other.w + 8 && other.x < spot.x + item.w + 8 && spot.y < other.y + other.h + 6 && other.y < spot.y + item.h + 6) cost += 4000;
            // (stacked tight, two leaders read as one)
            else if (spot.x < other.x + other.w + 8 && other.x < spot.x + item.w + 8 && spot.y < other.y + other.h + 20 && other.y < spot.y + item.h + 20) cost += 24;
            if (crosses([item.sx, item.sy, spot.ex, spot.ey], [other.sx, other.sy, other.ex, other.ey])) cost += 160;
            if (cuts([item.sx, item.sy, spot.ex, spot.ey], other, other) || cuts([other.sx, other.sy, other.ex, other.ey], spot, item)) cost += 220;
          }
          for (const other of items) if (other !== item && other.sx > spot.x - 5 && other.sx < spot.x + item.w + 5 && other.sy > spot.y - 5 && other.sy < spot.y + item.h + 5) cost += 200;
          if (!pick || cost < pick.cost) pick = { ...spot, cost };
        }
        if (!pick) continue;
        total += pick.cost * (i ? 1 : 1.3);
        taken.push({ ...pick, i, w: item.w, h: item.h, sx: item.sx, sy: item.sy });
      }
      if (!best || total < best.total) best = { total, taken };
    }
    return new Map((best?.taken || []).map((spot) => [items[spot.i].id, { x: spot.x, y: spot.y, row: spot.row, cover: spot.cover, rank: spot.i }]));
  }
  // Does a leader run through a flag that is not its own?
  function cuts(line, at, size) {
    const [x0, y0, x1, y1] = [at.x - 6, at.y - 6, at.x + size.w + 6, at.y + size.h + 6];
    return crosses(line, [x0, y0, x1, y1]) || crosses(line, [x0, y1, x1, y0]);
  }

  // Do two segments [x1,y1,x2,y2] cross (strictly)?
  function crosses(p, q) {
    const d = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const d1 = d(q[0], q[1], q[2], q[3], p[0], p[1]); const d2 = d(q[0], q[1], q[2], q[3], p[2], p[3]);
    const d3 = d(p[0], p[1], p[2], p[3], q[0], q[1]); const d4 = d(p[0], p[1], p[2], p[3], q[2], q[3]);
    return d1 * d2 < 0 && d3 * d4 < 0;
  }

  // Colour of a flag's stripe and its pale paper: one per label, in turn.
  const STRIPES = ["#4fae6a", "#e2709a", "#4f86d9", "#e2b13c", "#ea8a3a", "#9a72d6", "#3aaab5", "#d9574f"];

  const api = { spread, layout, close, hull, crosses, polylinesCross, STRIPES };
  global.RenFlags = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
