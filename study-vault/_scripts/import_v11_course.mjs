#!/usr/bin/env node
/**
 * Study Video Studio / V11 Course Importer for Obsidian Study Workbench
 *
 * Modes:
 *   1. New course (default): requires target course directory NOT to exist; atomic staging -> rename.
 *   2. Incremental publish (--append): safely adds newly finalized episodes into an existing (or new)
 *      video course without ever overwriting existing episode notes, progress, or blindspots;
 *      backs up 00_课程总览.md to .workbench/backups/ before appending new table rows.
 *   3. Legacy V5.0 archive (--legacy --videos DIR): backward-compatible import for pre-manifest archives.
 *
 * Flags: --course ID --title TITLE --v11 CHAPTER_DIR [--accent teal|amber|blue|rose]
 *        [--kind knowledge|skill] [--episodes Ep01,Ep02] [--append] [--dry-run] [--vault DIR]
 */
import fs from "fs";
import path from "path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "url";
import { formatV11KnowledgeBase, getEpisodeCardHeadingsMap, resolveCardHeadingsByNames } from "./format_v11_kb.mjs";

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

const args = parseArgs(process.argv);
const vaultRoot = path.resolve(args.vault || DEFAULT_VAULT_ROOT);
const courseId = args.course;
const courseTitle = args.title || courseId;
const v11Dir = args.v11;
const videosDir = args.videos;
const legacy = args.legacy === true;
const appendMode = args.append === true;
const explicitEpisodes = typeof args.episodes === "string"
  ? new Set(args.episodes.split(",").map((s) => s.trim()).filter(Boolean))
  : null;

const safeId = (x) =>
  typeof x === "string" &&
  /^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,99}$/u.test(x) &&
  !x.endsWith(".") &&
  !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(x);

if (
  !safeId(courseId) ||
  typeof v11Dir !== "string" ||
  legacy !== (typeof videosDir === "string") ||
  (appendMode && legacy) ||
  args.overwrite ||
  args.force
) {
  throw new Error(
    "Require --course ID --v11 CHAPTER [--append]; legacy only: --legacy --videos DIR (do not pass --videos for v4)"
  );
}

const base = path.resolve(vaultRoot, "01_Courses");
const finalCourse = path.join(base, courseId);
const stat = (p) => fs.lstatSync(p, { throwIfNoEntry: false });
const dir = (p) => stat(p)?.isDirectory();

function readJson(p) {
  if (!stat(p)?.isFile()) throw new Error("Missing regular " + path.basename(p));
  return JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
}

