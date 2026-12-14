#!/usr/bin/env node
/**
 * V11 Course Importer for Obsidian Study Workbench
 * New courses only; --dry-run; legacy uses --legacy --videos DIR.
 */
import fs from "fs";
import path from "path";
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

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

const args = parseArgs(process.argv);
const vaultRoot = args.vault || DEFAULT_VAULT_ROOT;
const courseId = args.course;
const courseTitle = args.title || courseId;
const v11Dir = args.v11;
const videosDir = args.videos;
import {createHash} from "node:crypto";
const legacy=args.legacy===true;
const safeId=x=>typeof x==="string"&&/^[\p{L}\p{N}][\p{L}\p{N}_.-]{0,99}$/u.test(x)
  && !x.endsWith(".") && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(x);
if (!safeId(courseId)||typeof v11Dir!=="string"||legacy!==(typeof videosDir==="string")||args.overwrite||args.force)
  throw new Error("Require --course NEW_ID --v11 CHAPTER; legacy only: --legacy --videos DIR");
const base=path.resolve(vaultRoot,"01_Courses"),finalCourse=path.join(base,courseId);
const stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const dir=p=>stat(p)?.isDirectory();
function readJson(p) {
  if(!stat(p)?.isFile()) throw new Error("Missing regular "+path.basename(p));
  return JSON.parse(fs.readFileSync(p,"utf8").replace(/^\uFEFF/,""));
}
function digest(p) {
  const h=createHash("sha256"),buf=Buffer.alloc(1024*1024),fd=fs.openSync(p,"r");
  try{for(;;){const n=fs.readSync(fd,buf,0,buf.length,null);if(!n)break;h.update(buf.subarray(0,n));}}
  finally{fs.closeSync(fd);}
  return h.digest("hex");
}
if(!dir(vaultRoot)||(stat(base)&&!dir(base))||stat(finalCourse))
  throw new Error("Unsafe target or course already exists. Choose a NEW course ID.");
const epDirs=fs.readdirSync(v11Dir,{withFileTypes:true}).filter(x=>x.isDirectory()&&!x.name.startsWith("00_")
  &&stat(path.join(v11Dir,x.name,"01_文稿"))).map(x=>x.name).sort();
