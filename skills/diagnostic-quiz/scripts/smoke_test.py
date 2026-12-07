#!/usr/bin/env python3
"""Open a built quiz in headless Chromium with the network blocked, play it three ways, and check the result.

Usage (Playwright is not a dependency of the skill, so pull it in on the fly):
    uv run --with playwright python smoke_test.py path/to/quiz.html
    # first time only: uv run --with playwright playwright install chromium

Checks: no console/page errors, no network requests, every question renders, KaTeX renders
when the quiz has math, and grading is right for all-correct / all-wrong / mixed play.
Exit code: 0 pass, 1 fail, 2 Playwright not available.
"""
from __future__ import annotations

import sys
from pathlib import Path


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("SKIP: playwright がありません。uv run --with playwright python smoke_test.py <html> で実行してください。")
        return 2

    path = Path(argv[1]).resolve()
    problems: list[str] = []
    with sync_playwright() as p:
        browser = None
        # Playwright's own Chromium first; otherwise an installed Edge/Chrome so no download is needed.
        for channel in (None, "msedge", "chrome"):
            try:
                browser = p.chromium.launch(channel=channel) if channel else p.chromium.launch()
                break
            except Exception as exc:  # noqa: BLE001 - try the next browser
                last = exc
        if browser is None:
            print(f"SKIP: 使えるブラウザがありません（{str(last).splitlines()[0]}）。"
                  "uv run --with playwright playwright install chromium を実行してください。")
            return 2
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("console", lambda m: m.type == "error" and problems.append(f"console error: {m.text}"))
        page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith("file:") else
                   (problems.append(f"network request: {r.request.url}"), r.abort()))
        page.goto(path.as_uri())

        has_math = page.evaluate("!!window.katex")
        total = page.evaluate("JSON.parse(document.getElementById('quiz-data').textContent).topics"
                              ".reduce((n, t) => n + t.questions.length, 0)")

        # Walk every question in diagnostic mode so each one is rendered at least once.
        page.click("#start-btn")
        for i in range(total):
            if not page.inner_text("#stem").strip():
                problems.append(f"Q{i + 1}: 問題文が空です")
            if page.locator("#options > *").count() == 0:
                problems.append(f"Q{i + 1}: 回答欄がありません")
            if i < total - 1:
                page.click("#next-btn")
        rendered_math = page.evaluate("document.querySelectorAll('.katex').length")

        expectations = {"correct": lambda r: r["correct"] == total and r["misconceptions"] == 0,
                        "wrong": lambda r: r["wrong"] == total and r["misconceptions"] > 0,
                        "mixed": lambda r: r["unanswered"] == 0 and r["correct"] + r["wrong"] + r["unknown"] == total}
        results = {}
        for strategy, ok in expectations.items():
            page.evaluate("localStorage.clear()")
            page.reload()
            r = page.evaluate(f"window.__quizDebug.autoplay({strategy!r})")
            results[strategy] = r
            if not ok(r):
                problems.append(f"autoplay({strategy}) の採点が想定外: {r}")
            if not page.is_visible("#screen-results") or "理解度診断レポート" not in page.inner_text("#screen-results"):
                problems.append(f"autoplay({strategy}) で結果画面が表示されません")
        # The review list on the results screen shows stems, answers and explanations, so math
        # that only appears in explanations is counted here.
        rendered_math = max(rendered_math, page.evaluate("document.querySelectorAll('.katex').length"))
        report = page.evaluate("window.__quizDebug.report()")
        if "検出された誤解" not in report:
            problems.append("Markdown レポートに「検出された誤解」がありません")
        browser.close()

    print(f"Smoke test: {path.name}")
    print(f"  問題 {total} 問 / KaTeX {'あり' if has_math else 'なし'}（描画 {rendered_math} 箇所）")
    for k, r in results.items():
        print(f"  autoplay {k}: 正解 {r['correct']} 誤答 {r['wrong']} 分からない {r['unknown']} / 誤解 {r['misconceptions']} 種類")
    if has_math and rendered_math == 0:
        problems.append("KaTeX が読み込まれているのに数式が1つも描画されていません")
    for msg in problems:
        print(f"  FAIL  {msg}")
    print("  => " + ("PASS" if not problems else f"{len(problems)} problem(s)"))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