function digest(p) {
  const h = createHash("sha256");
  const buf = Buffer.alloc(1024 * 1024);
  const fd = fs.openSync(p, "r");
  try {
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (!n) break;
      h.update(buf.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
  return h.digest("hex");
}

if (!dir(vaultRoot) || (stat(base) && !dir(base))) {
  throw new Error("Unsafe vault target");
}

const courseAlreadyExists = Boolean(stat(finalCourse));
if (courseAlreadyExists && !appendMode) {
  throw new Error("Course already exists. Use --append to incrementally add new episodes, or choose a NEW course ID.");
}
if (courseAlreadyExists && !dir(finalCourse)) {
  throw new Error("Target path exists and is not a directory: " + finalCourse);
}

if (courseAlreadyExists && appendMode) {
  const ovPath = path.join(finalCourse, "00_课程总览.md");
  if (!stat(ovPath)?.isFile()) {
    throw new Error("Existing course is missing 00_课程总览.md; refusing --append");
  }
  const ovRaw = fs.readFileSync(ovPath, "utf8");
  const courseMatch = ovRaw.match(/^course:\s*["']?([^"'\r\n]+)["']?/m);
  const modMatch = ovRaw.match(/^modality:\s*["']?([^"'\r\n]+)["']?/m);
  if (courseMatch && courseMatch[1].trim() !== courseId) {
    throw new Error(`Course ID mismatch in existing overview: ${courseMatch[1].trim()} != ${courseId}`);
  }
  if (modMatch && modMatch[1].trim() !== "video") {
    throw new Error(`Cannot --append video episodes into non-video course (modality=${modMatch[1].trim()})`);
  }
}

let epDirs = fs
  .readdirSync(v11Dir, { withFileTypes: true })
  .filter((x) => x.isDirectory() && !x.name.startsWith("00_") && !x.name.startsWith("_") && stat(path.join(v11Dir, x.name, "01_文稿")))
  .map((x) => x.name)
  .sort();

if (explicitEpisodes) {
  for (const reqEp of explicitEpisodes) {
    if (!epDirs.includes(reqEp)) throw new Error(`Requested episode not found in chapter dir: ${reqEp}`);
  }
  epDirs = epDirs.filter((ep) => explicitEpisodes.has(ep));
}
if (!epDirs.length || !epDirs.every(safeId)) {
  throw new Error("No valid episode folders");
}

const existingEpIds = [];
const skippedPendingEpIds = [];
let candidateEpDirs = epDirs;

if (appendMode) {
  candidateEpDirs = [];
  for (const epId of epDirs) {
    if (courseAlreadyExists && stat(path.join(finalCourse, `${epId}.md`))) {
      existingEpIds.push(epId);
      continue;
    }
    const manifestPath = path.join(v11Dir, epId, "04_成片交付", "final_manifest.json");
    if (!explicitEpisodes && !stat(manifestPath)?.isFile()) {
      skippedPendingEpIds.push(epId);
      continue;
    }
    candidateEpDirs.push(epId);
  }
}

function load(epId) {
  const epPath = path.resolve(v11Dir, epId);
  const script = path.join(epPath, "01_文稿", "04_script.json");
  const scriptData = readJson(script);
  const dest = path.join(epPath, "04_成片交付");
  if (scriptData.episodeId !== epId) throw new Error(epId + ": script ID mismatch");
  let videoAbsPath;
  let timelineData;
  const manifest = path.join(dest, "final_manifest.json");
  if (!legacy) {
    if (!dir(dest)) throw new Error(epId + ": missing delivery directory");
    const m = readJson(manifest);
    if (
      m.schema !== "wb.final.v1" ||
      m.episodeId !== epId ||
      !safeId(m.preset) ||
      m.preset.toLowerCase() === "preview" ||
      m.video !== epId + "_" + m.preset + "_1080p30.mp4" ||
      (scriptData.pack && m.pack !== scriptData.pack) ||
      m.scriptSha256 !== digest(script)
    ) {
      throw new Error(epId + ": invalid or stale manifest");
    }
    videoAbsPath = path.join(dest, m.video);
    if (!stat(videoAbsPath)?.isFile() || !stat(videoAbsPath).size || digest(videoAbsPath) !== m.videoSha256) {
      throw new Error(epId + ": MP4 absent or changed");
    }
    timelineData = m.timeline;
    const segments = scriptData.segments;
    if (
      !Array.isArray(segments) ||
      !Array.isArray(timelineData?.shots) ||
      segments.length !== timelineData.shots.length ||
      new Set(segments.map((seg) => seg.segId)).size !== segments.length ||
      segments.some((seg, i) => {
        const sh = timelineData.shots[i];
        const expected = sh.segId ?? String(sh.shotId).replace(/^S(?=\d+$)/, "P");
        return (
          !seg.segId ||
          (seg.segId !== expected && !(sh.segId === undefined && seg.segId === sh.shotId)) ||
          !seg.subtitleText ||
          !seg.ttsText ||
          seg.subtitleText !== sh.subtitleText ||
          seg.ttsText !== (sh.ttsText || sh.subtitleText)
        );
      })
    ) {
      throw new Error(epId + ": final axis differs from approved script");
    }
    const note = path.join(epPath, "01_文稿", "reading_note.md");
    if (
      !stat(note)?.isFile() ||
      !fs.readFileSync(note, "utf8").replace(/^\uFEFF/, "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim()
    ) {
      throw new Error(epId + ": missing reading_note.md");
    }
  } else {
    if (stat(manifest)) throw new Error(epId + ": legacy cannot bypass final manifest");
    const ds = [path.resolve(videosDir), path.resolve(videosDir, epId, "04_成片交付")];
    const files = ds
      .filter(dir)
      .flatMap((d) =>
        fs
          .readdirSync(d)
          .filter(
            (f) =>
              f.startsWith(epId + "_") &&
              /^[\w.-]+_1080p30\.mp4$/i.test(f.slice(epId.length + 1)) &&
              !/preview|silent|draft/i.test(f)
          )
          .map((f) => path.join(d, f))
      );
    if (files.length !== 1 || !stat(files[0])?.isFile() || !stat(files[0]).size) {
      throw new Error(epId + ": missing/ambiguous legacy MP4");
    }
    videoAbsPath = files[0];
    const eng = path.resolve(v11Dir, "../../engine/src/episodes", epId, "timeline.json");
    timelineData = readJson(stat(eng) ? eng : path.join(epPath, "02_导演与时间轴", "timeline.json"));
  }
  const t = timelineData;
  const ids = new Set();
  if (t?.pendingVideo) throw new Error(epId + ": audio changed since the last video. Finish rendering before import.");
  if (
    t?.episodeId !== epId ||
    t.fps !== 30 ||
    !(Number.isFinite(t.bpm) && t.bpm > 0) ||
    !String(t.timingMode).startsWith("local-gsv-") ||
    !t.shots?.length ||
    !t.shots.every(
      (sh) =>
        safeId(sh.shotId) &&
        !ids.has(sh.shotId) &&
        ids.add(sh.shotId) &&
        Number.isInteger(sh.beats) &&
        sh.beats > 0 &&
        Number.isInteger(sh.holdBeats ?? 1) &&
        (sh.holdBeats ?? 1) >= 0 &&
        (sh.holdBeats ?? 1) < sh.beats
    )
  ) {
    throw new Error(epId + ": invalid final axis");
  }
  const sec = (t.shots.reduce((a, sh) => a + sh.beats, 0) * 60) / t.bpm;
  if (!Number.isFinite(t.totalSec) || Math.abs(t.totalSec - sec) > 1 / 30 || Math.round(sec * 30) !== t.totalFrames) {
    throw new Error(epId + ": timebase mismatch");
  }
  return { epId, epPath, scriptData, timelineData, videoAbsPath };
}

const lessons = candidateEpDirs.map(load);

if (args["dry-run"]) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        dryRun: true,
        legacy,
        append: appendMode,
        courseAlreadyExists,
        episodes: lessons.length,
        toAdd: lessons.map((l) => l.epId),
        existing: existingEpIds,
        skippedPending: skippedPendingEpIds,
      },
      null,
      2
    )
  );
  process.exit(0);
}