if(!epDirs.length||!epDirs.every(safeId))throw new Error("No valid episode folders");
function load(epId){
  const epPath=path.resolve(v11Dir,epId), script=path.join(epPath,"01_文稿","04_script.json");
  const scriptData=readJson(script),dest=path.join(epPath,"04_成片交付");
  if(scriptData.episodeId!==epId)throw new Error(epId+": script ID mismatch");
  let videoAbsPath,timelineData;
  const manifest=path.join(dest,"final_manifest.json");
  if(!legacy){
    if(!dir(dest))throw new Error(epId+": missing delivery directory");
    const m=readJson(manifest);
    if(m.schema!=="wb.final.v1"||m.episodeId!==epId||!safeId(m.preset)||m.preset.toLowerCase()==="preview"
      ||m.video!==epId+"_"+m.preset+"_1080p30.mp4"||(scriptData.pack&&m.pack!==scriptData.pack)
      ||m.scriptSha256!==digest(script))throw new Error(epId+": invalid or stale manifest");
    videoAbsPath=path.join(dest,m.video);
    if(!stat(videoAbsPath)?.isFile()||!stat(videoAbsPath).size||digest(videoAbsPath)!==m.videoSha256)
      throw new Error(epId+": MP4 absent or changed");
    timelineData=m.timeline;
    const note=path.join(epPath,"01_文稿","reading_note.md");
    if(!stat(note)?.isFile()||!fs.readFileSync(note,"utf8").replace(/^\uFEFF/,"").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/,"").trim())
      throw new Error(epId+": missing reading_note.md");
  }else{
    if(stat(manifest))throw new Error(epId+": legacy cannot bypass final manifest");
    const ds=[path.resolve(videosDir),path.resolve(videosDir,epId,"04_成片交付")];
    const files=ds.filter(dir).flatMap(d=>fs.readdirSync(d).filter(f=>f.startsWith(epId+"_")
      &&/^[\w.-]+_1080p30\.mp4$/i.test(f.slice(epId.length+1))&&!/preview|silent|draft/i.test(f)).map(f=>path.join(d,f)));
    if(files.length!==1||!stat(files[0])?.isFile()||!stat(files[0]).size)throw new Error(epId+": missing/ambiguous legacy MP4");
    videoAbsPath=files[0];
    const eng=path.resolve(v11Dir,"../../engine/src/episodes",epId,"timeline.json");
    timelineData=readJson(stat(eng)?eng:path.join(epPath,"02_导演与时间轴","timeline.json"));
  }
  const t=timelineData,ids=new Set();
  if(t?.episodeId!==epId||t.fps!==30||!(Number.isFinite(t.bpm)&&t.bpm>0)||!String(t.timingMode).startsWith("local-gsv-")
    ||!t.shots?.length||!t.shots.every(sh=>safeId(sh.shotId)&&!ids.has(sh.shotId)&&ids.add(sh.shotId)
      &&Number.isInteger(sh.beats)&&sh.beats>0&&Number.isInteger(sh.holdBeats??1)
      &&(sh.holdBeats??1)>=0&&(sh.holdBeats??1)<sh.beats))throw new Error(epId+": invalid final axis");
  const sec=t.shots.reduce((a,sh)=>a+sh.beats,0)*60/t.bpm;
  if(!Number.isFinite(t.totalSec)||Math.abs(t.totalSec-sec)>1/30||Math.round(sec*30)!==t.totalFrames)
    throw new Error(epId+": timebase mismatch");
  return {epId,epPath,scriptData,timelineData,videoAbsPath};
}
const lessons=epDirs.map(load);
if(args["dry-run"]){
  console.log(JSON.stringify({ok:true,dryRun:true,legacy,episodes:lessons.length}));process.exit(0);
}
// Stage first; if formatting fails inspect hidden staging, never overwrite existing courses.
fs.mkdirSync(base,{recursive:true});
const courseDir=fs.mkdtempSync(path.join(base,".v11-stage-"));
// 1. Format & import chapter knowledge base into Human + AI reading format
const kbSrc = path.join(v11Dir, "00_整章知识库");
const kbDst = path.join(courseDir, "00_知识库");
const planSrc = path.join(v11Dir, "04_0_分集策划表.md");
if (fs.existsSync(kbSrc)) {
  formatV11KnowledgeBase({
    courseId,
    courseTitle,
    kbSrcDir: kbSrc,
    kbDstDir: kbDst,
    planFile: planSrc
  });
}
if (fs.existsSync(planSrc)) {
  fs.copyFileSync(planSrc, path.join(courseDir, "00_分集策划表.md"));
}
const epCardsMap = getEpisodeCardHeadingsMap({ kbDstDir: kbDst, planFile: planSrc });

const episodesSummary = [];
let detectedCourseKind = args.kind === "skill" ? "skill" : (args.kind === "knowledge" ? "knowledge" : "");

