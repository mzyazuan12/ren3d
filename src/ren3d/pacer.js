// Speech pacing for ren-3d figures: when a spoken line starts, the parts it
// builds and their labels are released one after another across the line,
// so the figure grows while she talks about it.
//
//   plan({ items, durationMs, text, words }) → [{ key, at }]   (ms from line start)
//
// items: [{ key, kind: "part" | "label" | "copy", text?, chars? }] in build order.
// A part or label whose words are heard in the line is pinned to that word
// (a label appears as its name is said, its part just before). The others
// are spread over the line in order: start after a short lead, end before
// the tail, at the natural rhythm (a part grows in 0.65 s, a label writes in
// 0.4 s + 15 ms a character) stretched up to 1.4× or hurried down to 0.1×.
// Spare time is a rest at the end, so one object's pieces stay together.
//
// words: optional real word times from the voice ({text, start, end} in
// seconds or ms from the line start). Without them each word's time is
// estimated from its place in the text (speech runs at a near even rate of
// characters), so pins work now and get exact when word times arrive.
(function attachPacer(global) {
  "use strict";

  const DEFAULTS = Object.freeze({ lead: 80, tail: 140, minPace: 0.8, maxSlow: 1.4, rushPace: 0.1, partMs: 650, copyMs: 120, labelBase: 400, labelPerChar: 15, labelAfterPart: 320, pinLeadMs: 260 });
  const STOP = new Set(["the", "and", "for", "with", "its", "his", "her", "this", "that", "from", "into", "onto", "your", "you", "are", "was", "end", "top", "side", "part", "parts"]);

  function naturalMs(item, o = DEFAULTS) {
    if (item.kind === "label") return o.labelBase + o.labelPerChar * Math.min(60, Number(item.chars) || String(item.text || "").length);
    if (item.kind === "copy") return o.copyMs;
    return o.partMs;
  }

  // Lower-case word tokens (letters and digits of any script).
  function tokens(text) {
    return String(text || "").toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
  }
  function stem(word) {
    let w = String(word || "").toLowerCase().replace(/['’]s$/, "");
    if (w.length > 5 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
    else if (w.length > 4 && /(ches|shes|xes|sses)$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
    return w;
  }
  // The words of a label worth listening for ("1 · Fan" → fan; "22-pin end" → 22-pin).
  function keyWords(text) {
    const clean = String(text || "").replace(/^\s*\d{1,2}\s*(?:[·.:)]|\s[-–]\s)\s*/, "");
    const cjk = /[぀-ヿ㐀-鿿가-힯]/.test(clean);
    if (cjk) return [clean.replace(/\s+/g, "").slice(0, 8)].filter(Boolean);
    return tokens(clean).map(stem).filter((word) => word.length >= 3 && !STOP.has(word));
  }

  // Word start times (ms from line start): real ones when given, else
  // estimated from the character offset of each word in the line.
  function wordTimes(text, durationMs, words, o = DEFAULTS) {
    if (Array.isArray(words) && words.length) {
      const seconds = words.every((word) => Number(word.end ?? word.start) < 120);
      const k = seconds ? 1000 : 1;
      return words.map((word) => ({ word: String(word.text || "").toLowerCase(), at: Math.max(0, Number(word.start) * k || 0), end: Math.max(0, Number(word.end ?? word.start) * k || 0) }));
    }
    const line = String(text || "");
    if (!line.trim()) return [];
    const span = Math.max(1, durationMs - o.lead - o.tail);
    const out = [];
    const cjk = /[぀-ヿ㐀-鿿가-힯]/;
    if (cjk.test(line) && !/\s/.test(line.trim())) {
      // No spaces between words: every character is a position.
      const chars = [...line];
      chars.forEach((ch, i) => out.push({ word: ch, at: o.lead + (i / chars.length) * span, end: o.lead + ((i + 1) / chars.length) * span, offset: i }));
      out.cjk = line;
      return out;
    }
    const re = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
    let match;
    while ((match = re.exec(line))) {
      out.push({ word: match[0].toLowerCase(), at: o.lead + (match.index / line.length) * span, end: o.lead + ((match.index + match[0].length) / line.length) * span });
    }
    return out;
  }

  // When (ms) the line says one of these words, at or after `after`.
  function findWord(keys, times, after = -1) {
    if (!keys.length || !times.length) return null;
    if (times.cjk) {
      for (const key of keys) {
        const index = times.cjk.indexOf(key.slice(0, Math.max(1, Math.min(key.length, 4))));
        if (index >= 0 && times[index] && times[index].at > after) return times[index].at;
      }
      return null;
    }
    for (const entry of times) {
      if (entry.at <= after) continue;
      const word = stem(entry.word);
      for (const key of keys) {
        if (word === key) return entry.at;
        if (key.length >= 4 && word.length >= 4 && (word.startsWith(key) || key.startsWith(word))) return entry.at;
      }
    }
    return null;
  }

  // Spread `list` (in order) between `from` and `to` (ms) at the natural
  // rhythm scaled by f; returns the start time of each.
  function spread(list, from, to, o) {
    if (!list.length) return [];
    const natural = list.map((item) => naturalMs(item, o));
    // The last item only needs to start; its own duration counts as a rest.
    const advances = natural.slice(0, -1).reduce((sum, ms) => sum + ms, 0) + natural[natural.length - 1] * 0.6;
    const available = Math.max(0, to - from);
    let f = advances > 0 ? available / advances : 1;
    f = Math.min(o.maxSlow, Math.max(o.rushPace, f));
    const out = [];
    let at = from;
    for (let i = 0; i < list.length; i += 1) {
      out.push(at);
      at += natural[i] * f;
    }
    return out;
  }

  function plan({ items = [], durationMs = 4000, text = "", words = null, options = {} } = {}) {
    const o = { ...DEFAULTS, ...options };
    const duration = Math.max(300, Number(durationMs) || 4000);
    const end = Math.max(o.lead + 1, duration - o.tail);
    const times = wordTimes(text, duration, words, o);
    // Pins: a label (and its part) to the first time its words are heard,
    // in build order (a pin earlier than the previous one is dropped).
    const pins = new Map();
    let last = -1;
    const byPart = new Map();
    // The part item each label belongs to (labels themselves are not parts).
    items.forEach((item, index) => { if (item.part != null && item.kind !== "label" && !byPart.has(item.part)) byPart.set(item.part, index); });
    items.forEach((item, index) => {
      if (item.kind !== "label") return;
      const at = findWord(item.keys || keyWords(item.text), times, last);
      if (at == null || at > end) return;
      pins.set(index, at);
      const partIndex = item.part != null ? byPart.get(item.part) : null;
      if (partIndex != null && partIndex !== index && items[partIndex].kind !== "label" && !pins.has(partIndex)) pins.set(partIndex, Math.max(o.lead, at - o.pinLeadMs));
      last = at;
    });
    // Keep pins increasing in item order.
    let floor = -1;
    for (let i = 0; i < items.length; i += 1) {
      if (!pins.has(i)) continue;
      if (pins.get(i) < floor) pins.delete(i);
      else floor = pins.get(i);
    }
    const out = new Array(items.length);
    let segment = [];
    let segFrom = o.lead;
    const flush = (to) => {
      const at = spread(segment.map((index) => items[index]), segFrom, to, o);
      segment.forEach((index, k) => { out[index] = Math.min(at[k], end); });
      segment = [];
    };
    for (let i = 0; i < items.length; i += 1) {
      if (pins.has(i)) {
        const at = pins.get(i);
        // Items before a pin fill the time up to it (ending a beat before).
        flush(Math.max(segFrom, at - 180));
        out[i] = at;
        segFrom = at + naturalMs(items[i], o) * 0.5;
      } else {
        // A label with no pin follows its part.
        const partIndex = items[i].kind === "label" && items[i].part != null ? byPart.get(items[i].part) : null;
        if (partIndex != null && partIndex < i && out[partIndex] != null && !segment.length) {
          out[i] = Math.min(end, out[partIndex] + o.labelAfterPart);
          continue;
        }
        segment.push(i);
      }
    }
    flush(end);
    // Labels never before their part.
    items.forEach((item, i) => {
      const partIndex = item.kind === "label" && item.part != null ? byPart.get(item.part) : null;
      if (partIndex != null && out[partIndex] != null && out[i] < out[partIndex] + 120) out[i] = out[partIndex] + 120;
    });
    return items.map((item, i) => ({ key: item.key, at: Math.round(Math.max(0, out[i] ?? o.lead)), pinned: pins.has(i) }));
  }

  const api = { plan, wordTimes, keyWords, findWord, naturalMs, stem, DEFAULTS };
  global.RenPacer = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