if (appendMode && courseAlreadyExists && lessons.length === 0) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        append: true,
        added: 0,
        existing: existingEpIds,
        skippedPending: skippedPendingEpIds,
        message: "No new finalized episodes to append.",
      },
      null,
      2
    )
  );
  process.exit(0);
}

function buildEpisodeMarkdown(
  { epId, epPath, scriptData, timelineData, videoAbsPath },
  { kbDst, epCardsMap, detectedCourseKind }
) {
  const title = scriptData.title || timelineData.title || epId;
  const bpm = Number(timelineData.bpm) || 120;
  const secPerBeat = 60 / bpm;
  const shots = Array.isArray(timelineData.shots) ? timelineData.shots : [];
  let cursorSec = 0;
  const shotLines = [];
  for (const sh of shots) {
    const startTs = fmtSec(cursorSec);
    const durBeats = Number(sh.beats);
    const text = (sh.subtitleText || sh.ttsText || "").replace(/\r?\n/g, " ").trim();
    const emphasis =
      Array.isArray(sh.emphasisWords) && sh.emphasisWords.length
        ? ` *(重点: ${sh.emphasisWords.join(" / ")})*`
        : "";
    if (text) {
      shotLines.push(`- [${startTs}] **${sh.shotId || ""}** ${text}${emphasis}`);
    }
    cursorSec += durBeats * secPerBeat;
  }

  const totalDurFormatted = fmtSec(timelineData.totalSec || cursorSec);
  const yamlPath = (p) => p.replace(/\\/g, "/");
  const cardHeadings =
    Array.isArray(scriptData.coveredCards) && scriptData.coveredCards.length
      ? resolveCardHeadingsByNames(kbDst, scriptData.coveredCards)
      : epCardsMap[epId] || [];
  const cardEmbedBlock = cardHeadings.length
    ? [
        "---",
        "",
        `## 🧩 本集核心概念卡（${cardHeadings.length} 张 · 与总库单源同步）`,
        "",
        ...cardHeadings.flatMap((h) => [`![[00_知识库/03_概念卡#${h}]]`, ""]),
      ]
    : [];

  const termsList = Array.isArray(scriptData.terms)
    ? scriptData.terms.filter((t) => t && (t.term || t.fullName))
    : [];
  const termsBlock = termsList.length
    ? [
        `> [!info]- 🏷️ 本集新术语速查（${termsList.length} 个 · 点击展开）`,
        ...termsList.map((t) => {
          const head =
            t.fullName && t.term && t.fullName !== t.term
              ? `**${t.fullName}**（${t.term}）`
              : `**${t.term || t.fullName}**`;
          const seg = t.firstSeg ? ` *(${t.firstSeg} 首次出现)*` : "";
          return `> - ${head}：${t.gloss || ""}${seg}`;
        }),
        "",
      ]
    : [];

  const seedPractice =
    (scriptData.courseKind === "skill" || detectedCourseKind === "skill") &&
    scriptData.closureSeeds &&
    typeof scriptData.closureSeeds.practiceTask === "string"
      ? scriptData.closureSeeds.practiceTask.trim()
      : "";

  let readingNote = "";
  const readingNoteCandidates = [
    path.join(epPath, "01_文稿", "reading_note.md"),
    path.join(epPath, "01_文稿", "04_reading_note.md"),
  ];
  for (const rnPath of readingNoteCandidates) {
    if (fs.existsSync(rnPath)) {
      const rawRn = fs.readFileSync(rnPath, "utf8").replace(/^\uFEFF/, "");
      readingNote = rawRn.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
      if (readingNote) break;
    }
  }
  if (!readingNote && typeof scriptData.readingNote === "string") {
    readingNote = scriptData.readingNote.trim();
  }
  const readingNoteBlock = readingNote
    ? [
        "---",
        "",
        "## 📖 纯文本精读讲义（不想看视频时点上方「📖 纯文本模式」直接读）",
        "",
        readingNote,
        "",
      ]
    : [];

  const rawProse = typeof scriptData.fullProse === "string" ? scriptData.fullProse.trim() : "";
  const proseBlock = readingNote
    ? rawProse
      ? [
          "---",
          "",
          "> [!note]- 📄 完整口播散文稿（点击展开）",
          ...rawProse.split(/\r?\n/).map((line) => (line.trim() ? `> ${line}` : ">")),
          "",
        ]
      : []
    : ["---", "", "## 📄 完整讲解稿", "", rawProse || "（暂无完整讲解稿）", ""];

  const md = [
    "---",
    "type: episode",
    `course: ${courseId}`,
    `episode_id: ${epId}`,
    `title: "${title.replace(/"/g, '\\"')}"`,
    "modality: video",
    "status: todo",
    "stage: 1",
    `duration: "${totalDurFormatted}"`,
    `video_path: "${yamlPath(videoAbsPath)}"`,
    `v11_dir: "${yamlPath(epPath)}"`,
    "last_studied:",
    "blindspots: []",
    `practice_task: "${seedPractice.replace(/"/g, '\\"')}"`,
    "practice_done: false",
    "tags:",
    "  - study/video",
    `  - course/${courseId}`,
    "---",
    "",
    `# ${epId} · ${title}`,
    "",
    `> 返回 [[00_课程总览]] ｜ 时长约 \`${totalDurFormatted}\` ｜ 点击下方分镜中的 \`[MM:SS]\` 可直接跳帧播放`,
    "",
    "## 🎬 教学视频",
    "",
    "```study-video",
    videoAbsPath || "(未找到对应 MP4，请填入本地路径)",
    "```",
    "",
    ...termsBlock,
    ...cardEmbedBlock,
    ...readingNoteBlock,
    "---",
    "",
    "## 📝 看片笔记（按 `Ctrl+Alt+T` 插入当前时间戳）",
    "",
    "- ",
    "",
    "---",
    "",
    "## 🤖 AI 伴读与随堂自测",
    "",
    "> 在右侧对 AI 说：「解释刚才这一段」「看下当前画面」「出 3 道随堂自测」「把刚才聊的重点写进本页笔记」；看完点右侧 `🏁 本课收尾`！",
    "",
    "---",
    "",
    "## 📖 分镜字幕与可点击时间轴",
    "",
    ...(shotLines.length ? shotLines : ["（暂无 timeline.json 分镜数据）"]),
    "",
    ...proseBlock,
  ].join("\n");

  return { epId, title, totalDurFormatted, hasVideo: Boolean(videoAbsPath), md };
}