for(const {epId,epPath,scriptData,timelineData,videoAbsPath} of lessons){
  if (!detectedCourseKind && (scriptData.courseKind === "skill" || scriptData.courseKind === "knowledge")) {
    detectedCourseKind = scriptData.courseKind;
  }

  const title = scriptData.title || timelineData.title || epId;
  // Compute shot timeline
  const bpm = Number(timelineData.bpm) || 120;
  const secPerBeat = 60 / bpm;
  const shots = Array.isArray(timelineData.shots) ? timelineData.shots : [];
  let cursorSec = 0;
  const shotLines = [];
  for (const sh of shots) {
    const startTs = fmtSec(cursorSec);
    const durBeats = Number(sh.beats);
    const text = (sh.subtitleText || sh.ttsText || "").replace(/\r?\n/g, " ").trim();
    const emphasis = Array.isArray(sh.emphasisWords) && sh.emphasisWords.length
      ? ` *(重点: ${sh.emphasisWords.join(" / ")})*`
      : "";
    if (text) {
      shotLines.push(`- [${startTs}] **${sh.shotId || ""}** ${text}${emphasis}`);
    }
    cursorSec += durBeats * secPerBeat;
  }

  const totalDurFormatted = fmtSec(timelineData.totalSec || cursorSec);
  const yamlPath = (p) => p.replace(/\\/g, "/");
  // V5.1: prefer exact coveredCards from 04_script.json, fallback to 04_0_分集策划表.md
  const cardHeadings = (Array.isArray(scriptData.coveredCards) && scriptData.coveredCards.length)
    ? resolveCardHeadingsByNames(kbDst, scriptData.coveredCards)
    : (epCardsMap[epId] || []);
  const cardEmbedBlock = cardHeadings.length
    ? [
        "---",
        "",
        `## 🧩 本集核心概念卡（${cardHeadings.length} 张 · 与总库单源同步）`,
        "",
        ...cardHeadings.flatMap((h) => [`![[00_知识库/03_概念卡#${h}]]`, ""])
      ]
    : [];

  // V5.1: collapsible new terms glossary block when provided in 04_script.json
  const termsList = Array.isArray(scriptData.terms) ? scriptData.terms.filter((t) => t && (t.term || t.fullName)) : [];
  const termsBlock = termsList.length
    ? [
        `> [!info]- 🏷️ 本集新术语速查（${termsList.length} 个 · 点击展开）`,
        ...termsList.map((t) => {
          const head = t.fullName && t.term && t.fullName !== t.term
            ? `**${t.fullName}**（${t.term}）`
            : `**${t.term || t.fullName}**`;
          const seg = t.firstSeg ? ` *(${t.firstSeg} 首次出现)*` : "";
          return `> - ${head}：${t.gloss || ""}${seg}`;
        }),
        ""
      ]
    : [];

  const seedPractice = (scriptData.courseKind === "skill" || detectedCourseKind === "skill")
    && scriptData.closureSeeds && typeof scriptData.closureSeeds.practiceTask === "string"
    ? scriptData.closureSeeds.practiceTask.trim()
    : "";

  // Pure-text structured reading lecture: prefer standalone 01_文稿/reading_note.md (decoupled from script),
  // fallback to legacy scriptData.readingNote for backward compatibility.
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
        ""
      ]
    : [];

  const rawProse = typeof scriptData.fullProse === "string" ? scriptData.fullProse.trim() : "";
  const proseBlock = readingNote
    ? (rawProse
        ? [
            "---",
            "",
            "> [!note]- 📄 完整口播散文稿（点击展开）",
            ...rawProse.split(/\r?\n/).map((line) => (line.trim() ? `> ${line}` : ">")),
            ""
          ]
        : [])
    : [
        "---",
        "",
        "## 📄 完整讲解稿",
        "",
        rawProse || "（暂无完整讲解稿）",
        ""
      ];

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
    ...proseBlock
  ].join("\n");

  fs.writeFileSync(path.join(courseDir, `${epId}.md`), md, "utf8");
  episodesSummary.push({ epId, title, totalDurFormatted, hasVideo: Boolean(videoAbsPath) });
}

// 4. Write course index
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
  "## 📚 本章知识库（V11 自动同步）",
  "",
  fs.existsSync(path.join(kbDst, "01_FRA原子清单.md")) ? "- [[00_知识库/01_FRA原子清单|01 · FRA 原子清单]]" : "",
  fs.existsSync(path.join(kbDst, "02_概念树.md")) ? "- [[00_知识库/02_概念树|02 · 概念树]]" : "",
  fs.existsSync(path.join(kbDst, "03_概念卡.md")) ? "- [[00_知识库/03_概念卡|03 · 概念卡]]" : "",
  fs.existsSync(path.join(courseDir, "00_分集策划表.md")) ? "- [[00_分集策划表|00 · 分集策划表]]" : "",
  ""
].filter((l) => l !== undefined).join("\n");

fs.writeFileSync(path.join(courseDir, "00_课程总览.md"), indexMd, "utf8");
if(stat(finalCourse))throw new Error("Refusing overwrite after staging");
fs.renameSync(courseDir,finalCourse);
console.log(`Imported ${episodesSummary.length} episodes into ${finalCourse}`);
