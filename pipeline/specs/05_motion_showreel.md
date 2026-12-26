# Track 5 · 软件操作 / UI 动效讲解片 (`motion-showreel`)

> 适用场景：软件界面操作教程、工具工作流演示、UI 动效、动态排版、自由视觉风格讲解短片（例如 `cos-blender` Blender 三课）；**不适合**自带概念树/概念卡体系的学科原理动画（学科原理请走 Track 4 `study-video-studio`）。

---

## 一、制作流程（遵循 `.agents/skills/motion-showreel/SKILL.md`）

1. 在 `motion-projects/<slug>/` 按 `motion-showreel` 完整工作流完成：需求确认 → `brief.md` → 风格帧确认 → 制作与音频混音（支持独立 BGM/音效 + 口播时间轴 `narration.json`）→ 工作区预览确认 → 导出成片 MP4 与技术 QA。
2. 多章长片按章节组织（`chapters.json` + 每章 `audio/narration.json`），以便入库 Obsidian 时自动生成精准可点击 `[MM:SS]` 口播时间轴和右侧 AI 伴读上下文。

---

## 二、通用入库 Obsidian（支持单课 / 多课配置）

准备好一份课程清单 JSON（例如 `course-spec.json`）：

```json
{
  "course": "my-tool-tutorial",
  "title": "工具实操速成课",
  "kind": "skill",
  "accent": "amber",
  "overviewImage": "motion-projects/my-tool/overview.png",
  "lessons": [
    {
      "epId": "L01",
      "title": "第一课标题",
      "videoFile": "motion-projects/my-tool/out/L01.mp4",
      "projectDir": "motion-projects/my-tool-l01",
      "practiceTask": "可选：5-15 分钟最小动手练习"
    }
  ]
}
```

然后执行通用入库脚本（支持 `--dry-run` 预检，也支持 `--append` 安全追加新课而不覆盖已有学习笔记与进度）：

```powershell
node study-vault/_scripts/import_showreel_course.mjs --spec "<course-spec.json>" --dry-run
node study-vault/_scripts/import_showreel_course.mjs --spec "<course-spec.json>"
```

- 仅有一支单集 MP4 时，也可免写 JSON 直接传命令行参数：
  ```powershell
  node study-vault/_scripts/import_showreel_course.mjs --course <course-id> --title "<课名>" --video "<final.mp4>" --project "<motion-project-dir>" --kind skill --accent amber
  ```
