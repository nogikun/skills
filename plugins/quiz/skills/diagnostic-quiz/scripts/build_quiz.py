#!/usr/bin/env python3
"""Build a self-contained, offline single-file HTML diagnostic quiz from quiz.json.

Usage:
    python build_quiz.py path/to/quiz.json path/to/output.html

Validates first and refuses to build on ERRORs. The app script (assets/quiz.js, generated from
dev/quiz-ui/src/*.ts) is inlined. When the quiz contains $...$ math, KaTeX (JS, CSS and woff2
fonts) is inlined too, so the page renders without network.
"""
from __future__ import annotations

import argparse
import base64
import html
import json
import re
import sys
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SKILL_DIR / "scripts"))
from validate_quiz import validate_data  # noqa: E402

TEMPLATE = SKILL_DIR / "assets" / "template.html"
KATEX_DIR = SKILL_DIR / "assets" / "vendor" / "katex"
APP_JS = SKILL_DIR / "assets" / "quiz.js"
PLACEHOLDERS = ("__QUIZ_DATA_JSON__", "__QUIZ_PAGE_TITLE__", "<!--__KATEX__-->", "<!--__QUIZ_APP_JS__-->")


def safe_json_for_script(data: object) -> str:
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return raw.replace("</", "<\\/").replace("<!--", "<\\!--").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def inline_script(js: str) -> str:
    """Wrap JS in <script> so the HTML parser cannot end the element early."""
    if "<!--" in js:
        # `<!--` inside a script switches the parser into escaped mode; no rewrite is safe in every JS context.
        raise ValueError("インライン化する JS に `<!--` が含まれています。")
    # `<\/script` means the same as `</script` inside JS strings, regexes and comments.
    return "<script>" + re.sub(r"</(script)", r"<\\/\1", js, flags=re.IGNORECASE) + "</script>"


def katex_inline() -> str:
    css = (KATEX_DIR / "katex.min.css").read_text(encoding="utf-8")

    # Keep only the woff2 source of each @font-face and inline it; every current browser reads woff2.
    def font_src(m: re.Match) -> str:
        font = KATEX_DIR / m.group(1)
        b64 = base64.b64encode(font.read_bytes()).decode("ascii")
        return f'src:url(data:font/woff2;base64,{b64}) format("woff2")}}'

    css = re.sub(r'src:url\((fonts/[^)]+\.woff2)\) format\("woff2"\)[^}]*\}', font_src, css)
    if "url(fonts/" in css:
        raise RuntimeError("katex.min.css に埋め込めなかったフォント参照が残っています。")
    return f"<style>{css}</style>\n" + inline_script((KATEX_DIR / "katex.min.js").read_text(encoding="utf-8"))


def build_html(quiz_path: Path, out_path: Path) -> int:
    if not quiz_path.is_file():
        print(f"ERROR: 入力 JSON が見つかりません: {quiz_path}", file=sys.stderr)
        return 2
    try:
        data = json.loads(quiz_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"ERROR: JSON 構文エラー: {exc}", file=sys.stderr)
        return 1
    errors, warns, stats = validate_data(data)
    for w in warns:
        print(f"WARN  {w}")
    if errors:
        for e in errors:
            print(f"ERROR {e}", file=sys.stderr)
        print(f"検証エラーが {len(errors)} 件あるため、ビルドを中止しました。", file=sys.stderr)
        return 1

    if not APP_JS.is_file():
        print(f"ERROR: {APP_JS} がありません（開発者は `task build:ui` で生成する）。", file=sys.stderr)
        return 2
    tpl = TEMPLATE.read_text(encoding="utf-8")
    for ph in PLACEHOLDERS:
        if ph not in tpl:
            print(f"ERROR: template.html にプレースホルダー {ph} がありません。", file=sys.stderr)
            return 2
    title = html.escape(str(data.get("title") or "理解度診断テスト"), quote=True)
    rendered = (
        tpl.replace("__QUIZ_PAGE_TITLE__", title)
        .replace("<!--__KATEX__-->", katex_inline() if stats["has_math"] else "")
        .replace("<!--__QUIZ_APP_JS__-->", inline_script(APP_JS.read_text(encoding="utf-8")))
        .replace("__QUIZ_DATA_JSON__", safe_json_for_script(data))
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(rendered, encoding="utf-8", newline="\n")
    size = len(rendered.encode("utf-8"))
    print(f"Built: {out_path} ({stats['topics']} 単元, {stats['questions']} 問, {size:,} bytes,"
          f" KaTeX {'埋め込み' if stats['has_math'] else 'なし'})")
    return 0


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    p = argparse.ArgumentParser(description="Build an offline single-file diagnostic HTML quiz.")
    p.add_argument("quiz_json", type=Path)
    p.add_argument("output_html", type=Path)
    a = p.parse_args(argv[1:])
    return build_html(a.quiz_json, a.output_html)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