function appendRowsToOverview(overviewPath, newRows, vaultRootDir) {
  const original = fs.readFileSync(overviewPath, "utf8");
  // Backup original overview into .workbench/backups/ before modifying
  const bkpRoot = path.join(vaultRootDir, ".workbench", "backups");
  fs.mkdirSync(bkpRoot, { recursive: true });
  const bkpDir = fs.mkdtempSync(path.join(bkpRoot, "import-append-"));
  fs.writeFileSync(path.join(bkpDir, `${courseId}_00_课程总览.md.bak`), original, "utf8");

  const lines = original.split(/\r?\n/);
  const rowsText = newRows.map(
    (e) => `| [[${e.epId}]] | ${e.title} | ${e.totalDurFormatted} | ${e.hasVideo ? "✅ 已关联" : "⚠️ 缺 MP4"} |`
  );

  // Locate the end of the episode table (last markdown table row under ## 📺 or first table)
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

  let updated;
  if (insertAt >= 0) {
    lines.splice(insertAt, 0, ...rowsText);
    updated = lines.join("\n");
  } else {
    updated = original.trimEnd() + "\n\n" + rowsText.join("\n") + "\n";
  }

  const tmp = overviewPath + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, updated, "utf8");
  fs.renameSync(tmp, overviewPath);
  return bkpDir;
}

