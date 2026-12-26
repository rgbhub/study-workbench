#!/usr/bin/env node
/**
 * Generic Motion Showreel Course Importer for Obsidian Study Workbench.
 *
 * Imports single-video or multi-chapter motion-showreel lessons into study-vault/01_Courses/<course>/
 * with clickable [MM:SS] narration timestamps and AI Companion compatible .meta/<epId>/02_导演与时间轴/timeline.json.
 *
 * Usage:
 *   # Multi-lesson JSON spec:
 *   node study-vault/_scripts/import_showreel_course.mjs --spec course-spec.json [--append] [--dry-run] [--vault DIR]
 *
 *   # Single-lesson CLI flags:
 *   node study-vault/_scripts/import_showreel_course.mjs --course my-tool --title "工具速成" --video out/final.mp4 [--project motion-projects/my-tool] [--ep-id L01] [--kind skill] [--accent amber]
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const DEFAULT_VAULT_ROOT = process.env.STUDY_VAULT_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
      args[k] = v;
    }
  }
  return args;
}

function fmtSec(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

const safeId = (x) =>
  typeof x === "string" &&
  /^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,99}$/u.test(x) &&
  !x.endsWith(".") &&
  !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(x);

function resolvePathMaybeRelative(p, baseDir) {
  if (!p) return "";
  return path.isAbsolute(p) ? path.resolve(p) : path.resolve(baseDir, p);
}

function loadSpec(args) {
  if (typeof args.spec === "string") {
    const specPath = path.resolve(args.spec);
    if (!fs.existsSync(specPath)) throw new Error("Spec file not found: " + specPath);
    const baseDir = path.dirname(specPath);
    const raw = JSON.parse(fs.readFileSync(specPath, "utf8").replace(/^\uFEFF/, ""));
    const courseId = args.course || raw.course;
    const courseTitle = args.title || raw.title || courseId;
    const kind = args.kind || raw.kind || "skill";
    const accent = args.accent || raw.accent || (kind === "skill" ? "amber" : "teal");
    const overviewImage = raw.overviewImage ? resolvePathMaybeRelative(raw.overviewImage, baseDir) : "";
    const lessons = (Array.isArray(raw.lessons) ? raw.lessons : []).map((l, idx) => ({
      epId: l.epId || `L${String(idx + 1).padStart(2, "0")}`,
      title: l.title || l.epId || `Lesson ${idx + 1}`,
      videoFile: resolvePathMaybeRelative(l.videoFile || l.video, baseDir),
      projectDir: l.projectDir ? resolvePathMaybeRelative(l.projectDir, baseDir) : "",
      practiceTask: typeof l.practiceTask === "string" ? l.practiceTask : "",
    }));
    return { courseId, courseTitle, kind, accent, overviewImage, lessons };
  }

  const courseId = args.course;
  const courseTitle = args.title || courseId;
  const kind = args.kind || "skill";
  const accent = args.accent || (kind === "skill" ? "amber" : "teal");
  const videoFile = args.video ? path.resolve(args.video) : "";
  const projectDir = args.project ? path.resolve(args.project) : "";
  const epId = args["ep-id"] || "L01";
  const epTitle = args["ep-title"] || courseTitle;
  const practiceTask = typeof args["practice-task"] === "string" ? args["practice-task"] : "";
  const overviewImage = args["overview-image"] ? path.resolve(args["overview-image"]) : "";
  const lessons = videoFile ? [{ epId, title: epTitle, videoFile, projectDir, practiceTask }] : [];
  return { courseId, courseTitle, kind, accent, overviewImage, lessons };
}

function extractNarration(projectDir) {
  const mdLines = [];
  const timelineShots = [];
  let totalSec = 0;

  if (!projectDir || !fs.existsSync(projectDir)) {
    return { mdLines, timelineShots, totalSec };
  }

  const chaptersPath = path.join(projectDir, "chapters.json");
  if (fs.existsSync(chaptersPath)) {
    const chaptersCfg = JSON.parse(fs.readFileSync(chaptersPath, "utf8").replace(/^\uFEFF/, ""));
    let offsetSec = 0;
    let prevEnd = 0;
    for (const ch of chaptersCfg.chapters || []) {
      const chId = ch.id || "ch";
      const chDur = Number(ch.duration) || 0;
      const narrPath = path.join(projectDir, ch.project || "", "audio", "narration.json");
      mdLines.push(`\n### ${String(chId).toUpperCase()}（${fmtSec(offsetSec)} 起）\n`);
      if (fs.existsSync(narrPath)) {
        const narr = JSON.parse(fs.readFileSync(narrPath, "utf8").replace(/^\uFEFF/, ""));
        for (const seg of narr.segments || []) {
          const absStart = offsetSec + (Number(seg.start) || 0);
          const absEnd = offsetSec + (Number(seg.end) || 0);
          const text = (seg.text || "").replace(/\r?\n/g, " ").trim();
          if (absStart > prevEnd + 0.05) {
            timelineShots.push({
              shotId: `${chId}_gap`,
              beats: Number((absStart - prevEnd).toFixed(2)),
              holdBeats: 0,
              subtitleText: "",
            });
          }
          timelineShots.push({
            shotId: `${chId}_${seg.id || timelineShots.length + 1}`,
            beats: Number(Math.max(0.1, absEnd - absStart).toFixed(2)),
            holdBeats: 0,
            subtitleText: text,
          });
          prevEnd = absEnd;
          if (text) mdLines.push(`- [${fmtSec(absStart)}] **${seg.id || ""}** ${text}`);
        }
      }
      offsetSec += chDur;
    }
    totalSec = Number(chaptersCfg.duration) || Math.max(offsetSec, prevEnd);
    return { mdLines, timelineShots, totalSec };
  }

  // Single-chapter motion-showreel project: audio/narration.json directly under projectDir
  const singleNarr = path.join(projectDir, "audio", "narration.json");
  if (fs.existsSync(singleNarr)) {
    const narr = JSON.parse(fs.readFileSync(singleNarr, "utf8").replace(/^\uFEFF/, ""));
    let prevEnd = 0;
    for (const seg of narr.segments || []) {
      const absStart = Number(seg.start) || 0;
      const absEnd = Number(seg.end) || absStart + 1;
      const text = (seg.text || "").replace(/\r?\n/g, " ").trim();
      if (absStart > prevEnd + 0.05) {
        timelineShots.push({
          shotId: `gap_${timelineShots.length + 1}`,
          beats: Number((absStart - prevEnd).toFixed(2)),
          holdBeats: 0,
          subtitleText: "",
        });
      }
      timelineShots.push({
        shotId: String(seg.id || `S${String(timelineShots.length + 1).padStart(2, "0")}`),
        beats: Number(Math.max(0.1, absEnd - absStart).toFixed(2)),
        holdBeats: 0,
        subtitleText: text,
      });
      prevEnd = absEnd;
      if (text) mdLines.push(`- [${fmtSec(absStart)}] **${seg.id || ""}** ${text}`);
    }
    totalSec = Number(narr.duration) || prevEnd;
  }

  return { mdLines, timelineShots, totalSec };
}

function appendRowsToOverview(overviewPath, newRows, vaultRootDir, courseId) {
  const original = fs.readFileSync(overviewPath, "utf8");
  const bkpRoot = path.join(vaultRootDir, ".workbench", "backups");
  fs.mkdirSync(bkpRoot, { recursive: true });
  const bkpDir = fs.mkdtempSync(path.join(bkpRoot, "showreel-append-"));
  fs.writeFileSync(path.join(bkpDir, `${courseId}_00_课程总览.md.bak`), original, "utf8");

  const lines = original.split(/\r?\n/);
  const rowsText = newRows.map(
    (r) => `| [[${r.epId}]] | ${r.title} | ${r.durStr} | ${r.segCount} 句 | ${r.hasVideo ? "✅ 已关联" : "⚠️ 缺 MP4"} |`
  );

  let insertAt = -1;
  let inTable = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      inTable = true;
      insertAt = i + 1;
    } else if (inTable) {
      break;
    }
  }
  if (insertAt >= 0) lines.splice(insertAt, 0, ...rowsText);
  else lines.push("", ...rowsText);

  const tmp = overviewPath + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, lines.join("\n"), "utf8");
  fs.renameSync(tmp, overviewPath);
  return bkpDir;
}

const args = parseArgs(process.argv);
const vaultRoot = path.resolve(args.vault || DEFAULT_VAULT_ROOT);
const appendMode = args.append === true;
const dryRun = args["dry-run"] === true;

const { courseId, courseTitle, kind, accent, overviewImage, lessons } = loadSpec(args);
if (!safeId(courseId) || !lessons.length || !lessons.every((l) => safeId(l.epId) && l.videoFile)) {
  throw new Error(
    "Usage: --spec <course-spec.json> [--append] [--dry-run] | --course <id> --title <title> --video <mp4> [--project <dir>]"
  );
}
if (!fs.existsSync(vaultRoot) || !fs.statSync(vaultRoot).isDirectory()) {
  throw new Error("Vault directory does not exist: " + vaultRoot);
}

const baseDir = path.join(vaultRoot, "01_Courses");
const finalCourseDir = path.join(baseDir, courseId);
const courseExists = fs.existsSync(finalCourseDir);
if (courseExists && !appendMode) {
  throw new Error("Course already exists. Use --append to add new episodes safely, or choose a NEW course ID.");
}

const toAdd = [];
const existing = [];
for (const lesson of lessons) {
  if (courseExists && fs.existsSync(path.join(finalCourseDir, `${lesson.epId}.md`))) {
    existing.push(lesson.epId);
  } else {
    toAdd.push(lesson);
  }
}

if (dryRun) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        dryRun: true,
        course: courseId,
        title: courseTitle,
        kind,
        accent,
        append: appendMode,
        courseExists,
        toAdd: toAdd.map((l) => ({ epId: l.epId, hasVideo: fs.existsSync(l.videoFile) })),
        existing,
      },
      null,
      2
    )
  );
  process.exit(0);
}

if (appendMode && courseExists && toAdd.length === 0) {
  console.log(JSON.stringify({ ok: true, append: true, added: [], existing }, null, 2));
  process.exit(0);
}

fs.mkdirSync(baseDir, { recursive: true });
const workCourseDir = courseExists ? finalCourseDir : fs.mkdtempSync(path.join(baseDir, ".showreel-stage-"));
let copiedOverviewImgName = "";
if (overviewImage && fs.existsSync(overviewImage)) {
  copiedOverviewImgName = path.basename(overviewImage);
  const dstImg = path.join(workCourseDir, copiedOverviewImgName);
  if (!fs.existsSync(dstImg)) fs.copyFileSync(overviewImage, dstImg);
}

const summaryRows = [];
for (const lesson of toAdd) {
  const { mdLines, timelineShots, totalSec } = extractNarration(lesson.projectDir);
  const durStr = fmtSec(totalSec);
  const metaDir = path.join(workCourseDir, ".meta", lesson.epId, "02_导演与时间轴");
  fs.mkdirSync(metaDir, { recursive: true });
  fs.writeFileSync(
    path.join(metaDir, "timeline.json"),
    JSON.stringify({ episodeId: lesson.epId, title: lesson.title, bpm: 60, totalSec, shots: timelineShots }, null, 2),
    "utf8"
  );

  const v11CompatDir = path.join(finalCourseDir, ".meta", lesson.epId).replace(/\\/g, "/");
  const md = [
    "---",
    "type: episode",
    `course: ${courseId}`,
    `episode_id: ${lesson.epId}`,
    `title: "${lesson.title.replace(/"/g, '\\"')}"`,
    "modality: video",
    "status: todo",
    "stage: 1",
    `duration: "${durStr}"`,
    `video_path: "${lesson.videoFile.replace(/\\/g, "/")}"`,
    `v11_dir: "${v11CompatDir}"`,
    "last_studied:",
    "blindspots: []",
    `practice_task: "${(lesson.practiceTask || "").replace(/"/g, '\\"')}"`,
    "practice_done: false",
    "tags:",
    "  - study/video",
    `  - course/${courseId}`,
    "---",
    "",
    `# ${lesson.epId} · ${lesson.title}`,
    "",
    `> 返回 [[00_课程总览]] ｜ 时长约 \`${durStr}\` ｜ 点击下方口播稿中的 \`[MM:SS]\` 可直接跳帧播放`,
    "",
    "## 🎬 教学视频",
    "",
    "```study-video",
    lesson.videoFile,
    "```",
    "",
    "---",
    "",
    "## 📝 看片笔记（点上方「📍 插入时间戳」或按 `Ctrl+Alt+T`）",
    "",
    "- ",
    "",
    "---",
    "",
    "## 🤖 AI 伴读与随堂自测",
    "",
    "> 在右侧对 AI 说：「讲透刚才这一步操作」「出 3 道实操防坑自测」「把刚才聊的重点写入本页笔记」。",
    "",
    "---",
    "",
    "## 📖 完整口播稿与可点击时间轴",
    ...(mdLines.length ? mdLines : ["", "（无 narration.json 时间轴；可点击本地播放器「🎙️ 生成字幕」离线转写）"]),
    "",
  ].join("\n");

  fs.writeFileSync(path.join(workCourseDir, `${lesson.epId}.md`), md, { encoding: "utf8", flag: "wx" });
  summaryRows.push({
    epId: lesson.epId,
    title: lesson.title,
    durStr,
    hasVideo: fs.existsSync(lesson.videoFile),
    segCount: timelineShots.filter((s) => s.subtitleText).length,
  });
}

if (courseExists && appendMode) {
  const backupDir = appendRowsToOverview(path.join(finalCourseDir, "00_课程总览.md"), summaryRows, vaultRoot, courseId);
  console.log(JSON.stringify({ ok: true, append: true, course: courseId, added: summaryRows, existing, backupDir }, null, 2));
} else {
  const indexMd = [
    "---",
    "type: course",
    `course: ${courseId}`,
    `title: "${courseTitle.replace(/"/g, '\\"')}"`,
    "modality: video",
    `kind: ${kind === "knowledge" ? "knowledge" : "skill"}`,
    `accent: ${accent}`,
    "status: active",
    "stage: 1",
    "tags:",
    "  - study/course",
    "---",
    "",
    `# 🎬 ${courseTitle}`,
    "",
    "> 返回 [[00_Dashboard/学习总览|学习总览]]",
    "",
    copiedOverviewImgName ? `![[${copiedOverviewImgName}]]\n` : "",
    "## 📺 课程列表",
    "",
    "| 课号 | 标题 | 时长 | 口播条数 | 视频状态 |",
    "|---|---|---|---|:---:|",
    ...summaryRows.map(
      (r) => `| [[${r.epId}]] | ${r.title} | ${r.durStr} | ${r.segCount} 句 | ${r.hasVideo ? "✅ 已关联" : "⚠️ 缺 MP4"} |`
    ),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(workCourseDir, "00_课程总览.md"), indexMd, "utf8");
  if (fs.existsSync(finalCourseDir)) throw new Error("Refusing overwrite after staging");
  fs.renameSync(workCourseDir, finalCourseDir);
  console.log(JSON.stringify({ ok: true, course: courseId, imported: summaryRows, path: finalCourseDir }, null, 2));
}
