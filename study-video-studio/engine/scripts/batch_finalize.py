#!/usr/bin/env python3
"""Study Video Studio · 官方本机串行批量出片队列（模式 A）.

沉淀自 Ch02 实战脚本：解决本机 GPT-SoVITS CPU 推理严禁并发的痛点，提供：
1. 进程互斥锁（禁止同时启动两个本地配音队列）；
2. 断点续跑（默认跳过已有有效 final_manifest.json 且 scriptSha256/MP4 一致的集）；
3. 自动拉起本机 gsv-tts 服务（svc.py ensure，可通过 --no-ensure-service 关闭）；
4. 逐集结构化日志与状态文件（_batch_finalize.log / _batch_finalize_status.json）；
5. --dry-run 预检队列，不启动语音服务也不修改文件。

用法（建议在 study-video-studio/engine 下用 GPT-SoVITS venv Python 运行）：
  python scripts/batch_finalize.py --chapter Ch02 --pack bio --preset ruanmei --speed 1.08
  python scripts/batch_finalize.py --chapter Ch02 --pack bio --episodes Ch02-E01,Ch02-E02 --dry-run
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE_ROOT = HERE.parent
STUDIO_ROOT = ENGINE_ROOT.parent
WORKBENCH_ROOT = STUDIO_ROOT.parent

sys.path.insert(0, str(HERE))
import local_gsv_finalize as fin  # noqa: E402

SAFE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$")


def discover_chapter_episodes(chapter_dir: Path, explicit: list[str] | None = None) -> list[str]:
    if explicit:
        eps = [e.strip() for e in explicit if e.strip()]
        for ep in eps:
            if not SAFE_ID_RE.fullmatch(ep):
                raise ValueError(f"非法集号: {ep}")
            if not (chapter_dir / ep / "01_文稿" / "04_script.json").is_file():
                raise FileNotFoundError(f"缺少文稿 04_script.json: {chapter_dir / ep}")
        return eps

    if not chapter_dir.is_dir():
        raise FileNotFoundError(f"章节目录不存在: {chapter_dir}")
    eps: list[str] = []
    for entry in sorted(chapter_dir.iterdir(), key=lambda p: p.name):
        if not entry.is_dir() or entry.name.startswith(("00_", "_", ".")):
            continue
        if (entry / "01_文稿" / "04_script.json").is_file():
            eps.append(entry.name)
    return eps


def is_episode_finalized(ep_dir: Path, ep_id: str, pack: str, preset: str) -> tuple[bool, str]:
    script_path = ep_dir / "01_文稿" / "04_script.json"
    deliv_dir = ep_dir / "04_成片交付"
    manifest_path = deliv_dir / "final_manifest.json"
    if not manifest_path.is_file():
        return False, "no_manifest"
    try:
        m = json.loads(manifest_path.read_text(encoding="utf-8"))
        if m.get("schema") != "wb.final.v1" or m.get("episodeId") != ep_id:
            return False, "invalid_manifest"
        if m.get("pack") != pack or m.get("preset") != preset:
            return False, "pack_or_preset_changed"
        if m.get("scriptSha256") != fin.sha256_of(script_path):
            return False, "script_changed"
        mp4_path = deliv_dir / str(m.get("video") or "")
        if not mp4_path.is_file() or fin.sha256_of(mp4_path) != m.get("videoSha256"):
            return False, "mp4_missing_or_changed"
        return True, "up_to_date"
    except Exception as exc:
        return False, f"manifest_error:{exc}"


def write_json_atomic(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Study Video Studio 官方本机串行批量出片队列")
    ap.add_argument("--chapter", required=True, help="章节目录名（位于 study-video-studio/workspace/<chapter>）")
    ap.add_argument("--pack", required=True, choices=["bio", "math", "psych"], help="学科包 ID")
    ap.add_argument("--episodes", default="", help="可选：逗号分隔的集号列表；省略则自动扫描整章")
    ap.add_argument("--preset", default="ruanmei", help="gsv-tts 角色 slug（默认 ruanmei）")
    ap.add_argument("--speed", type=float, default=1.08, help="gsv-tts 语速倍率（默认 1.08）")
    ap.add_argument("--render-mode", choices=["rerender", "fast-remux", "audio-only"], default="rerender")
    ap.add_argument("--force", action="store_true", help="忽略已有 final_manifest.json，强制重跑指定集")
    ap.add_argument("--no-ensure-service", action="store_true", help="跳过启动前 svc.py ensure")
    ap.add_argument("--timeout", type=int, default=3600, help="单集最大耗时秒数（默认 3600）")
    ap.add_argument("--stop-on-error", action="store_true", help="遇单集失败立刻中止队列（默认继续下一集并汇总失败）")
    ap.add_argument("--workspace-root", default="", help="可选：覆盖 workspace 根目录（供测试或外部目录使用）")
    ap.add_argument("--dry-run", action="store_true", help="仅预检队列与跳过状态，不启动服务也不执行渲染")
    args = ap.parse_args(argv)

    if not SAFE_ID_RE.fullmatch(args.chapter) or not SAFE_ID_RE.fullmatch(args.preset):
        raise ValueError("非法 chapter 或 preset 标识")

    ws_root = Path(args.workspace_root).resolve() if args.workspace_root else (STUDIO_ROOT / "workspace")
    chapter_dir = ws_root / args.chapter
    explicit = [x for x in args.episodes.split(",") if x.strip()] if args.episodes else None
    episodes = discover_chapter_episodes(chapter_dir, explicit)

    plan_run: list[dict] = []
    plan_skip: list[dict] = []
    for ep in episodes:
        ep_dir = chapter_dir / ep
        done, reason = is_episode_finalized(ep_dir, ep, args.pack, args.preset)
        if done and not args.force and args.render_mode != "audio-only":
            plan_skip.append({"episodeId": ep, "reason": reason})
        else:
            plan_run.append({"episodeId": ep, "reason": "forced" if args.force else reason})

    if args.dry_run:
        print(json.dumps({
            "ok": True,
            "dryRun": True,
            "chapter": args.chapter,
            "pack": args.pack,
            "preset": args.preset,
            "speed": args.speed,
            "renderMode": args.render_mode,
            "totalDiscovered": len(episodes),
            "toRun": plan_run,
            "skipped": plan_skip,
        }, ensure_ascii=False, indent=2))
        return 0

    if not plan_run:
        print(json.dumps({
            "ok": True,
            "chapter": args.chapter,
            "completed": [],
            "skipped": plan_skip,
            "failed": [],
            "message": "全部集次均已出片且与最新文稿一致，无需重跑。",
        }, ensure_ascii=False, indent=2))
        return 0

    lock_path = chapter_dir / "_batch_finalize.lock"
    log_path = chapter_dir / "_batch_finalize.log"
    status_path = chapter_dir / "_batch_finalize_status.json"
    try:
        fd = os.open(str(lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        raise SystemExit(
            f"❌ 检测到串行互斥锁已存在（严禁并发运行本机 CPU 配音）：{lock_path}\n"
            "若确认前一次进程已异常退出，请人工核对后删除该锁文件再重试。"
        )
    with os.fdopen(fd, "w", encoding="utf-8") as lf:
        lf.write(json.dumps({"pid": os.getpid(), "started": datetime.now().isoformat()}, ensure_ascii=False))

    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
    completed: list[dict] = []
    failed: list[dict] = []

    def log_line(msg: str) -> None:
        line = f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {msg}"
        print(line, file=sys.stderr, flush=True)
        with log_path.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")

    try:
        if not args.no_ensure_service:
            svc_script = WORKBENCH_ROOT / ".agents" / "skills" / "gsv-tts" / "scripts" / "svc.py"
            if not svc_script.is_file():
                raise FileNotFoundError(f"找不到 gsv-tts 服务脚本: {svc_script}")
            log_line("ENSURE_GSV_SERVICE ...")
            write_json_atomic(status_path, {
                "pid": os.getpid(),
                "state": "ensuring_service",
                "chapter": args.chapter,
                "updated": datetime.now().isoformat(),
            })
            subprocess.run(
                [sys.executable, "-X", "utf8", str(svc_script), "ensure"],
                cwd=str(WORKBENCH_ROOT),
                env=env,
                timeout=360,
                check=True,
            )

        for idx, item in enumerate(plan_run, 1):
            ep = item["episodeId"]
            t0 = time.time()
            log_line(f"START ({idx}/{len(plan_run)}) {ep} [mode={args.render_mode}, pack={args.pack}, preset={args.preset}]")
            write_json_atomic(status_path, {
                "pid": os.getpid(),
                "state": "running",
                "chapter": args.chapter,
                "currentEpisode": ep,
                "index": idx,
                "total": len(plan_run),
                "completedCount": len(completed),
                "failedCount": len(failed),
                "updated": datetime.now().isoformat(),
            })
            cmd = [
                sys.executable, "-X", "utf8", "-u",
                str(HERE / "local_gsv_finalize.py"),
                "--chapter", args.chapter,
                "--episode", ep,
                "--pack", args.pack,
                "--preset", args.preset,
                "--speed", str(args.speed),
                "--render-mode", args.render_mode,
            ]
            try:
                proc = subprocess.run(
                    cmd,
                    cwd=str(ENGINE_ROOT),
                    env=env,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=args.timeout,
                )
                elapsed = round(time.time() - t0, 1)
                if proc.returncode != 0:
                    err_tail = ((proc.stderr or "") + "\n" + (proc.stdout or "")).strip()[-800:]
                    log_line(f"FAILED {ep} ({elapsed}s): {err_tail}")
                    failed.append({"episodeId": ep, "elapsedSec": elapsed, "error": err_tail})
                    if args.stop_on_error:
                        break
                else:
                    log_line(f"DONE {ep} ({elapsed}s)")
                    completed.append({"episodeId": ep, "elapsedSec": elapsed})
            except subprocess.TimeoutExpired:
                elapsed = round(time.time() - t0, 1)
                log_line(f"TIMEOUT {ep} ({elapsed}s)")
                failed.append({"episodeId": ep, "elapsedSec": elapsed, "error": f"timeout>{args.timeout}s"})
                if args.stop_on_error:
                    break

        summary = {
            "ok": len(failed) == 0,
            "chapter": args.chapter,
            "pack": args.pack,
            "preset": args.preset,
            "renderMode": args.render_mode,
            "completed": completed,
            "skipped": plan_skip,
            "failed": failed,
            "finished": datetime.now().isoformat(),
        }
        write_json_atomic(status_path, {"state": "finished", **summary})
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return 0 if not failed else 1
    finally:
        lock_path.unlink(missing_ok=True)


if __name__ == "__main__":
    raise SystemExit(main())