if (appendMode && courseAlreadyExists) {
  // Incremental append into existing video course (never overwrites existing episodes)
  const kbSrc = path.join(v11Dir, "00_整章知识库");
  const kbDst = path.join(finalCourse, "00_知识库");
  const planSrc = path.join(v11Dir, "04_0_分集策划表.md");
  if (fs.existsSync(kbSrc) && !fs.existsSync(kbDst)) {
    formatV11KnowledgeBase({ courseId, courseTitle, kbSrcDir: kbSrc, kbDstDir: kbDst, planFile: planSrc });
  }
  if (fs.existsSync(planSrc) && !fs.existsSync(path.join(finalCourse, "00_分集策划表.md"))) {
    fs.copyFileSync(planSrc, path.join(finalCourse, "00_分集策划表.md"));
  }
  const epCardsMap = getEpisodeCardHeadingsMap({ kbDstDir: kbDst, planFile: planSrc });
  let detectedCourseKind = args.kind === "skill" ? "skill" : args.kind === "knowledge" ? "knowledge" : "";
  const addedSummary = [];

  for (const lesson of lessons) {
    if (!detectedCourseKind && (lesson.scriptData.courseKind === "skill" || lesson.scriptData.courseKind === "knowledge")) {
      detectedCourseKind = lesson.scriptData.courseKind;
    }
    const built = buildEpisodeMarkdown(lesson, { kbDst, epCardsMap, detectedCourseKind });
    const targetFile = path.join(finalCourse, `${built.epId}.md`);
    // Atomic create-new: physically cannot overwrite an existing episode note
    fs.writeFileSync(targetFile, built.md, { encoding: "utf8", flag: "wx" });
    addedSummary.push(built);
  }

  const backupDir = appendRowsToOverview(path.join(finalCourse, "00_课程总览.md"), addedSummary, vaultRoot);
  console.log(
    JSON.stringify(
      {
        ok: true,
        append: true,
        course: courseId,
        added: addedSummary.map((e) => e.epId),
        existing: existingEpIds,
        skippedPending: skippedPendingEpIds,
        overviewBackupDir: backupDir,
      },
      null,
      2
    )
  );
  process.exit(0);
}

