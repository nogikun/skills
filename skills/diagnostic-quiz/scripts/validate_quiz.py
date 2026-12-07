#!/usr/bin/env python3
"""Check a diagnostic-quiz JSON file for structural errors and weak diagnostic design.

Usage:
    python validate_quiz.py path/to/quiz.json

ERROR = the quiz is broken or cannot diagnose anything; fix before building.
WARN  = probably weakens the diagnosis; read it and fix it or consciously accept it.

Exit code: 0 no ERRORs, 1 ERRORs found, 2 usage / file error.
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

LEVELS = ("remember", "understand", "apply", "analyze")
LEVEL_JA = {"remember": "知識", "understand": "理解", "apply": "適用", "analyze": "分析"}
TYPES = ("single", "multiple", "order", "short")
TYPE_JA = {"single": "1つ選ぶ", "multiple": "すべて選ぶ", "order": "並べ替え", "short": "記述"}

# Checked on text with code removed, case-sensitive: `None`, `--all` or `git log --all` are code, not hints.
ABSOLUTE = re.compile(
    r"(常に|絶対に|すべて(?:の)?|一切|決して|必ず|のみ(?=[。、\s]|$))"
    r"|\b(always|never|all|none|only|every)\b"
)
ALL_OF_ABOVE = re.compile(
    r"(上記(?:の)?すべて|すべて当てはまる|どれも当てはまらない|該当(?:するものは)?なし"
    r"|\b(?:all|none)\s+of\s+the\s+above\b)",
    re.IGNORECASE,
)
# Same patterns, applied in the same order (code first), as renderRich() in assets/template.html.
CODE = re.compile(r"```[a-zA-Z0-9_+-]*\n[\s\S]*?```|`[^`\n]+`")
INLINE_MATH = re.compile(r"\$(?!\s)([^$\n]+?)(?<!\s)\$")
BLOCK_MATH = re.compile(r"\$\$([\s\S]+?)\$\$")
# A LaTeX command written with ONE backslash in JSON turns into a control character:
# "\frac" -> form feed, "\beta" -> backspace, "\to" -> tab, "\right" -> CR, "\neq" -> newline.
BROKEN_ESCAPE = re.compile(r"[\x08\x0c]")
MATH_SPAN = re.compile(r"\$\$[\s\S]+?\$\$|(?<!\$)\$(?!\$)[^$]+?\$")
SWALLOWED_N = re.compile(r"\n(?:eq|abla|u|ot|otin|i|e|ewline)\b")


def has_math(value: str) -> bool:
    plain = CODE.sub(" ", value)
    return bool(BLOCK_MATH.search(plain) or INLINE_MATH.search(plain))

ALLOWED = {
    "root": {"title", "subtitle", "source", "passingScore", "topics"},
    "topic": {"id", "name", "objective", "questions"},
    "question": {"id", "type", "level", "stem", "explanation", "reviewHint",
                 "options", "items", "traps", "answers", "placeholder"},
    "option": {"text", "correct", "misconception", "feedback"},
    "order_trap": {"first", "then", "misconception", "feedback"},
    "short_trap": {"answers", "misconception", "feedback"},
}


def normalize_answer(s: str) -> str:
    """Must match norm() in assets/template.html."""
    s = unicodedata.normalize("NFKC", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"[。.]$", "", s).strip()
    return s.lower()


def iter_strings(obj: Any):
    if isinstance(obj, str):
        yield obj
    elif isinstance(obj, dict):
        for v in obj.values():
            yield from iter_strings(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from iter_strings(v)


def _text(val: Any) -> bool:
    return isinstance(val, str) and bool(val.strip())


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warns: list[str] = []

    def error(self, msg: str) -> None:
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warns.append(msg)

    def unknown_keys(self, obj: dict, kind: str, tag: str) -> None:
        extra = set(obj) - ALLOWED[kind]
        if extra:
            self.warn(f"{tag} 未知のキーがあります（無視されます）: {sorted(extra)}")


def check_text_field(rep: Report, tag: str, name: str, value: Any) -> None:
    if not isinstance(value, str):
        return
    hint = "JSON の中では LaTeX のバックスラッシュを2つ重ねてください（例: \"\\\\frac\", \"\\\\to\"）。"
    if BROKEN_ESCAPE.search(value):
        rep.error(f"{tag} {name} に制御文字があります。{hint}")
    plain = CODE.sub(" ", value)
    for m in MATH_SPAN.finditer(plain):
        if re.search(r"[\t\r]", m.group(0)) or SWALLOWED_N.search(m.group(0)):
            rep.error(f"{tag} {name} の数式 {m.group(0)!r} が壊れています。{hint}")


def check_choice(rep: Report, q: dict, qtag: str, multi: bool) -> None:
    options = q.get("options")
    lo, hi = (4, 6) if multi else (3, 5)
    if not isinstance(options, list) or not (lo <= len(options) <= hi):
        rep.error(f"{qtag} options は {lo}〜{hi} 件の配列が必要です。")
        return
    if not multi and len(options) != 4:
        rep.warn(f"{qtag} 選択肢が {len(options)} 件です（原則4択）。")

    seen: set[str] = set()
    correct_lens: list[int] = []
    wrong_lens: list[int] = []
    for i, opt in enumerate(options, start=1):
        otag = f"{qtag} option[{i}]"
        if not isinstance(opt, dict):
            rep.error(f"{otag} がオブジェクトではありません。")
            continue
        rep.unknown_keys(opt, "option", otag)
        text = opt.get("text")
        if not _text(text):
            rep.error(f"{otag} text が空です。")
            continue
        check_text_field(rep, otag, "text", text)
        key = normalize_answer(text)
        if key in seen:
            rep.error(f"{otag} 同じ内容の選択肢があります: {text!r}")
        seen.add(key)
        correct = opt.get("correct")
        if not isinstance(correct, bool):
            rep.error(f"{otag} correct は true/false で指定してください。")
            continue
        (correct_lens if correct else wrong_lens).append(len(text.strip()))
        # single: a wrong option reveals a misconception when chosen.
        # multiple: every option reveals one when answered wrongly (picked if wrong, skipped if right).
        if multi or not correct:
            for f in ("misconception", "feedback"):
                if not _text(opt.get(f)):
                    what = "誤答" if not correct else "正解（選び漏れたとき用）"
                    rep.error(f"{otag} {what}の選択肢に {f} がありません。")
        check_text_field(rep, otag, "feedback", opt.get("feedback"))
        if ALL_OF_ABOVE.search(text):
            rep.warn(f"{otag} 「上記すべて／該当なし」系の選択肢は診断に使えません: {text!r}")
        if ABSOLUTE.search(CODE.sub(" ", text)):
            rep.warn(f"{otag} 極端な語（常に・必ず・のみ等）は正誤のヒントになりやすい: {text!r}")

    if multi:
        if not correct_lens or not wrong_lens:
            rep.error(f"{qtag} multiple には正解と誤答の両方が必要です（正解 {len(correct_lens)} 件）。")
        elif len(correct_lens) == 1:
            rep.warn(f"{qtag} multiple なのに正解が1つだけです。意図的でなければ single にしてください。")
    else:
        if len(correct_lens) != 1:
            rep.error(f"{qtag} single の正解（correct: true）はちょうど1つ必要です（{len(correct_lens)} 件）。")
        elif wrong_lens:
            avg = sum(wrong_lens) / len(wrong_lens)
            if correct_lens[0] > avg * 1.6 and correct_lens[0] - avg > 20:
                rep.warn(f"{qtag} 正解だけ長すぎます（正解 {correct_lens[0]} 字、誤答平均 {avg:.0f} 字）。"
                         "長さで正解が分かってしまいます。")


def check_order(rep: Report, q: dict, qtag: str) -> None:
    items = q.get("items")
    if not isinstance(items, list) or not (3 <= len(items) <= 7) or not all(_text(x) for x in items):
        rep.error(f"{qtag} order の items は空でない文字列を3〜7件、正しい順に並べてください。")
        return
    if len({normalize_answer(x) for x in items}) != len(items):
        rep.error(f"{qtag} items に同じ内容の要素があります。")
    for i, x in enumerate(items):
        check_text_field(rep, qtag, f"items[{i}]", x)
    traps = q.get("traps")
    if not isinstance(traps, list) or not traps:
        rep.error(f"{qtag} order には traps（よくある並べ間違いと誤解）が1件以上必要です。"
                  "無いと、間違えても何を誤解したか分かりません。")
        return
    for k, t in enumerate(traps, start=1):
        ttag = f"{qtag} traps[{k}]"
        if not isinstance(t, dict):
            rep.error(f"{ttag} がオブジェクトではありません。")
            continue
        rep.unknown_keys(t, "order_trap", ttag)
        first, then = t.get("first"), t.get("then")
        valid = all(isinstance(v, int) and not isinstance(v, bool) and 0 <= v < len(items) for v in (first, then))
        if not valid:
            rep.error(f"{ttag} first / then は items の添字（0〜{len(items) - 1}）で指定してください。")
        elif first <= then:
            rep.error(f"{ttag} first={first} を then={then} より先に置くのは正しい順序です。"
                      "trap には「後に来るべき要素（大きい添字）を先に置く」間違いを書きます。")
        for f in ("misconception", "feedback"):
            if not _text(t.get(f)):
                rep.error(f"{ttag} {f} がありません。")


def check_short(rep: Report, q: dict, qtag: str) -> None:
    answers = q.get("answers")
    if not isinstance(answers, list) or not answers or not all(_text(a) for a in answers):
        rep.error(f"{qtag} short の answers に正解として受け付ける文字列を1件以上書いてください。")
        return
    accepted = {normalize_answer(a) for a in answers}
    if any(len(a) > 40 for a in accepted):
        rep.warn(f"{qtag} 正解が長すぎます。記述は完全一致で採点するので、語句や数値で答えられる問いにしてください。")
    traps = q.get("traps")
    if not traps:
        rep.warn(f"{qtag} short に traps（よくある誤答と誤解）がありません。誤答がすべて「未分類」になります。")
        return
    if not isinstance(traps, list):
        rep.error(f"{qtag} traps は配列にしてください。")
        return
    for k, t in enumerate(traps, start=1):
        ttag = f"{qtag} traps[{k}]"
        if not isinstance(t, dict):
            rep.error(f"{ttag} がオブジェクトではありません。")
            continue
        rep.unknown_keys(t, "short_trap", ttag)
        tans = t.get("answers")
        if not isinstance(tans, list) or not tans or not all(_text(a) for a in tans):
            rep.error(f"{ttag} answers（この誤解のときに出る回答）を1件以上書いてください。")
        else:
            overlap = accepted & {normalize_answer(a) for a in tans}
            if overlap:
                rep.error(f"{ttag} 正解と同じ回答が誤答に入っています: {sorted(overlap)}")
        for f in ("misconception", "feedback"):
            if not _text(t.get(f)):
                rep.error(f"{ttag} {f} がありません。")


def validate_data(data: Any) -> tuple[list[str], list[str], dict[str, Any]]:
    rep = Report()
    stats: dict[str, Any] = {"topics": 0, "questions": 0,
                             "levels": dict.fromkeys(LEVELS, 0), "types": dict.fromkeys(TYPES, 0),
                             "misconceptions": 0, "has_math": False}
    if not isinstance(data, dict):
        rep.error("ルートは JSON オブジェクトにしてください。")
        return rep.errors, rep.warns, stats
    rep.unknown_keys(data, "root", "[root]")
    if not _text(data.get("title")):
        rep.error("title（テスト名）が必要です。")
    ps = data.get("passingScore", 80)
    if not isinstance(ps, int) or isinstance(ps, bool) or not 1 <= ps <= 100:
        rep.error(f"passingScore は 1〜100 の整数にしてください: {ps!r}")
    topics = data.get("topics")
    if not isinstance(topics, list) or not topics:
        rep.error("topics（単元）を1件以上書いてください。")
        return rep.errors, rep.warns, stats

    topic_ids: set[str] = set()
    q_ids: set[str] = set()
    labels: set[str] = set()
    per_topic: list[tuple[str, int]] = []
    stats["topics"] = len(topics)
    for t_i, topic in enumerate(topics, start=1):
        if not isinstance(topic, dict):
            rep.error(f"topics[{t_i}] がオブジェクトではありません。")
            continue
        tname = topic.get("name") if _text(topic.get("name")) else f"topics[{t_i}]"
        rep.unknown_keys(topic, "topic", f"[{tname}]")
        tid = topic.get("id")
        if not _text(tid):
            rep.error(f"[{tname}] id が必要です。")
        elif tid in topic_ids:
            rep.error(f"[{tname}] 単元 id '{tid}' が重複しています。")
        else:
            topic_ids.add(tid)
        if not _text(topic.get("name")):
            rep.error(f"[{tname}] name（単元名）が必要です。")
        questions = topic.get("questions")
        if not isinstance(questions, list) or not questions:
            rep.error(f"[{tname}] questions を1件以上書いてください。")
            continue
        per_topic.append((tname, len(questions)))

        for q_i, q in enumerate(questions, start=1):
            if not isinstance(q, dict):
                rep.error(f"[{tname} #{q_i}] 問題がオブジェクトではありません。")
                continue
            qid = q.get("id")
            qtag = f"[{tname} / {qid or f'#{q_i}'}]"
            rep.unknown_keys(q, "question", qtag)
            if not _text(qid):
                rep.error(f"{qtag} id が必要です。")
            elif qid in q_ids:
                rep.error(f"{qtag} 問題 id '{qid}' が重複しています。")
            else:
                q_ids.add(qid)
            qtype = q.get("type", "single")
            if qtype not in TYPES:
                rep.error(f"{qtag} type は {TYPES} のどれかにしてください: {qtype!r}")
                continue
            stats["types"][qtype] += 1
            level = q.get("level")
            if level not in LEVELS:
                rep.error(f"{qtag} level は {LEVELS} のどれかにしてください: {level!r}")
            else:
                stats["levels"][level] += 1
            for f, label in (("stem", "問題文"), ("explanation", "解説"), ("reviewHint", "復習ポイント")):
                if not _text(q.get(f)):
                    rep.error(f"{qtag} {f}（{label}）が必要です。")
                check_text_field(rep, qtag, f, q.get(f))

            if qtype in ("single", "multiple"):
                check_choice(rep, q, qtag, multi=qtype == "multiple")
                labels |= {o.get("misconception") for o in q.get("options") or [] if isinstance(o, dict) and _text(o.get("misconception"))}
            elif qtype == "order":
                check_order(rep, q, qtag)
                labels |= {t.get("misconception") for t in q.get("traps") or [] if isinstance(t, dict) and _text(t.get("misconception"))}
            else:
                check_short(rep, q, qtag)
                labels |= {t.get("misconception") for t in q.get("traps") or [] if isinstance(t, dict) and _text(t.get("misconception"))}
            stats["questions"] += 1

    stats["misconceptions"] = len(labels)
    stats["has_math"] = any(has_math(s) for s in iter_strings(data))

    total = stats["questions"]
    if total:
        rem = stats["levels"]["remember"]
        if rem == total:
            rep.error("全問が remember（知識）です。用語を知っているだけで解けるテストは理解度を診断できません。")
        elif rem / total > 0.4:
            rep.warn(f"remember（知識）が {rem}/{total} 問です（目安 30% 以下）。")
        if total >= 4 and stats["levels"]["apply"] + stats["levels"]["analyze"] == 0:
            rep.warn("apply / analyze の問題がありません。当てはめや判断ができるかを測れません。")
        if total >= 4:
            for name, n in per_topic:
                if n < 2:
                    rep.warn(f"単元「{name}」が {n} 問だけです。1問では偶然と弱点を区別できません（2問以上推奨）。")
    return rep.errors, rep.warns, stats


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(argv) != 2:
        print("Usage: python validate_quiz.py path/to/quiz.json", file=sys.stderr)
        return 2
    path = Path(argv[1])
    if not path.is_file():
        print(f"ERROR: ファイルが見つかりません: {path}", file=sys.stderr)
        return 2
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"ERROR: JSON 構文エラー: {exc}", file=sys.stderr)
        return 1
    errors, warns, s = validate_data(data)
    print(f"Validated: {path}")
    print(f"  単元 {s['topics']} / 問題 {s['questions']} / 誤解ラベル {s['misconceptions']} 種類"
          f" / 数式 {'あり' if s['has_math'] else 'なし'}")
    print("  認知レベル: " + " / ".join(f"{LEVEL_JA[k]} {v}" for k, v in s["levels"].items()))
    print("  形式: " + " / ".join(f"{TYPE_JA[k]} {v}" for k, v in s["types"].items() if v))
    for w in warns:
        print(f"  WARN  {w}")
    for e in errors:
        print(f"  ERROR {e}")
    print(f"  => {len(errors)} error(s), {len(warns)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
