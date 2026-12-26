#!/usr/bin/env python3
"""Unit tests for Study Workbench core Python pipeline, extraction & security guards.

Run with:
  python -m unittest discover -s pipeline/tests -p "*_unit.py" -v
"""
from __future__ import annotations

import stat
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "adapters"))
sys.path.insert(0, str(ROOT / "study-video-studio" / "engine" / "scripts"))

import paths
import receive_zip
import concept_cards
import doc_extract
import gsv_text_guard


class PathsTests(unittest.TestCase):
    def test_portable_roots_resolve_inside_repo(self):
        self.assertEqual(paths.WORKBENCH_ROOT, ROOT.resolve())
        self.assertEqual(paths.VAULT_ROOT, (ROOT / "study-vault").resolve())
        self.assertEqual(paths.STUDIO_ROOT, (ROOT / "study-video-studio").resolve())


class ReceiveZipSecurityTests(unittest.TestCase):
    def test_valid_zip_extracts_cleanly(self):
        with tempfile.TemporaryDirectory() as tmp:
            zpath = Path(tmp) / "ok.zip"
            out = Path(tmp) / "dest"
            with zipfile.ZipFile(zpath, "w") as zf:
                zf.writestr("study-vault/01_Courses/demo/L01.md", "# Demo\n")
                zf.writestr("__MACOSX/._L01.md", "ignore")
            receive_zip.safe_extract(zpath, out)
            self.assertEqual(
                (out / "study-vault/01_Courses/demo/L01.md").read_text(encoding="utf-8"),
                "# Demo\n",
            )
            self.assertFalse((out / "__MACOSX").exists())

    def test_zip_slip_parent_traversal_rejected_atomically(self):
        with tempfile.TemporaryDirectory() as tmp:
            zpath = Path(tmp) / "slip.zip"
            out = Path(tmp) / "dest"
            with zipfile.ZipFile(zpath, "w") as zf:
                zf.writestr("good.txt", "ok")
                zf.writestr("../escape.txt", "evil")
            with self.assertRaises(ValueError):
                receive_zip.safe_extract(zpath, out)
            self.assertFalse((out / "good.txt").exists())
            self.assertFalse((Path(tmp) / "escape.txt").exists())

    def test_absolute_and_drive_paths_rejected(self):
        for bad_name in ("/etc/passwd", "C:/Windows/evil.txt", r"a\..\..\evil.txt"):
            with tempfile.TemporaryDirectory() as tmp:
                zpath = Path(tmp) / "bad.zip"
                out = Path(tmp) / "dest"
                with zipfile.ZipFile(zpath, "w") as zf:
                    zf.writestr(bad_name, "x")
                with self.assertRaises(ValueError, msg=f"Should reject {bad_name}"):
                    receive_zip.safe_extract(zpath, out)

    def test_symlink_entry_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            zpath = Path(tmp) / "link.zip"
            out = Path(tmp) / "dest"
            info = zipfile.ZipInfo("link_to_secret")
            info.external_attr = (stat.S_IFLNK | 0o777) << 16
            with zipfile.ZipFile(zpath, "w") as zf:
                zf.writestr(info, "/etc/passwd")
            with self.assertRaises(ValueError):
                receive_zip.safe_extract(zpath, out)


class DocExtractTests(unittest.TestCase):
    def test_plain_text_utf8_and_gb18030_detection(self):
        with tempfile.TemporaryDirectory() as tmp:
            md_utf8 = Path(tmp) / "sample_utf8.md"
            md_utf8.write_bytes("# 神经可塑性\n\n突触权重随活动增强。".encode("utf-8-sig"))
            res = doc_extract.extract_plain_text(md_utf8)
            self.assertEqual(res["kind"], "text")
            self.assertIn("神经可塑性", res["markdown"])
            self.assertFalse(res["needs_ocr"])

            txt_gb = Path(tmp) / "sample_gb.txt"
            txt_gb.write_bytes("主动回忆强化长时记忆提取。".encode("gb18030"))
            res_gb = doc_extract.extract_plain_text(txt_gb)
            self.assertIn("主动回忆", res_gb["markdown"])

    def test_html_fragment_cleanup(self):
        html_src = "<html><body><h1>Title</h1><script>alert(1)</script><p>Hello &amp; world</p></body></html>"
        text = doc_extract._html_fragment_to_text(html_src)
        self.assertIn("Title", text)
        self.assertIn("Hello & world", text)
        self.assertNotIn("alert(1)", text)


class GsvTextGuardTests(unittest.TestCase):
    def test_scientific_symbol_verbalization(self):
        cleaned = gsv_text_guard.sanitize_for_gsv("5'→3'方向合成mRNA，结合Ca²⁺与GTP（约2.4 Å）")
        self.assertIn("五撇向三撇", cleaned)
        self.assertIn("信使RNA", cleaned)
        self.assertIn("钙离子", cleaned)
        self.assertIn("三磷酸鸟苷", cleaned)
        self.assertNotIn("（", cleaned)
        self.assertTrue(cleaned.endswith("。"))

    def test_clause_splitting_respects_max_length(self):
        long_text = "第一句讲清楚神经元静息电位的来源，第二句说明钾离子外流与钠钾泵的平衡关系，第三句给出膜电位负七十毫伏的数值验证，第四句总结适用边界与反例。"
        chunks = gsv_text_guard.split_gsv_clauses(long_text, max_len=36)
        self.assertGreaterEqual(len(chunks), 2)
        for ch in chunks:
            self.assertLessEqual(len(ch), 45)
            self.assertTrue(ch[-1] in "。！？")


class ConceptCardsTests(unittest.TestCase):
    SAMPLE_MD = (
        "# 主动回忆 Active Recall\n"
        "**ID**: `active-recall`\n"
        "**【类型】**：认知机制、学习策略\n"
        "【详细解释】\n"
        "专业：通过闭卷提取强化长时记忆检索路径。\n"
        "通俗：合上书自己讲一遍，比反复划线更牢。\n"
        "【核心一句话】 提取本身就是最强的记忆编码。\n"
        "【关键要点】\n"
        "- 先回忆再对照答案\n"
        "- 结合间隔重复拉长遗忘曲线\n"
        "【易错点】\n"
        "- 把重复重读误当成已经掌握\n"
        "【关联知识点】 `spaced-repetition`\n"
        "【来源】 Study Workbench Demo\n"
        "【检索词】 主动回忆, 检索练习\n"
    )

    def test_parse_and_render_concept_card(self):
        cards = concept_cards.parse_legacy_cards_md(self.SAMPLE_MD)
        self.assertEqual(len(cards), 1)
        card = cards[0]
        self.assertEqual(card["id"], "active-recall")
        self.assertEqual(card["related"], ["spaced-repetition"])
        self.assertEqual(concept_cards.derive_aliases("主动回忆 Active Recall"), ["主动回忆", "Active Recall"])
        rendered = concept_cards.render_concept_md(
            card,
            {"active-recall": "active-recall", "spaced-repetition": "spaced-repetition"},
            domain="learning-science",
            source_course="getting-started-demo",
            existing_notes="- Custom user counter-example",
        )
        self.assertIn("concept_id: active-recall", rendered)
        self.assertIn("Custom user counter-example", rendered)


if __name__ == "__main__":
    unittest.main(verbosity=2)
