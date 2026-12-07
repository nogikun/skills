"""python -m unittest discover -s tests   (run from the skill directory; stdlib only)"""
import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SKILL / "scripts"))
from build_quiz import TEMPLATE, build_html, inline_script  # noqa: E402
from validate_quiz import normalize_answer, validate_data  # noqa: E402

EXAMPLE = json.loads((SKILL / "assets" / "example-quiz.json").read_text(encoding="utf-8"))


def q(data, qid):
    return next(x for t in data["topics"] for x in t["questions"] if x["id"] == qid)


def errors_after(mutate):
    data = copy.deepcopy(EXAMPLE)
    mutate(data)
    return validate_data(data)[0]


class ValidateTest(unittest.TestCase):
    def test_example_is_clean(self):
        errors, warns, stats = validate_data(EXAMPLE)
        self.assertEqual(errors, [])
        self.assertEqual(warns, [])
        self.assertTrue(stats["has_math"])
        self.assertEqual(stats["types"], {"single": 3, "multiple": 1, "order": 1, "short": 1})

    def test_single_needs_exactly_one_correct(self):
        self.assertTrue(errors_after(lambda d: q(d, "git-1")["options"][1].update(correct=True)))

    def test_wrong_option_needs_misconception(self):
        self.assertTrue(errors_after(lambda d: q(d, "git-1")["options"][1].pop("misconception")))

    def test_multiple_correct_option_needs_misconception_for_misses(self):
        self.assertTrue(errors_after(lambda d: q(d, "git-2")["options"][0].pop("misconception")))

    def test_order_trap_must_describe_a_wrong_order(self):
        self.assertTrue(errors_after(lambda d: q(d, "git-3")["traps"][0].update(first=0, then=2)))

    def test_order_needs_traps(self):
        self.assertTrue(errors_after(lambda d: q(d, "git-3").pop("traps")))

    def test_short_trap_cannot_be_a_correct_answer(self):
        self.assertTrue(errors_after(lambda d: q(d, "prob-1")["traps"][0]["answers"].append("０．３")))

    def test_single_backslash_latex_is_caught(self):
        self.assertTrue(errors_after(lambda d: q(d, "prob-3").update(stem="$\frac{a}{b}$ はどれか")))
        self.assertTrue(errors_after(lambda d: q(d, "prob-3").update(stem="$f: A \to B$ はどれか")))
        self.assertTrue(errors_after(lambda d: q(d, "prob-3").update(stem="$a \neq b$ はどれか")))

    def test_review_hint_is_required(self):
        self.assertTrue(errors_after(lambda d: q(d, "git-1").pop("reviewHint")))

    def test_code_is_not_an_absolute_word(self):
        data = copy.deepcopy(EXAMPLE)
        q(data, "git-1")["options"][1]["text"] = "`None` を返し、`git log --all` にも出ない"
        self.assertEqual(validate_data(data)[1], [])
        q(data, "git-1")["options"][1]["text"] = "常に `None` を返す"
        self.assertTrue(validate_data(data)[1])

    def test_normalize_answer(self):
        self.assertEqual(normalize_answer(" ０．３。"), "0.3")
        self.assertEqual(normalize_answer("Git  Switch"), "git switch")


class BuildTest(unittest.TestCase):
    def build(self, data):
        with tempfile.TemporaryDirectory() as tmp:
            src, out = Path(tmp) / "q.json", Path(tmp) / "q.html"
            src.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            self.assertEqual(build_html(src, out), 0)
            return out.read_text(encoding="utf-8")

    def test_math_quiz_is_offline(self):
        page = self.build(EXAMPLE)
        self.assertIn("data:font/woff2;base64,", page)
        self.assertNotIn("url(fonts/", page)
        self.assertNotIn("cdn.jsdelivr", page)
        self.assertNotIn("__QUIZ_", page)

    def test_no_math_no_katex(self):
        data = copy.deepcopy(EXAMPLE)
        data["topics"] = data["topics"][:1]
        page = self.build(data)
        self.assertNotIn("katex.min", page)
        self.assertNotIn("data:font/woff2", page)

    def test_script_close_tag_in_data_is_escaped(self):
        data = copy.deepcopy(EXAMPLE)
        q(data, "git-1")["stem"] = "`</script><b>x</b>` はどれか"
        page = self.build(data)
        self.assertEqual(page.count("</script>"), page.count("<script"))

    def test_app_script_is_inlined(self):
        page = self.build(EXAMPLE)
        self.assertIn("GENERATED FILE - DO NOT EDIT", page)
        self.assertIn("window.__quizDebug", page)
        self.assertNotIn("<!--__", page)

    def test_template_has_no_app_code(self):
        # The app lives in dev/quiz-ui/src/*.ts -> assets/quiz.js; editing template.html JS would be lost.
        self.assertNotIn("__quizDebug", TEMPLATE.read_text(encoding="utf-8"))

    def test_inline_script_escapes_close_tag(self):
        html_ = inline_script('const s = "</SCRIPT><b>x</b>";')
        self.assertEqual(html_.lower().count("</script"), 1)
        self.assertTrue(html_.endswith("</script>"))
        with self.assertRaises(ValueError):
            inline_script('const s = "<!--";')


if __name__ == "__main__":
    unittest.main()
