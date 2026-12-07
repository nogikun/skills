// GENERATED FILE - DO NOT EDIT. 生成物のため直接編集しないこと。
// 正本: dev/quiz-ui/src/*.ts  再生成: task build:ui  (build_quiz.py が template.html に埋め込む)
"use strict";
(() => {
  // src/dom.ts
  function $(id) {
    const el = document.getElementById(id);
    if (!el) throw new Error(`#${id} が template.html にありません`);
    return el;
  }

  // src/drawer.ts
  var narrow = matchMedia("(max-width: 880px)");
  var isDrawerOpen = () => narrow.matches && $("sidebar").classList.contains("open");
  function sync() {
    const sidebar = $("sidebar");
    const modal = narrow.matches;
    const open = modal && sidebar.classList.contains("open");
    sidebar.inert = modal && !open;
    $("quiz-main").inert = open;
    $("menu-toggle").setAttribute("aria-expanded", String(open));
    if (open) {
      sidebar.setAttribute("role", "dialog");
      sidebar.setAttribute("aria-modal", "true");
    } else {
      sidebar.removeAttribute("role");
      sidebar.removeAttribute("aria-modal");
    }
  }
  function openDrawer() {
    $("sidebar").classList.add("open");
    sync();
    $("sb-close").focus();
  }
  function closeDrawer(focusTo = $("menu-toggle")) {
    if (!$("sidebar").classList.contains("open")) return;
    $("sidebar").classList.remove("open");
    sync();
    if (narrow.matches) focusTo.focus();
  }
  function initDrawer() {
    $("menu-toggle").onclick = openDrawer;
    $("sb-close").onclick = $("sb-scrim").onclick = () => closeDrawer();
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isDrawerOpen()) {
        e.preventDefault();
        closeDrawer();
      }
    });
    narrow.addEventListener("change", () => {
      if (!narrow.matches) $("sidebar").classList.remove("open");
      sync();
    });
    sync();
  }

  // src/data.ts
  var RAW = JSON.parse($("quiz-data").textContent || "null");
  var LETTERS = ["A", "B", "C", "D", "E", "F"];
  var LEVEL_ORDER = ["remember", "understand", "apply", "analyze"];
  var LEVEL_LABEL = { remember: "知識", understand: "理解", apply: "適用", analyze: "分析" };
  var TYPE_LABEL = { single: "1つ選ぶ", multiple: "すべて選ぶ", order: "並べ替え", short: "記述" };
  var TYPE_HINT = {
    single: "最も適切なものを1つ選んでください。",
    multiple: "当てはまるものをすべて選んでください（1つとは限りません）。",
    order: "↑ ↓ で正しい順番に並べ替えてから、回答を確定してください。",
    short: "答えを入力してください。"
  };
  var PASSING = Number(RAW.passingScore) || 80;
  var UNCLASSIFIED = "誤答（誤解ラベル未設定）";
  var ALL_QUESTIONS = RAW.topics.flatMap(
    (topic) => topic.questions.map((q) => ({ ...q, type: q.type || "single", topicId: topic.id, topicName: topic.name }))
  );
  var byId = new Map(ALL_QUESTIONS.map((q) => [q.id, q]));
  var levelLabel = (level) => LEVEL_LABEL[level] || level;

  // src/state.ts
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }
  var STORE_KEY = "diagnostic_quiz_v2_" + hashStr(RAW.title + "|" + ALL_QUESTIONS.map((q) => q.id).join(","));
  function freshState(mode = "diagnostic") {
    return {
      started: false,
      finished: false,
      mode,
      timerEnabled: false,
      elapsed: 0,
      activeIds: ALL_QUESTIONS.map((q) => q.id),
      current: 0,
      filter: "all",
      reviewFilter: "all",
      answers: {},
      unknowns: {},
      flags: {},
      locked: {},
      orderWork: {},
      shuffle: {}
    };
  }
  var state = freshState();
  function setState(next) {
    state = next;
  }
  var activeQuestions = () => state.activeIds.map((id) => byId.get(id)).filter((q) => !!q);
  var currentQuestion = () => activeQuestions()[state.current];
  function answerOf(q) {
    return state.answers[q.id];
  }
  function setAnswer(q, a) {
    state.answers[q.id] = a;
  }
  function shuffleOf(q) {
    return state.shuffle[q.id] ?? { order: [] };
  }
  function shuffled(n) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function buildShuffleFor(questions) {
    const counts = [0, 0, 0, 0, 0, 0];
    const prev = [];
    const result = {};
    questions.forEach((q) => {
      if (q.type === "single") {
        const k = q.options.length;
        const correctOrig = q.options.findIndex((o) => o.correct);
        let cands = Array.from({ length: k }, (_, i) => i);
        if (prev.length >= 2 && prev[prev.length - 1] === prev[prev.length - 2]) {
          const f = cands.filter((c) => c !== prev[prev.length - 1]);
          if (f.length) cands = f;
        }
        const min = Math.min(...cands.map((c) => counts[c]));
        const best = cands.filter((c) => counts[c] === min);
        const target = best[Math.floor(Math.random() * best.length)] ?? 0;
        counts[target]++;
        prev.push(target);
        const others = shuffled(k).filter((i) => i !== correctOrig);
        const order = [];
        for (let i = 0, p = 0; i < k; i++) order.push(i === target ? correctOrig : others[p++]);
        result[q.id] = { order, correctPos: target };
      } else if (q.type === "multiple") {
        result[q.id] = { order: shuffled(q.options.length) };
      } else if (q.type === "order") {
        let o;
        do {
          o = shuffled(q.items.length);
        } while (o.every((v, i) => v === i));
        result[q.id] = { order: o };
      } else {
        result[q.id] = { order: [] };
      }
    });
    return result;
  }
  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch {
    }
  }
  function loadState() {
    try {
      const p = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      return p && Array.isArray(p.activeIds) && p.shuffle && p.answers && p.locked ? p : null;
    } catch {
      return null;
    }
  }
  function clearSaved() {
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
    }
  }

  // src/text.ts
  function norm(s) {
    return String(s == null ? "" : s).normalize("NFKC").replace(/\s+/g, " ").trim().replace(/[。.]$/, "").trim().toLowerCase();
  }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function renderRich(text) {
    if (text == null) return "";
    let src = String(text);
    const tokens = [];
    const hold = (htmlStr) => {
      tokens.push(htmlStr);
      return "\0TOK" + (tokens.length - 1) + "\0";
    };
    src = src.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const langBar = lang ? `<div class="code-lang">${escHtml(lang)}</div>` : "";
      return hold(`<div class="code-block">${langBar}<pre><code>${escHtml(code.replace(/\n$/, ""))}</code></pre></div>`);
    });
    src = src.replace(/`([^`\n]+)`/g, (_, code) => hold(`<code class="inline-code">${escHtml(code)}</code>`));
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => hold(`<div class="math-block" data-tex="${escHtml(tex.trim())}">${escHtml(tex.trim())}</div>`));
    src = src.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_, tex) => hold(`<span class="math-inline" data-tex="${escHtml(tex.trim())}">${escHtml(tex.trim())}</span>`));
    let out = escHtml(src);
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/\n/g, "<br>");
    return out.replace(/\u0000TOK(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] ?? "");
  }
  var partsHtml = (parts) => parts.map((p) => renderRich(p)).join("<br>");
  function renderAllMath(root = document) {
    const katex = window.katex;
    if (!katex) return;
    root.querySelectorAll("[data-tex]").forEach((el) => {
      if (el.dataset.katexDone === "1") return;
      try {
        katex.render(el.getAttribute("data-tex") || "", el, {
          displayMode: el.classList.contains("math-block"),
          throwOnError: false
        });
        el.dataset.katexDone = "1";
      } catch {
      }
    });
  }

  // src/grading.ts
  function hasAnswer(q) {
    const a = state.answers[q.id];
    if (a === void 0 || a === null) return false;
    if (Array.isArray(a)) return a.length > 0;
    if (typeof a === "string") return a.trim() !== "";
    return true;
  }
  function statusOf(q) {
    if (hasAnswer(q)) return "answered";
    return state.unknowns[q.id] ? "unknown" : "unanswered";
  }
  function grade(q) {
    if (!hasAnswer(q)) return { outcome: state.unknowns[q.id] ? "unknown" : "unanswered", hits: [] };
    const sh = shuffleOf(q);
    const hits = [];
    switch (q.type) {
      case "single": {
        const opt = q.options[sh.order[answerOf(q) ?? 0]];
        if (opt.correct) return { outcome: "correct", hits };
        hits.push({ label: opt.misconception || UNCLASSIFIED, feedback: opt.feedback || "", detail: "選んだ選択肢: " + opt.text });
        return { outcome: "wrong", hits };
      }
      case "multiple": {
        const chosen = new Set((answerOf(q) ?? []).map((p) => sh.order[p]));
        q.options.forEach((opt, i) => {
          const picked = chosen.has(i);
          if (picked !== !!opt.correct) {
            hits.push({
              label: opt.misconception || UNCLASSIFIED,
              feedback: opt.feedback || "",
              detail: (picked ? "誤って選んだ: " : "選び漏れ: ") + opt.text
            });
          }
        });
        return { outcome: hits.length ? "wrong" : "correct", hits };
      }
      case "order": {
        const a = answerOf(q) ?? [];
        if (a.every((v, i) => v === i)) return { outcome: "correct", hits };
        const pos = {};
        a.forEach((orig, i) => {
          pos[orig] = i;
        });
        q.traps.forEach((t) => {
          if (pos[t.first] < pos[t.then]) {
            hits.push({
              label: t.misconception,
              feedback: t.feedback || "",
              detail: `「${q.items[t.first]}」を「${q.items[t.then]}」より先に置いた`
            });
          }
        });
        if (!hits.length) {
          hits.push({ label: "順序の誤り（未分類）", feedback: "", detail: "あなたの順序: " + a.map((i) => q.items[i]).join(" → ") });
        }
        return { outcome: "wrong", hits };
      }
      case "short": {
        const a = answerOf(q) ?? "";
        const n = norm(a);
        if (q.answers.some((x) => norm(x) === n)) return { outcome: "correct", hits };
        const trap = (q.traps || []).find((t) => t.answers.some((x) => norm(x) === n));
        if (trap) hits.push({ label: trap.misconception, feedback: trap.feedback || "", detail: "あなたの回答: " + a });
        else hits.push({ label: "未分類の誤答（記述）", feedback: "", detail: "あなたの回答: " + a });
        return { outcome: "wrong", hits };
      }
    }
  }
  function answerParts(q) {
    if (!hasAnswer(q)) return [];
    const sh = shuffleOf(q);
    switch (q.type) {
      case "single": {
        const a = answerOf(q) ?? 0;
        return [`${LETTERS[a]}. ${q.options[sh.order[a]].text}`];
      }
      case "multiple":
        return (answerOf(q) ?? []).slice().sort((x, y) => x - y).map((p) => `${LETTERS[p]}. ${q.options[sh.order[p]].text}`);
      case "order":
        return (answerOf(q) ?? []).map((orig, i) => `${i + 1}. ${q.items[orig]}`);
      case "short":
        return [String(answerOf(q) ?? "")];
    }
  }
  function correctParts(q) {
    const sh = shuffleOf(q);
    switch (q.type) {
      case "single": {
        const p = sh.correctPos ?? 0;
        return [`${LETTERS[p]}. ${q.options[sh.order[p]].text}`];
      }
      case "multiple":
        return sh.order.flatMap((orig, p) => q.options[orig].correct ? [`${LETTERS[p]}. ${q.options[orig].text}`] : []);
      case "order":
        return q.items.map((t, i) => `${i + 1}. ${t}`);
      case "short":
        return [q.answers.join(" ／ ")];
    }
  }
  var withPct = (b) => ({ ...b, pct: b.total ? Math.round(b.correct / b.total * 100) : 0 });
  function evaluate() {
    const res = {
      total: 0,
      correct: 0,
      wrong: 0,
      unknown: 0,
      unanswered: 0,
      pct: 0,
      byTopic: [],
      byLevel: [],
      misconceptions: [],
      blanks: [],
      items: []
    };
    const emptyBucket = () => ({ correct: 0, wrong: 0, blank: 0, total: 0 });
    const topicMap = /* @__PURE__ */ new Map();
    const levelMap = new Map(
      LEVEL_ORDER.map((l) => [l, { level: l, label: LEVEL_LABEL[l], ...emptyBucket() }])
    );
    const misMap = /* @__PURE__ */ new Map();
    const blanks = [];
    activeQuestions().forEach((q, idx) => {
      let topic = topicMap.get(q.topicId);
      if (!topic) {
        topic = { id: q.topicId, name: q.topicName, ...emptyBucket() };
        topicMap.set(q.topicId, topic);
      }
      const level = levelMap.get(q.level);
      const buckets = level ? [topic, level] : [topic];
      const g = grade(q);
      res.total++;
      res[g.outcome]++;
      buckets.forEach((b) => {
        b.total++;
        if (g.outcome === "correct") b.correct++;
        else if (g.outcome === "wrong") b.wrong++;
        else b.blank++;
      });
      res.items.push({ index: idx + 1, q, outcome: g.outcome, hits: g.hits, flagged: !!state.flags[q.id] });
      g.hits.forEach((h) => {
        let m = misMap.get(h.label);
        if (!m) {
          m = { label: h.label, feedback: h.feedback, count: 0, occurrences: [] };
          misMap.set(h.label, m);
        }
        m.count++;
        if (!m.feedback && h.feedback) m.feedback = h.feedback;
        m.occurrences.push({ questionIndex: idx + 1, questionId: q.id, topicName: q.topicName, detail: h.detail, reviewHint: q.reviewHint || "" });
      });
      if (g.outcome === "unknown" || g.outcome === "unanswered") {
        blanks.push({
          questionIndex: idx + 1,
          questionId: q.id,
          topicName: q.topicName,
          levelLabel: levelLabel(q.level),
          statusLabel: g.outcome === "unknown" ? "分からない" : "未回答",
          stem: q.stem,
          reviewHint: q.reviewHint || ""
        });
      }
    });
    res.byTopic = Array.from(topicMap.values()).map(withPct);
    res.byLevel = Array.from(levelMap.values()).filter((l) => l.total > 0).map(withPct);
    res.misconceptions = Array.from(misMap.values()).sort((x, y) => y.count - x.count);
    res.blanks = blanks;
    res.pct = res.total ? Math.round(res.correct / res.total * 100) : 0;
    return res;
  }

  // src/icons.ts
  var ICON = {
    menu: "M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z",
    close: "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    arrow_back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
    arrow_forward: "M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z",
    arrow_upward: "M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z",
    arrow_downward: "M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z",
    help: "M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z",
    star: "M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z",
    star_outline: "M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z",
    check: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    cancel: "M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z",
    check_circle: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z",
    error: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z",
    content_copy: "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z",
    download: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
    refresh: "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
    shuffle: "M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z",
    home: "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
    history: "M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z",
    dark_mode: "M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z",
    light_mode: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2zm0 19h2v3h-2zM1 11h3v2H1zm19 0h3v2h-3zM4.22 5.64l1.42-1.42 2.12 2.12-1.42 1.42zm12.02 12.02 1.42-1.42 2.12 2.12-1.42 1.42zM16.24 6.34l2.12-2.12 1.42 1.42-2.12 2.12zM4.22 18.36l2.12-2.12 1.42 1.42-2.12 2.12z"
  };
  var isIconName = (name) => !!name && name in ICON;
  var svg = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;

  // src/results-screen.ts
  var barClass = (pct) => pct >= PASSING ? "ok" : pct >= 50 ? "warn" : "bad";
  var topicBadge = (pct) => pct >= PASSING ? "◎ 習得" : pct >= 50 ? "△ 要確認" : "✕ 重点復習";
  function renderResults() {
    const r = evaluate();
    const isSubset = state.activeIds.length < ALL_QUESTIONS.length;
    $("results-sub").textContent = `${RAW.title || "診断テスト"}（${state.mode === "diagnostic" ? "診断モード" : "練習モード"}` + (isSubset ? "・弱点再挑戦" : "") + (state.timerEnabled ? `・所要時間 ${fmtTime(state.elapsed)}` : "") + "）";
    $("score-grid").innerHTML = [
      `<div class="score-box"><div class="big">${r.pct}%</div><div class="lbl">総合理解度（${r.correct}/${r.total}問）</div></div>`,
      `<div class="score-box"><div class="big" style="color:var(--ok)">${r.correct}</div><div class="lbl">正解</div></div>`,
      `<div class="score-box"><div class="big" style="color:var(--bad)">${r.wrong}</div><div class="lbl">誤答（誤解あり）</div></div>`,
      `<div class="score-box"><div class="big" style="color:var(--unknown)">${r.unknown + r.unanswered}</div><div class="lbl">分からない・未回答</div></div>`
    ].join("");
    const verdicts = [
      [PASSING, "verdict-master", `判定: 習得済み（目安 ${PASSING}% 以上）。残った誤解と「分からない」だけ確認すれば十分です。`],
      [60, "verdict-close", "判定: あと一歩。大枠は理解できています。下の「検出された誤解」と弱点単元をピンポイントで復習しましょう。"],
      [40, "verdict-review", "判定: 要復習。重要な概念に誤解か抜け漏れがあります。重点復習の単元から見直しましょう。"],
      [-1, "verdict-base", "判定: 基礎から再確認。元の資料の定義と基本例に戻ってから、もう一度解き直すのがおすすめです。"]
    ];
    const [, verdictCls, verdictText] = verdicts.find(([min]) => r.pct >= min) ?? verdicts[verdicts.length - 1];
    const vb = $("verdict-banner");
    vb.className = "verdict-banner " + verdictCls;
    vb.textContent = verdictText;
    const bar = (name, b, extra = "") => `<div class="bar-row"><div><strong>${escHtml(name)}</strong></div><div class="bar-track"><div class="bar-fill ${barClass(b.pct)}" style="width:${b.pct}%"></div></div><div class="bar-num">${b.correct}/${b.total} (${b.pct}%)${extra}</div></div>`;
    $("topic-bars").innerHTML = r.byTopic.map((t) => bar(t.name, t, " " + topicBadge(t.pct))).join("");
    const weak = r.byTopic.filter((t) => t.pct < PASSING).sort((a, b) => a.pct - b.pct);
    $("topic-note").textContent = weak.length ? "優先して復習する単元: " + weak.map((t) => `${t.name}（${t.pct}%）`).join("、") : "すべての単元で習得目安をクリアしています。";
    $("level-bars").innerHTML = r.byLevel.map((l) => bar(l.label, l)).join("");
    const avg = (arr) => arr.length ? Math.round(arr.reduce((s, x) => s + x.pct, 0) / arr.length) : null;
    const lowAvg = avg(r.byLevel.filter((l) => l.level === "remember" || l.level === "understand"));
    const highAvg = avg(r.byLevel.filter((l) => l.level === "apply" || l.level === "analyze"));
    let note = "傾向: 正答率の低い認知レベルの問題を中心に、解説の根拠を確認してください。";
    if (lowAvg !== null && highAvg !== null && lowAvg >= 75 && highAvg < 60) note = "傾向: 用語と仕組みは分かっていますが、具体例への当てはめや比較判断でつまずいています。";
    else if (lowAvg !== null && lowAvg < 60) note = "傾向: 基本の定義や仕組みに抜け漏れがあります。用語と原理の確認から進めると効果的です。";
    else if (r.pct >= PASSING) note = "傾向: 基礎から応用までバランスよく理解できています。";
    $("level-note").textContent = note;
    $("misconception-list").innerHTML = r.misconceptions.length ? r.misconceptions.map((m) => `<div class="mis-card">
          <div class="mis-title">${svg("error")}${escHtml(m.label)}${m.count > 1 ? ` <span class="mis-count">${m.count}問で検出</span>` : ""}</div>
          ${m.feedback ? `<div class="mis-body">${renderRich(m.feedback)}</div>` : ""}
          ${m.occurrences.map((o) => `<div class="mis-meta">Q${o.questionIndex}（${escHtml(o.topicName)}）: ${renderRich(o.detail)}` + (o.reviewHint ? `<br>復習ポイント: ${renderRich(o.reviewHint)}` : "") + `</div>`).join("")}
        </div>`).join("") : `<p class="sub" style="margin:0;">誤答から見つかった誤解はありません。</p>`;
    $("blank-card-wrap").classList.toggle("hidden", !r.blanks.length);
    $("blank-list").innerHTML = r.blanks.map((b) => `<div class="blank-card">
        <strong>Q${b.questionIndex}（${escHtml(b.topicName)} / ${escHtml(b.levelLabel)}・${escHtml(b.statusLabel)}）</strong>
        <div style="margin-top:4px;">${renderRich(b.stem)}</div>
        ${b.reviewHint ? `<div class="hint">復習ポイント: ${renderRich(b.reviewHint)}</div>` : ""}
      </div>`).join("");
    const weakIds = r.items.filter((it) => it.outcome !== "correct").map((it) => it.q.id);
    $("retry-weak-btn").classList.toggle("hidden", !weakIds.length);
    $("retry-weak-btn").innerHTML = svg("refresh") + `間違えた・分からなかった ${weakIds.length} 問だけ再挑戦`;
    renderReviewSection(r);
    renderAllMath($("screen-results"));
  }
  var STATUS = { correct: "✓ 正解", wrong: "✗ 誤答", unknown: "？ 分からない", unanswered: "— 未回答" };
  function renderReviewSection(r) {
    const missed = r.items.filter((x) => x.outcome !== "correct");
    const defs = [
      ["all", `すべて (${r.items.length})`],
      ["missed", `誤答・分からないのみ (${missed.length})`],
      ["flagged", `★見直しのみ (${r.items.filter((x) => x.flagged).length})`]
    ];
    $("review-filters").innerHTML = defs.map(([k, label]) => `<button type="button" data-rf="${k}" class="${state.reviewFilter === k ? "active" : ""}">${label}</button>`).join("");
    $("review-filters").querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        state.reviewFilter = b.dataset.rf || "all";
        renderReviewSection(evaluate());
        renderAllMath($("review-list"));
      };
    });
    const shown = r.items.filter((it) => state.reviewFilter === "missed" ? it.outcome !== "correct" : state.reviewFilter === "flagged" ? it.flagged : true);
    if (!shown.length) {
      $("review-list").innerHTML = `<p class="sub" style="margin:0;">該当する問題はありません。</p>`;
      return;
    }
    $("review-list").innerHTML = shown.map((it) => {
      const cls = it.outcome === "correct" ? "ok" : it.outcome === "wrong" ? "bad" : "unknown";
      const yours = answerParts(it.q);
      const hits = it.hits.map((h) => `<div class="review-ans mis"><strong>検出された誤解:</strong> ${escHtml(h.label)}` + (h.feedback ? ` — ${renderRich(h.feedback)}` : "") + `</div>`).join("");
      return `<div class="review-item ${cls}">
        <div class="badges" style="margin-bottom:6px;">
          <span class="badge topic">${escHtml(it.q.topicName)}</span>
          <span class="badge lvl-${it.q.level}">${levelLabel(it.q.level)}</span>
          <span class="badge">${TYPE_LABEL[it.q.type]}</span>
          <span class="badge">${STATUS[it.outcome]}</span>
          ${it.flagged ? `<span class="badge flag">★ 見直し</span>` : ""}
        </div>
        <div class="review-q">Q${it.index}. ${renderRich(it.q.stem)}</div>
        <div class="review-ans"><strong>あなたの回答:</strong><br>${yours.length ? partsHtml(yours) : STATUS[it.outcome]}</div>
        <div class="review-ans"><strong>正解:</strong><br>${partsHtml(correctParts(it.q))}</div>
        ${hits}
        <div class="review-exp"><strong>解説:</strong> ${renderRich(it.q.explanation)}</div>
        ${it.q.reviewHint ? `<div class="review-exp"><strong>復習ポイント:</strong> ${renderRich(it.q.reviewHint)}</div>` : ""}
      </div>`;
    }).join("");
  }

  // src/session.ts
  function showScreen(name) {
    ["start", "quiz", "results"].forEach((s) => $("screen-" + s).classList.toggle("hidden", s !== name));
    window.scrollTo({ top: 0 });
  }
  var timerHandle = null;
  function fmtTime(sec) {
    return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
  }
  function startTimer() {
    stopTimer();
    $("timer").classList.toggle("hidden", !state.timerEnabled);
    if (!state.timerEnabled) return;
    $("timer").textContent = fmtTime(state.elapsed);
    timerHandle = setInterval(() => {
      state.elapsed++;
      $("timer").textContent = fmtTime(state.elapsed);
      if (state.elapsed % 5 === 0) saveState();
    }, 1e3);
  }
  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }
  function startNewSession(ids) {
    const next = freshState(state.mode);
    if (ids && ids.length) next.activeIds = ids.slice();
    next.started = true;
    next.timerEnabled = $("timer-opt").checked;
    setState(next);
    state.shuffle = buildShuffleFor(activeQuestions());
    saveState();
    showScreen("quiz");
    renderQuiz();
    startTimer();
  }
  function resumeSession() {
    const saved = loadState();
    if (!saved) return;
    setState(saved);
    $("timer-opt").checked = !!state.timerEnabled;
    showScreen("quiz");
    renderQuiz();
    startTimer();
  }
  function finishQuiz() {
    stopTimer();
    state.finished = true;
    saveState();
    $("copy-fallback").classList.add("hidden");
    showScreen("results");
    renderResults();
  }

  // src/quiz-screen.ts
  var STATUS_LABEL = { answered: "回答済み", unknown: "分からない", unanswered: "未回答" };
  var STATUS_MARK = { answered: "✓", unknown: "?", unanswered: "" };
  var focusFeedback = () => document.querySelector("#feedback .fb-head")?.focus();
  var focusOption = (pos) => $("options").querySelectorAll(".option")[pos]?.focus();
  function matchesFilter(q) {
    switch (state.filter) {
      case "unanswered":
        return statusOf(q) === "unanswered";
      case "unknown":
        return statusOf(q) === "unknown";
      case "flagged":
        return !!state.flags[q.id];
      default:
        return true;
    }
  }
  function visibleIndices() {
    const res = [];
    activeQuestions().forEach((q, idx) => {
      if (matchesFilter(q)) res.push(idx);
    });
    return res;
  }
  function renderFilters() {
    const defs = [["all", "すべて"], ["unanswered", "未回答"], ["unknown", "分からない"], ["flagged", "★見直し"]];
    $("filters").innerHTML = defs.map(([k, label]) => `<button type="button" data-f="${k}" class="${state.filter === k ? "active" : ""}">${label}</button>`).join("");
    $("filters").querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => {
        state.filter = btn.dataset.f || "all";
        const vis = visibleIndices();
        if (vis.length && !vis.includes(state.current)) state.current = vis[0];
        renderQuiz();
      };
    });
  }
  function renderSidebar() {
    const host = $("sb-list");
    host.innerHTML = "";
    const groups = /* @__PURE__ */ new Map();
    activeQuestions().forEach((q, idx) => {
      let g = groups.get(q.topicId);
      if (!g) {
        g = { name: q.topicName, items: [] };
        groups.set(q.topicId, g);
      }
      g.items.push({ q, idx });
    });
    groups.forEach((g) => {
      const div = document.createElement("div");
      div.className = "sb-topic";
      div.innerHTML = `<h4>${escHtml(g.name)}</h4>`;
      const chips = document.createElement("div");
      chips.className = "chips";
      g.items.forEach(({ q, idx }) => {
        const b = document.createElement("button");
        b.type = "button";
        const st = statusOf(q);
        b.className = "chip " + st + (state.flags[q.id] ? " flagged" : "") + (idx === state.current ? " current" : "") + (matchesFilter(q) ? "" : " dim");
        b.innerHTML = (STATUS_MARK[st] ? `<span class="mk" aria-hidden="true">${STATUS_MARK[st]}</span>` : "") + String(idx + 1);
        b.setAttribute("aria-label", `問題 ${idx + 1}（${STATUS_LABEL[st]}${state.flags[q.id] ? "・見直し" : ""}）`);
        if (idx === state.current) b.setAttribute("aria-current", "true");
        b.onclick = () => {
          state.current = idx;
          renderQuiz();
          if (isDrawerOpen()) closeDrawer($("stem"));
          else $("stem").focus();
        };
        chips.appendChild(b);
      });
      div.appendChild(chips);
      host.appendChild(div);
    });
  }
  function renderChrome() {
    const qs = activeQuestions();
    const answered = qs.filter((q) => statusOf(q) !== "unanswered").length;
    const held = qs.filter((q) => statusOf(q) === "unknown").length;
    $("mode-pill").textContent = state.mode === "diagnostic" ? "診断モード" : "練習モード";
    $("counter").innerHTML = `<span class="wide-only">${qs.length}問中${answered}問対応済み${held ? `（保留${held}問）` : ""}</span><span class="narrow-only">${answered}/${qs.length} 完了</span>`;
    $("progress-fill").style.width = (qs.length ? answered / qs.length * 100 : 0) + "%";
    renderSidebar();
  }
  function practiceFeedbackHtml(q) {
    const g = grade(q);
    const hint = q.reviewHint ? `<div class="fb-hint">復習ポイント: ${renderRich(q.reviewHint)}</div>` : "";
    const tail = `<div class="fb-correct"><strong>正解:</strong><br>${partsHtml(correctParts(q))}</div><div class="fb-correct"><strong>解説:</strong> ${renderRich(q.explanation)}</div>` + hint;
    if (g.outcome === "correct") {
      return { cls: "ok", html: `<div class="fb-head" tabindex="-1">${svg("check_circle")}正解です</div><div>${renderRich(q.explanation)}</div>` + hint };
    }
    if (g.outcome === "wrong") {
      const hits = g.hits.map((h) => `<div class="fb-hit"><div class="fb-mis">よくある誤解: ${escHtml(h.label)}</div><div class="fb-detail">${renderRich(h.detail)}</div>` + (h.feedback ? `<div>${renderRich(h.feedback)}</div>` : "") + `</div>`).join("");
      return { cls: "bad", html: `<div class="fb-head" tabindex="-1">${svg("cancel")}不正解</div>${hits}${tail}` };
    }
    return { cls: "unknown", html: `<div class="fb-head" tabindex="-1">${svg("help")}「分からない」として記録しました</div>${tail}` };
  }
  function renderAnswerArea(q, locked, showFb) {
    const host = $("options");
    host.innerHTML = "";
    const sh = shuffleOf(q);
    if (q.type === "single" || q.type === "multiple") {
      const multi = q.type === "multiple";
      const picked = new Set(q.type === "multiple" ? answerOf(q) ?? [] : [answerOf(q)].filter((a) => a !== void 0));
      sh.order.forEach((origIdx, pos) => {
        const opt = q.options[origIdx];
        const btn = document.createElement("button");
        btn.type = "button";
        let cls = "option" + (multi ? " multi" : "") + (picked.has(pos) ? " sel" : "");
        let tag = "";
        if (showFb) {
          if (opt.correct && (picked.has(pos) || !multi)) {
            cls += " correct";
            tag = "✓ 正解";
          } else if (opt.correct) {
            cls += " missed";
            tag = "✓ 正解（選び漏れ）";
          } else if (picked.has(pos)) {
            cls += " wrong";
            tag = "× 選んだ誤答";
          }
        }
        btn.className = cls;
        btn.disabled = locked;
        btn.setAttribute("aria-pressed", picked.has(pos) ? "true" : "false");
        btn.innerHTML = `<span class="ind" aria-hidden="true">${multi && picked.has(pos) ? svg("check") : ""}</span><span class="key">${LETTERS[pos]}</span><span class="opt-body">${renderRich(opt.text)}</span>` + (tag ? `<span class="opt-tag">${tag}</span>` : "");
        btn.onclick = () => choose(pos);
        host.appendChild(btn);
      });
    } else if (q.type === "order") {
      const work = state.orderWork[q.id] || sh.order.slice();
      const ul = document.createElement("ol");
      ul.className = "order-list";
      work.forEach((origIdx, i) => {
        const li = document.createElement("li");
        let cls = "order-row";
        let tag = "";
        if (showFb && hasAnswer(q)) {
          cls += origIdx === i ? " correct" : " wrong";
          tag = origIdx === i ? "✓ 正しい位置" : "× 位置が違う";
        }
        li.className = cls;
        li.innerHTML = `<span class="key">${i + 1}</span><span class="opt-body">${renderRich(q.items[origIdx])}</span>` + (tag ? `<span class="opt-tag">${tag}</span>` : "") + `<button type="button" class="btn mv" data-d="-1" aria-label="上へ移動" ${locked || i === 0 ? "disabled" : ""}>${svg("arrow_upward")}</button><button type="button" class="btn mv" data-d="1" aria-label="下へ移動" ${locked || i === work.length - 1 ? "disabled" : ""}>${svg("arrow_downward")}</button>`;
        li.querySelectorAll(".mv").forEach((b) => {
          b.onclick = () => moveItem(i, Number(b.dataset.d));
        });
        ul.appendChild(li);
      });
      host.appendChild(ul);
    } else {
      const input = document.createElement("input");
      input.type = "text";
      input.className = "short-input";
      input.placeholder = q.placeholder || "ここに入力";
      input.value = answerOf(q) ?? "";
      input.disabled = locked;
      input.setAttribute("aria-label", "回答");
      input.oninput = () => {
        if (input.value.trim()) {
          setAnswer(q, input.value);
          delete state.unknowns[q.id];
        } else delete state.answers[q.id];
        renderChrome();
        updateConfirm(q);
        saveState();
      };
      input.onkeydown = (e) => {
        if (e.key === "Enter" && !e.isComposing) confirmAnswer();
      };
      host.appendChild(input);
    }
    const needsConfirm = !locked && q.type !== "single" && (state.mode === "practice" || q.type === "order" && !hasAnswer(q));
    const row = document.createElement("div");
    row.className = "confirm-row" + (needsConfirm ? "" : " hidden");
    row.innerHTML = `<button type="button" id="confirm-btn" class="btn primary">${q.type === "order" ? "この順番で回答する" : "回答を確定"}</button>`;
    host.appendChild(row);
    $("confirm-btn").onclick = confirmAnswer;
    updateConfirm(q);
  }
  function updateConfirm(q) {
    const btn = document.getElementById("confirm-btn");
    if (btn) btn.disabled = q.type !== "order" && !hasAnswer(q);
  }
  function renderQuiz() {
    const qs = activeQuestions();
    if (!qs.length) return;
    state.current = Math.max(0, Math.min(state.current, qs.length - 1));
    renderFilters();
    renderChrome();
    const q = qs[state.current];
    const locked = !!state.locked[q.id];
    const showFb = state.mode === "practice" && locked;
    $("badges").innerHTML = [
      `<span class="badge topic">${escHtml(q.topicName)}</span>`,
      `<span class="badge lvl-${q.level}">${levelLabel(q.level)}</span>`,
      `<span class="badge">${TYPE_LABEL[q.type]}</span>`,
      `<span class="badge">Q${state.current + 1} / ${qs.length}</span>`
    ].join("");
    $("stem").innerHTML = renderRich(q.stem);
    $("type-hint").textContent = TYPE_HINT[q.type];
    renderAnswerArea(q, locked, showFb);
    const fb = $("feedback");
    if (showFb) {
      const f = practiceFeedbackHtml(q);
      fb.className = "feedback-box " + f.cls;
      fb.innerHTML = f.html;
    } else {
      fb.className = "hidden";
      fb.innerHTML = "";
    }
    const unknownBtn = $("unknown-btn");
    unknownBtn.className = "btn unknown-btn" + (state.unknowns[q.id] ? " active" : "");
    unknownBtn.disabled = locked;
    $("flag-btn").className = "btn" + (state.flags[q.id] ? " flagged" : "");
    $("flag-btn").innerHTML = svg(state.flags[q.id] ? "star" : "star_outline") + (state.flags[q.id] ? "見直し中" : "見直し");
    const vis = visibleIndices();
    const posInVis = vis.indexOf(state.current);
    $("prev-btn").disabled = posInVis <= 0;
    $("next-btn").innerHTML = (posInVis >= vis.length - 1 ? "採点して診断を見る" : "次へ") + svg("arrow_forward");
    renderAllMath($("screen-quiz"));
    saveState();
  }
  function choose(pos) {
    const q = currentQuestion();
    if (!q || state.locked[q.id]) return;
    if (q.type === "single") {
      setAnswer(q, pos);
      if (state.mode === "practice") state.locked[q.id] = true;
    } else if (q.type === "multiple") {
      const set = new Set(answerOf(q) ?? []);
      if (set.has(pos)) set.delete(pos);
      else set.add(pos);
      if (set.size) setAnswer(q, Array.from(set).sort((x, y) => x - y));
      else delete state.answers[q.id];
    } else {
      return;
    }
    delete state.unknowns[q.id];
    renderQuiz();
    if (state.locked[q.id]) focusFeedback();
    else focusOption(pos);
  }
  function moveItem(i, d) {
    const q = currentQuestion();
    if (!q || q.type !== "order" || state.locked[q.id]) return;
    const work = (state.orderWork[q.id] || shuffleOf(q).order).slice();
    const j = i + d;
    if (j < 0 || j >= work.length) return;
    [work[i], work[j]] = [work[j], work[i]];
    state.orderWork[q.id] = work;
    if (hasAnswer(q)) setAnswer(q, work.slice());
    renderQuiz();
    const row = $("options").querySelectorAll(".order-row")[j];
    (row?.querySelector(`.mv[data-d="${d}"]:not(:disabled)`) ?? row?.querySelector(".mv:not(:disabled)"))?.focus();
  }
  function confirmAnswer() {
    const q = currentQuestion();
    if (!q || state.locked[q.id]) return;
    if (q.type === "order") setAnswer(q, (state.orderWork[q.id] || shuffleOf(q).order).slice());
    if (!hasAnswer(q)) return;
    delete state.unknowns[q.id];
    if (state.mode === "practice") state.locked[q.id] = true;
    renderQuiz();
    if (state.locked[q.id]) focusFeedback();
    else $("next-btn").focus();
  }
  function markUnknown() {
    const q = currentQuestion();
    if (!q || state.locked[q.id]) return;
    if (state.unknowns[q.id]) {
      delete state.unknowns[q.id];
    } else {
      delete state.answers[q.id];
      state.unknowns[q.id] = true;
      if (state.mode === "practice") state.locked[q.id] = true;
    }
    renderQuiz();
    if (state.locked[q.id]) focusFeedback();
  }
  function toggleFlag() {
    const q = currentQuestion();
    if (!q) return;
    if (state.flags[q.id]) delete state.flags[q.id];
    else state.flags[q.id] = true;
    renderQuiz();
  }
  function move(delta) {
    const vis = visibleIndices();
    if (!vis.length) return;
    const pos = vis.indexOf(state.current);
    if (delta > 0 && pos >= vis.length - 1) {
      confirmFinish();
      return;
    }
    state.current = vis[Math.max(0, Math.min(vis.length - 1, (pos === -1 ? 0 : pos) + delta))];
    renderQuiz();
  }
  function confirmFinish() {
    const left = activeQuestions().filter((q) => statusOf(q) === "unanswered").length;
    if (left > 0 && !window.confirm(`未回答の問題が ${left} 問あります。このまま採点して診断結果を表示しますか？`)) return;
    finishQuiz();
  }

  // src/report.ts
  function buildMarkdownReport() {
    const r = evaluate();
    const L = [];
    L.push(`# 理解度診断レポート: ${RAW.title || "診断テスト"}`);
    if (RAW.source) L.push(`- 出典: ${RAW.source}`);
    L.push(`- 実施日時: ${(/* @__PURE__ */ new Date()).toLocaleString("ja-JP")}`);
    L.push(`- モード: ${state.mode === "diagnostic" ? "診断モード" : "練習モード"}`);
    L.push(`- 総合: **${r.correct}/${r.total}問（${r.pct}%）**（正解 ${r.correct} / 誤答 ${r.wrong} / 分からない・未回答 ${r.unknown + r.unanswered}）`);
    L.push("", "## 単元別の理解度");
    r.byTopic.forEach((t) => L.push(`- ${t.name}: ${t.correct}/${t.total} (${t.pct}%) ${topicBadge(t.pct)}`));
    L.push("", "## 認知レベル別の到達度");
    r.byLevel.forEach((l) => L.push(`- ${l.label}: ${l.correct}/${l.total} (${l.pct}%)`));
    L.push("", "## 検出された誤解（多い順）");
    if (!r.misconceptions.length) L.push("- なし");
    r.misconceptions.forEach((m) => {
      L.push(`- **${m.label}**（${m.count}問）${m.feedback ? ": " + m.feedback : ""}`);
      m.occurrences.forEach((o) => L.push(`  - Q${o.questionIndex}（${o.topicName}）${o.detail}${o.reviewHint ? ` ／ 復習: ${o.reviewHint}` : ""}`));
    });
    if (r.blanks.length) {
      L.push("", "## 分からなかった・未回答の問題");
      r.blanks.forEach((b) => L.push(`- Q${b.questionIndex}（${b.topicName} / ${b.levelLabel}・${b.statusLabel}）${b.reviewHint ? ": " + b.reviewHint : ""}`));
    }
    const wrong = r.items.filter((it) => it.outcome === "wrong");
    if (wrong.length) {
      L.push("", "## 誤答した問題の詳細");
      wrong.forEach((it) => {
        L.push("", `### Q${it.index}（${it.q.topicName} / ${LEVEL_LABEL[it.q.level]} / ${TYPE_LABEL[it.q.type]}）`, it.q.stem, "");
        L.push("- あなたの回答: " + answerParts(it.q).join(" ／ "));
        L.push("- 正解: " + correctParts(it.q).join(" ／ "));
      });
    }
    return L.join("\n");
  }
  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    setTimeout(() => t.classList.add("hidden"), 2400);
  }
  function copyMarkdownReport() {
    const md = buildMarkdownReport();
    const box = $("copy-fallback");
    const fallback = (msg) => {
      box.value = md;
      box.classList.remove("hidden");
      box.select();
      showToast(msg);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md).then(() => {
        box.classList.add("hidden");
        showToast("診断レポート（Markdown）をコピーしました");
      }).catch(() => fallback("自動でコピーできなかったため、下の欄に表示しました"));
    } else {
      fallback("下の欄からコピーしてください");
    }
  }
  function downloadJsonReport() {
    const r = evaluate();
    const payload = {
      title: RAW.title,
      source: RAW.source || null,
      completedAt: (/* @__PURE__ */ new Date()).toISOString(),
      mode: state.mode,
      elapsedSeconds: state.elapsed,
      summary: { total: r.total, correct: r.correct, wrong: r.wrong, unknown: r.unknown, unanswered: r.unanswered, percent: r.pct },
      byTopic: r.byTopic,
      byLevel: r.byLevel,
      misconceptions: r.misconceptions,
      blanks: r.blanks,
      answers: r.items.map((it) => ({
        questionId: it.q.id,
        type: it.q.type,
        topic: it.q.topicName,
        level: it.q.level,
        outcome: it.outcome,
        yourAnswer: answerParts(it.q),
        correctAnswer: correctParts(it.q),
        misconceptions: it.hits.map((h) => h.label)
      }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (RAW.title || "diagnostic").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 48) + "_result.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 1e3);
    showToast("結果JSONを保存しました");
  }

  // src/start-screen.ts
  function renderStartScreen() {
    $("start-title").textContent = RAW.title || "理解度診断テスト";
    const sub = [RAW.subtitle, RAW.source ? "出典: " + RAW.source : ""].filter(Boolean);
    $("start-sub").textContent = sub.join(" ／ ") || "単元別・難易度別の到達度と、つまずいている誤解を診断します。";
    const lvl = {};
    const typ = {};
    ALL_QUESTIONS.forEach((q) => {
      lvl[q.level] = (lvl[q.level] || 0) + 1;
      typ[q.type] = (typ[q.type] || 0) + 1;
    });
    const pills = [
      `<span class="pill">全 <b>${ALL_QUESTIONS.length}</b> 問</span>`,
      `<span class="pill"><b>${RAW.topics.length}</b> 単元</span>`,
      `<span class="pill">習得目安 <b>${PASSING}%</b></span>`
    ];
    LEVEL_ORDER.forEach((l) => {
      if (lvl[l]) pills.push(`<span class="pill">${LEVEL_LABEL[l]} <b>${lvl[l]}</b></span>`);
    });
    Object.keys(TYPE_LABEL).forEach((t) => {
      if (typ[t]) pills.push(`<span class="pill">${TYPE_LABEL[t]} <b>${typ[t]}</b></span>`);
    });
    $("start-meta").innerHTML = pills.join("");
    $("start-topics").innerHTML = RAW.topics.map((t) => {
      const obj = t.objective ? `<div class="t-meta">${escHtml(t.objective)}</div>` : "";
      return `<div class="topic-item"><div class="t-name">${escHtml(t.name)}（${t.questions.length}問）</div>${obj}</div>`;
    }).join("");
    const saved = loadState();
    $("resume-btn").classList.toggle("hidden", !(saved && saved.started && !saved.finished));
  }

  // src/theme.ts
  var THEME_KEY = "diagnostic-quiz-theme";
  var isDark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
  function applyTheme(theme) {
    if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
    document.querySelectorAll(".theme-btn").forEach((b) => {
      b.innerHTML = svg(isDark() ? "light_mode" : "dark_mode");
    });
  }
  function initTheme() {
    try {
      applyTheme(localStorage.getItem(THEME_KEY));
    } catch {
      applyTheme(null);
    }
    document.querySelectorAll(".theme-btn").forEach((b) => {
      b.onclick = () => {
        const next = isDark() ? "light" : "dark";
        applyTheme(next);
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {
        }
      };
    });
  }

  // src/main.ts
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("sel"));
      btn.classList.add("sel");
      state.mode = btn.dataset.mode || "diagnostic";
      $("start-btn").innerHTML = (state.mode === "diagnostic" ? "診断モード" : "練習モード") + "で開始" + svg("arrow_forward");
    };
  });
  $("start-btn").onclick = () => startNewSession(null);
  $("resume-btn").onclick = resumeSession;
  $("prev-btn").onclick = () => move(-1);
  $("next-btn").onclick = () => move(1);
  $("unknown-btn").onclick = markUnknown;
  $("flag-btn").onclick = toggleFlag;
  $("finish-top-btn").onclick = confirmFinish;
  $("copy-md-btn").onclick = copyMarkdownReport;
  $("export-json-btn").onclick = downloadJsonReport;
  $("retry-weak-btn").onclick = () => {
    const ids = evaluate().items.filter((it) => it.outcome !== "correct").map((it) => it.q.id);
    if (ids.length) startNewSession(ids);
  };
  $("retry-all-btn").onclick = () => startNewSession(null);
  $("back-start-btn").onclick = () => {
    stopTimer();
    clearSaved();
    renderStartScreen();
    showScreen("start");
  };
  document.querySelectorAll("[data-icon]").forEach((el) => {
    if (isIconName(el.dataset.icon)) el.insertAdjacentHTML("afterbegin", svg(el.dataset.icon));
  });
  $("start-btn").insertAdjacentHTML("beforeend", svg("arrow_forward"));
  initTheme();
  initDrawer();
  document.addEventListener("keydown", (e) => {
    if ($("screen-quiz").classList.contains("hidden") || isDrawerOpen()) return;
    const target = e.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    const q = currentQuestion();
    if (!q) return;
    if (e.key >= "1" && e.key <= "6" && (q.type === "single" || q.type === "multiple")) {
      const pos = Number(e.key) - 1;
      if (pos < q.options.length) choose(pos);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      move(-1);
    } else if (e.key.toLowerCase() === "s") markUnknown();
    else if (e.key.toLowerCase() === "f") toggleFlag();
  });
  window.__quizDebug = {
    getState: () => state,
    evaluate: () => evaluate(),
    report: () => buildMarkdownReport(),
    autoplay(strategy) {
      if (!state.started) startNewSession(null);
      activeQuestions().forEach((q, i) => {
        const s = strategy === "mixed" ? ["correct", "wrong", "unknown"][i % 3] : strategy;
        const sh = shuffleOf(q);
        delete state.answers[q.id];
        delete state.unknowns[q.id];
        if (s === "unknown") {
          state.unknowns[q.id] = true;
          return;
        }
        const ok = s === "correct";
        if (q.type === "single") {
          const correctPos = sh.correctPos ?? 0;
          setAnswer(q, ok ? correctPos : (correctPos + 1) % q.options.length);
        } else if (q.type === "multiple") {
          setAnswer(q, sh.order.map((o, p) => q.options[o].correct === ok ? p : -1).filter((p) => p >= 0));
        } else if (q.type === "order") {
          setAnswer(q, ok ? q.items.map((_, k) => k) : q.items.map((_, k) => q.items.length - 1 - k));
        } else {
          setAnswer(q, ok ? q.answers[0] : q.traps?.[0]?.answers[0] || "（でたらめな回答）");
        }
      });
      finishQuiz();
      const r = evaluate();
      return { total: r.total, correct: r.correct, wrong: r.wrong, unknown: r.unknown, unanswered: r.unanswered, misconceptions: r.misconceptions.length };
    }
  };
  renderStartScreen();
  showScreen("start");
})();