// Default: stage fresh course in hidden temp folder, then atomically rename into place
fs.mkdirSync(base, { recursive: true });
const courseDir = fs.mkdtempSync(path.join(base, ".v11-stage-"));
const kbSrc = path.join(v11Dir, "00_整章知识库");
const kbDst = path.join(courseDir, "00_知识库");
const planSrc = path.join(v11Dir, "04_0_分集策划表.md");
if (fs.existsSync(kbSrc)) {
  formatV11KnowledgeBase({
    courseId,
    courseTitle,
    kbSrcDir: kbSrc,
    kbDstDir: kbDst,
    planFile: planSrc,
  });
}
if (fs.existsSync(planSrc)) {
  fs.copyFileSync(planSrc, path.join(courseDir, "00_分集策划表.md"));
}
const epCardsMap = getEpisodeCardHeadingsMap({ kbDstDir: kbDst, planFile: planSrc });

const episodesSummary = [];
let detectedCourseKind = args.kind === "skill" ? "skill" : args.kind === "knowledge" ? "knowledge" : "";

for (const lesson of lessons) {
  if (!detectedCourseKind && (lesson.scriptData.courseKind === "skill" || lesson.scriptData.courseKind === "knowledge")) {
    detectedCourseKind = lesson.scriptData.courseKind;
  }
  const built = buildEpisodeMarkdown(lesson, { kbDst, epCardsMap, detectedCourseKind });
  fs.writeFileSync(path.join(courseDir, `${built.epId}.md`), built.md, "utf8");
  episodesSummary.push({
    epId: built.epId,
    title: built.title,
    totalDurFormatted: built.totalDurFormatted,
    hasVideo: built.hasVideo,
  });
}

const finalCourseKind = detectedCourseKind || "knowledge";
const finalAccent = args.accent || (finalCourseKind === "skill" ? "amber" : "teal");
const indexMd = [
  "---",
  "type: course",
  `course: ${courseId}`,
  `title: "${courseTitle.replace(/"/g, '\\"')}"`,
  "modality: video",
  `kind: ${finalCourseKind}`,
  `accent: ${finalAccent}`,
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
  "## 📺 剧集列表",
  "",
  "| 集号 | 标题 | 时长 | 视频状态 |",
  "|---|---|---|:---:|",
  ...episodesSummary.map(
    (e) => `| [[${e.epId}]] | ${e.title} | ${e.totalDurFormatted} | ${e.hasVideo ? "✅ 已关联" : "⚠️ 缺 MP4"} |`
  ),
  "",
  "## 📚 本章知识库（自动同步）",
  "",
  fs.existsSync(path.join(kbDst, "01_FRA原子清单.md")) ? "- [[00_知识库/01_FRA原子清单|01 · FRA 原子清单]]" : "",
  fs.existsSync(path.join(kbDst, "02_概念树.md")) ? "- [[00_知识库/02_概念树|02 · 概念树]]" : "",
  fs.existsSync(path.join(kbDst, "03_概念卡.md")) ? "- [[00_知识库/03_概念卡|03 · 概念卡]]" : "",
  fs.existsSync(path.join(courseDir, "00_分集策划表.md")) ? "- [[00_分集策划表|00 · 分集策划表]]" : "",
  "",
]
  .filter((l) => l !== undefined)
  .join("\n");

fs.writeFileSync(path.join(courseDir, "00_课程总览.md"), indexMd, "utf8");
if (stat(finalCourse)) throw new Error("Refusing overwrite after staging");
fs.renameSync(courseDir, finalCourse);
console.log(`Imported ${episodesSummary.length} episodes into ${finalCourse}`);
