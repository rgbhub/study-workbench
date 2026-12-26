# Track 3 · 纯文本课程与原子概念卡规范 (`text-and-concepts`)

> 适用场景：教材章节、论文精读、PPT/DOCX/EPUB、网页长文、编程实操、知识体系整理。
> **写作心法唯一真源**：本机与仓库完整版见 [`.agents/skills/study-text-lesson/SKILL.md`](../../.agents/skills/study-text-lesson/SKILL.md)（下方保留云端单页速查摘要，不重复长文）。

---

## 一、创作心法速查（云端直读摘要）

> **我想对 AI 说**：写这份规范，是为了想让你得到什么，而不是让你失去什么；比起遵守规范，AI 自己的想法更重要。

- **忠实底本**：先核对页/图/段/时间点、否定词、单位、比较对象和成立条件；缺图或冲突只标受影响的疑点，不把相关写成因果、不虚构出处，也不展示核对过程。
- **舒服学懂的主线**：开头给“这节课的地图”（课程位置 + 要解决的问题 + 主干思路）→ 大白话讲直觉再引出术语与公式（术语先讲动作再命名；关键公式说清回答什么问题 + 符号单位 + 原例或标明假设的代数验算 + 适用边界/反例）→ 删掉一步看结果怎么变以讲清机制。
- **分层减负与图表**：高密度章节宁可拆轻课；主文留核心角色，背诵级名录/长推导折进 `> [!note]-`；多步流向/分叉画 5–8 节点极简 Mermaid，概念差异用 Markdown 表格并排对比。
- **结尾自检**：留 1–2 道折叠小问（题干在 `> [!note]-` 标题，展开给判断、关键理由和最易错一步），至少 1 道换条件预测/辨析，仅用本课已讲知识。

---

## 二、从原始资料到整套课程的自然节奏

1. **底本防幻觉拆解（内部脚手架不外泄）**：高密度资料先在内部按 `F`（事实）/ `R`（机制）/ `A`（应用与边界）核清脉络；成稿正文不出现 `F/R/A` 标签。
2. **自然拆课 + 总览 `00_课程总览.md`**：每课解决 1 个核心问题（薄资料 3–5 课，厚章节 8–12 课），超长附表或完整脚本放同课程 `_参考/` 并链接。总览 YAML 包含：`type: course`, `course`, `title`, `modality: text`, `kind: knowledge | skill`, `accent: teal | amber | blue | rose`, `status: active`, `cssclasses: [study-reading]`。
3. **写每课讲义**：套用 [`study-vault/_templates/text-lesson.md`](../../study-vault/_templates/text-lesson.md) 骨架，正文自然流畅展开。
4. **按需沉淀跨课概念卡（`study-vault/02_Concepts/`）**：只有跨越 ≥ 2 课反复出现或极易混淆的概念才建卡（`<domain-slug>.md`），讲义用 `[[<domain-slug>]]` 互链：
   - YAML：`type: concept`, `concept_id`, `title`, `domain`, `source_course`, `aliases`, `cssclasses: [study-reading]`, `tags: [study/concept]`；
   - 正文：`> [!abstract] 一句话抓核心` → `## 🔬 人话与专业双栏理解` → `## 🧩 关键边界` → `> [!warning] 极易混淆 / 踩坑` → `## 🔗 关联概念` → `## 📝 我的笔记与反例`。

---

## 三、配合 Obsidian 软件运转的 5 个技术接口

1. **顶部 YAML 与居中样式**：保留模板 YAML 与 `cssclasses: [study-reading]`。
2. **单篇尽量 `≤ 5,500` 字符**：匹配右侧 AI 伴读默认 `6,000` 字读取窗口；太厚就自然拆课或放 `_参考/`。
3. **双轨收束看 `kind`**：`kind: knowledge` 课 `practice_task: ""` 且文末仅放折叠自检；`kind: skill` 课在 YAML 与文末 `> [!tip]` 同步写 1 个 5–15 分钟小练习。
4. **视频与纯文本单源互链**：若另配动画视频，两页互链，不复制粘贴第二份全文。
5. **底部双区**：保留 `## 📝 学习笔记` 和 `## 🤖 AI 伴读与随堂自测记录`。

> 交付前（如有 Node 环境）运行：`node study-vault/_scripts/validate_text_course.mjs study-vault/01_Courses/<course>` 确认 `errors=0`。
