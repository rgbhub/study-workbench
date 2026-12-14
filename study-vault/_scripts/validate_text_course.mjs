#!/usr/bin/env node
/**
 * Obsidian Study Workbench v4 · 纯文本课程自动化质检脚本
 * 对齐规范：.agents\skills\study-text-lesson\SKILL.md
 *
 * 用法（可加 --json；退出 0 通过 / 1 规则失败 / 2 无可查文本或参数错误）：
 *   node validate_text_course.mjs <课程目录路径 或 单个.md文件路径>
 *   node validate_text_course.mjs --all   # 扫描 study-vault/01_Courses/ 一层所有课节，按课节形态分流
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_VAULT_ROOT = process.env.STUDY_VAULT_ROOT || path.resolve(SCRIPT_DIR, "..");

const AUTHORING_LIMIT = 5500;
const AUTO_CONTEXT_LIMIT = 6000;
const SOFT_MIN_CHARS = 900;

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: raw, hasFm: false };
  const fmText = m[1];
  const body = m[2];
  const fm = {};
  const lines = fmText.split(/\r?\n/);
  let currentKey = null;
  for (const line of lines) {
    if (/^\s*#/.test(line) || !line.trim()) continue;
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentKey) {
      if (!Array.isArray(fm[currentKey])) fm[currentKey] = [];
      fm[currentKey].push(listMatch[1].trim().replace(/^["']|["']$/g, ""));
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv) {
      currentKey = kv[1];
      let val = kv[2].trim();
      if (val === "[]") {
        fm[currentKey] = [];
      } else if (val.startsWith("[") && val.endsWith("]")) {
        fm[currentKey] = val
          .slice(1, -1)
          .split(",")
          .map((s) => s.trim().replace(/^["']|["']$/g, ""))
          .filter(Boolean);
      } else if (val === "true") {
        fm[currentKey] = true;
      } else if (val === "false") {
        fm[currentKey] = false;
      } else {
        fm[currentKey] = val.replace(/^["']|["']$/g, "");
      }
    }
  }
  return { fm, body, hasFm: true };
}

function validateLesson(filePath, courseKind, raw, parsed) {
  const { fm, body, hasFm } = parsed;
  const bodyOffset = raw.slice(0, raw.length - body.length).split("\n").length - 1;
  const errors = [];
  const warnings = [];
  const totalChars = raw.length;
  const cnChars = (body.match(/[\u4e00-\u9fff]/g) || []).length;

  // 1. Frontmatter 完整性
  if (!hasFm) {
    errors.push("缺少 YAML Frontmatter");
  } else {
    for (const req of ["type", "course", "lesson_id", "title", "modality", "status"]) {
      if (!fm[req]) errors.push(`Frontmatter 缺少必填字段: ${req}`);
    }
    if (fm.type && fm.type !== "lesson") errors.push("纯文本课须为 type: lesson");
    if (fm.modality && fm.modality !== "text") {
      errors.push("纯文本课 modality 必须为 text");
    }
    const css = Array.isArray(fm.cssclasses) ? fm.cssclasses : (fm.cssclasses ? [fm.cssclasses] : []);
    if (!css.includes("study-reading")) {
      errors.push("Frontmatter 缺少 cssclasses: [study-reading]");
    }
    if (!fm.source_path) {
      warnings.push("建议填写 source_path 溯源原始学习资料路径");
    }
  }

  // 2. UTF-16 码元。创作限制保留为硬错误；AI 风险仅指未划选时首窗。
  const overflow = Math.max(0, totalChars - AUTO_CONTEXT_LIMIT);
  const cutLine = overflow ? raw.slice(0, AUTO_CONTEXT_LIMIT).split("\n").length : null;
  if (totalChars > AUTHORING_LIMIT) {
    const detail = overflow ? "未划选首窗从第 " + cutLine + " 行起少 " + overflow + " 字符，请检查正文与历史记录分界" : "当前仍能装入默认 6000 字符首窗";
    errors.push("全文 " + totalChars + " 字符 > 5500 创作上限；" + detail + "（保留学习历史）");
  }
  if (cnChars < SOFT_MIN_CHARS) warnings.push("中文正文仅 " + cnChars + " 字（建议至少 " + SOFT_MIN_CHARS + " 字）");

  // 3. 必备骨架元素
  if (!/>\s*\[!abstract\]/i.test(body)) {
    errors.push("缺少顶部导读块 `> [!abstract] 本课 30 秒导读`");
  }
  const hasNotesHeading = /^##\s+.*(?:学习笔记|阅读批注|看片笔记)/m.test(body);
  const hasAiHeading = /^##\s+.*AI\s*伴读/m.test(body);
  if (!hasNotesHeading) warnings.push("建议包含 学习笔记、阅读批注或看片笔记 区域");
  if (!hasAiHeading) warnings.push("建议包含 `## 🤖 AI 伴读与随堂自测记录` 区域");

  // 4. 反文字墙检查（是否有至少 1 个视觉结构：表格 / Mermaid / 代码或ASCII块 / 编号列表）
  const hasVisualAid =
    /\|.*\|[\r\n]+\|[\s:-]+\|/m.test(body) ||
    /```(?:mermaid|text|python|js|ts|bash|powershell)/i.test(body) ||
    /^\s*1\.\s+/m.test(body);
  if (!hasVisualAid) {
    warnings.push("正文未检测到表格、编号步骤、Mermaid 或 ASCII/代码块，请避免纯文字墙");
  }

  // 5. 公式人话释义检查：每个展示公式 $$...$$ 后 6 行内应有文字解释，而非直接跳下一标题
  const lines = body.split(/\r?\n/);
  let inDisplayMath = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const isSingleLineMath = /^\$\$.+\$\$$/.test(trimmed);
    const isFenceMath = trimmed === "$$";
    if (isSingleLineMath || (isFenceMath && inDisplayMath)) {
      inDisplayMath = false;
      const following = lines.slice(i + 1, i + 7).map(l => l.trim()).filter(Boolean);
      const first = following[0] || "";
      const label = /^#{1,6}\s+.*(?:逐符号|人话|释义|符号说明|公式解读)/.test(first);
      const explanation = label ? following[1] : first;
      if (!explanation || /^(?:#{1,6}\s|---+$)/.test(explanation)) {
        warnings.push("第 " + (bodyOffset + i + 1) + " 行展示公式后未识别到解释，请复核");
      }
    } else if (isFenceMath && !inDisplayMath) {
      inDisplayMath = true;
    }
  }

  // 6. 防剧透折叠块检查：检测未折叠的 [!note] 自检/答案块
  if (/>\s*\[!note\](?!-)\s*.*(?:自检|答案|示范)/i.test(body)) {
    errors.push("自检/参考答案块必须使用默认折叠语法 `> [!note]-`，禁止展开剧透");
  }

  // 7. 严格双轨收束校验（knowledge vs skill）
  const hasTipTask = />\s*\[!tip\]\s*.*动手任务/i.test(body);
  const yamlTask = typeof fm.practice_task === "string" ? fm.practice_task.trim() : "";
  if (courseKind === "knowledge") {
    if (yamlTask) {
      errors.push(`课程为 kind: knowledge，但 YAML practice_task 非空（反焦虑规则：知识课不留驾驶舱待办作业）`);
    }
    if (hasTipTask) {
      errors.push(`课程为 kind: knowledge，正文不应包含 \`> [!tip] 本课最小动手任务\`（请改为折叠自检题 \`> [!note]-\`）`);
    }
    if (!/>\s*\[!note\]-/i.test(body)) {
      warnings.push("knowledge 课建议在文末提供 1–2 道默认折叠自检题 `> [!note]-`");
    }
  } else if (courseKind === "skill") {
    if (!yamlTask && fm.practice_done === true && fm.status === "mastered") {
      warnings.push("历史课标为已掌握且已完成，但缺少原始 practice_task，需核验历史");
    } else if (!yamlTask) {
      errors.push("课程为 kind: skill，但 YAML `practice_task` 为空（无法同步到首页驾驶舱待实操清单）");
    }
    if (!hasTipTask) {
      warnings.push("课程为 kind: skill，建议在正文文末配 1 个 `> [!tip] 本课最小动手任务` 与 YAML 呼应");
    }
  }

  // 8. 禁用机器噪音前缀
  if (/^\s*[FRA]\s{2,}\S+｜/m.test(body)) {
    errors.push("正文泄露了内部 FRA 原子清单格式，请改写为面向人类阅读的自然段落");
  }

  return {
    file: path.basename(filePath),
    courseKind: courseKind || "unknown",
    totalChars, overflow, cutLine,
    cnChars,
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

const OVERVIEW = "00_课程总览.md";
const readNote = file => fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");

// Map<string, string> holds only immediate course Markdown files, never sidecars or credentials.
export function auditCourse(course, pages, selected = null) {
  const report = { course, kind: null, issues: [], lessons: [], videos: [], ignored: [] };
  const overview = parseFrontmatter((pages.get(OVERVIEW) || "").replace(/^\uFEFF/, "")).fm;
  report.kind = overview.kind || "unknown";
  if (!pages.has(OVERVIEW)) report.issues.push("缺少 " + OVERVIEW + "，无法确认双轨规则");
  else {
    if (!["knowledge", "skill"].includes(overview.kind)) report.issues.push("总览 kind 缺失或无效");
    if (!["text", "video"].includes(overview.modality)) report.issues.push("总览 modality 缺失或无效");
  }
  const ids = new Map();
  for (const [file, source] of pages) {
    if (file === OVERVIEW || (selected && selected !== file)) continue;
    const raw = source.replace(/^\uFEFF/, "");
    const parsed = parseFrontmatter(raw);
    const fm = parsed.fm;
    if (!selected && /^(?:00_|_)/.test(file) && !["lesson","episode"].includes(fm.type)) {
      report.ignored.push(file);
      continue;
    }
    if (fm.type === "episode" && fm.modality === "video") {
      report.videos.push(file);
      continue;
    }
    const lesson = validateLesson(file, report.kind, raw, parsed);
    const id = String(fm.lesson_id || "").trim().toLowerCase();
    if (id && ids.has(id)) {
      lesson.errors.push("与 " + ids.get(id) + " 的 lesson_id 重复；请核对新旧路线，勿直接删除");
      lesson.ok = false;
    } else if (id) ids.set(id, file);
    if (fm.course && overview.course && fm.course !== overview.course) {
      lesson.errors.push("与总览 course 不一致");
      lesson.ok = false;
    }
    report.lessons.push(lesson);
  }
  if (!selected && overview.modality === "text" && !report.lessons.length) {
    report.issues.push("声明文本课程但未找到文本课节");
  }
  return report;
}

function readCourse(dir, selected = null) {
  const files = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isFile() && /\.md$/i.test(e.name) && (!selected || [selected, OVERVIEW].includes(e.name)))
    .map(e => e.name).sort();
  return auditCourse(path.basename(dir), new Map(files.map(file => [file, readNote(path.join(dir, file))])), selected);
}

export function summarize(reports) {
  const lessons = reports.flatMap(r => r.lessons);
  const errors = reports.reduce((a,r) => a + r.issues.length,0) + lessons.reduce((a,l) => a + l.errors.length,0);
  const warnings = lessons.reduce((a,l) => a + l.warnings.length,0);
  const videos = reports.reduce((a,r) => a + r.videos.length,0);
  const ignored = reports.reduce((a,r) => a + r.ignored.length,0);
  const overflow = lessons.filter(l => l.overflow).length;
  const failed = lessons.filter(l => !l.ok).length;
  const warned = lessons.filter(l => l.ok && l.warnings.length).length;
  return {
    directories: reports.length, text: lessons.length, videos, ignored,
    passed: lessons.length - failed - warned, failed, warned, overflow, errors, warnings,
    exitCode: !lessons.length ? 2 : errors ? 1 : 0
  };
}

function main(args) {
  const json = args.includes("--json");
  const positional = args.filter(a => a !== "--json");
  if (positional.length !== 1 || (positional[0].startsWith("-") && positional[0] !== "--all")) {
    console.error("Usage: node validate_text_course.mjs <courseDir|lessonFile|--all> [--json]");
    return 2;
  }
  const reports = [];
  if (positional[0] === "--all") {
    const root = path.join(DEFAULT_VAULT_ROOT, "01_Courses");
    const dirs = fs.readdirSync(root, {withFileTypes:true})
      .filter(d => d.isDirectory() && !d.name.startsWith(".")).map(d => d.name).sort();
    for (const dir of dirs) reports.push(readCourse(path.join(root, dir)));
  } else {
    const target = path.resolve(positional[0]);
    const stat = fs.lstatSync(target);
    if (stat.isDirectory()) reports.push(readCourse(target));
    else if (stat.isFile() && /\.md$/i.test(target)) reports.push(readCourse(path.dirname(target), path.basename(target)));
    else throw new Error("invalid target");
  }
  const summary = summarize(reports);
  if (json) console.log(JSON.stringify({ summary, reports }, null, 2));
  else {
    for (const r of reports) {
      console.log("\n=== " + r.course + " (" + r.kind + ") text=" + r.lessons.length + ", video skipped=" + r.videos.length + " ===");
      for (const issue of r.issues) console.log("  [FAIL] " + issue);
      for (const lesson of r.lessons) {
        const badge = lesson.ok ? (lesson.warnings.length ? "WARN" : "PASS") : "FAIL";
        console.log("  [" + badge + "] " + lesson.file + " | " + lesson.totalChars + " chars (" + lesson.cnChars + " 中文)");
        for (const e of lesson.errors) console.log("         ❌ " + e);
        for (const w of lesson.warnings) console.log("         ⚠️ " + w);
      }
    }
    if (!summary.text) console.error("未校验任何文本课，不能判定通过。");
    console.log("\nCoverage: text=" + summary.text + ", video skipped=" + summary.videos + ", ignored=" + summary.ignored + ", >6000=" + summary.overflow);
    console.log("Summary: errors=" + summary.errors + ", warnings=" + summary.warnings);
  }
  return summary.exitCode;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (err) { console.error("课程质检无法完成", err.code || "INVALID_INPUT"); process.exitCode = 2; }
}
