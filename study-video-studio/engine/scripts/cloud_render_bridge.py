#!/usr/bin/env python3
"""Study Video Studio · 官方「本机配音 + 云端并行渲染桥」（模式 B）.

沉淀自 NeuroExam20261223 69 集大规模实战：
把本机 CPU 全部留给 GPT-SoVITS 严格串行配音（audio-only），把重负载 Remotion 视频渲染卸载到云端并行跑，
回流时用 PyAV + SHA256 做完整流解码与帧数/音画时长核验，通过后才原子发布终片 MP4 与 final_manifest.json。

子命令：
  1. pack       : 本机串行执行 audio-only 配音并打包 <EpId>.cloud-in.zip（含源码 + 混音 WAV + bridge.json）
  2. accept     : 验收单个 <EpId>.cloud-out.zip，校验 SHA256 / 1080p30 帧数 / 音轨时长，原子落盘 MP4 与 final_manifest.json
  3. accept-all : 批量验收 _render_bridge/ 下所有待回流的 *.cloud-out.zip
  4. status     : 查看某章节的出片进度（已完成 / 待云渲 / 待验收 / 未开始）
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE_ROOT = HERE.parent
STUDIO_ROOT = ENGINE_ROOT.parent
WORKBENCH_ROOT = STUDIO_ROOT.parent

sys.path.insert(0, str(HERE))
import local_gsv_finalize as fin  # noqa: E402

BRIDGE_SCHEMA = "wb.cloud-bridge.v1"
SAFE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$")
SOURCE_EXTS = {".ts", ".tsx", ".json", ".svg", ".css", ".png", ".jpg", ".jpeg", ".webp"}


def write_json_atomic(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def resolve_roots(args: argparse.Namespace) -> tuple[Path, Path, Path]:
    studio_root = Path(args.studio_root).resolve() if getattr(args, "studio_root", "") else STUDIO_ROOT
    engine_root = studio_root / "engine"
    ws_dir = studio_root / "workspace" / args.chapter
    bridge_dir = Path(args.bridge_dir).resolve() if getattr(args, "bridge_dir", "") else (ws_dir / "_render_bridge")
    return engine_root, ws_dir, bridge_dir


def list_chapter_episodes(ws_dir: Path, explicit: list[str] | None = None) -> list[str]:
    if explicit:
        eps = [e.strip() for e in explicit if e.strip()]
        for ep in eps:
            if not SAFE_ID_RE.fullmatch(ep):
                raise ValueError(f"非法集号: {ep}")
        return eps
    if not ws_dir.is_dir():
        raise FileNotFoundError(f"章节目录不存在: {ws_dir}")
    return [
        entry.name
        for entry in sorted(ws_dir.iterdir(), key=lambda p: p.name)
        if entry.is_dir()
        and not entry.name.startswith(("00_", "_", "."))
        and (entry / "01_文稿" / "04_script.json").is_file()
    ]


def build_cloud_in_zip(
    engine_root: Path,
    ws_dir: Path,
    bridge_dir: Path,
    chapter: str,
    ep_id: str,
    pack: str,
    preset: str,
    speed: float,
) -> tuple[Path, dict]:
    """将已完成 audio-only 校准的单集源码、混音 WAV 与哈希清单原子打包为 .cloud-in.zip."""
    ep_src = engine_root / "src" / "episodes" / ep_id
    tl_path = ep_src / "timeline.json"
    script_path = ws_dir / ep_id / "01_文稿" / "04_script.json"
    wav_path = engine_root / "public" / "audio" / f"{ep_id}_mix_48k.wav"

    for req in (ep_src / "Episode.tsx", tl_path, script_path, wav_path):
        if not req.is_file():
            raise FileNotFoundError(f"缺少打包必备文件: {req}")

    tl = json.loads(tl_path.read_text(encoding="utf-8"))
    if tl.get("episodeId") != ep_id or not tl.get("totalFrames") or not tl.get("hasAudioTrack"):
        raise ValueError(f"{ep_id}: timeline.json 尚未完成 audio-only 校准（缺少 totalFrames 或 hasAudioTrack）")

    meta = {
        "schema": BRIDGE_SCHEMA,
        "chapter": chapter,
        "episodeId": ep_id,
        "pack": pack,
        "preset": preset,
        "speed": speed,
        "expectedVideoName": f"{ep_id}_{preset}_1080p30.mp4",
        "scriptSha256": fin.sha256_of(script_path),
        "timelineSha256": fin.sha256_of(tl_path),
        "audioSha256": fin.sha256_of(wav_path),
        "frames": int(tl["totalFrames"]),
        "seconds": float(tl["totalSec"]),
        "createdAt": datetime.now().isoformat(timespec="seconds"),
    }

    bridge_dir.mkdir(parents=True, exist_ok=True)
    dest = bridge_dir / f"{ep_id}.cloud-in.zip"
    tmp = bridge_dir / f"{ep_id}.cloud-in.{os.getpid()}.tmp"
    try:
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=3) as zf:
            for f in sorted(ep_src.rglob("*")):
                if f.is_file() and f.suffix.lower() in SOURCE_EXTS:
                    zf.write(f, f.relative_to(engine_root).as_posix())
            zf.write(wav_path, wav_path.relative_to(engine_root).as_posix())
            zf.writestr("bridge.json", json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
        with zipfile.ZipFile(tmp, "r") as zf:
            bad = zf.testzip()
            if bad is not None:
                raise RuntimeError(f"ZIP 自检损坏: {bad}")
        os.replace(tmp, dest)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)

    write_json_atomic(bridge_dir / f"{ep_id}.audio-ready.json", meta)
    return dest, meta


def verify_video_stream_pyav(mp4_path: Path, expected_frames: int, expected_sec: float) -> None:
    """用 PyAV 验证 MP4 可完整解码、1080p30、帧数与音轨时长严丝合缝（避免 Windows ffmpeg 沙盒崩溃）."""
    import av

    with av.open(str(mp4_path), mode="r") as container:
        if not container.streams.video or not container.streams.audio:
            raise RuntimeError("MP4 缺少视频轨或音频轨")
        v = container.streams.video[0]
        a = container.streams.audio[0]
        if (v.width, v.height) != (1920, 1080) or int(round(float(v.average_rate))) != 30:
            raise RuntimeError(f"分辨率或帧率不符: {v.width}x{v.height}@{v.average_rate}")
        decoded = 0
        for _ in container.decode(video=0):
            decoded += 1
        if decoded != expected_frames:
            raise RuntimeError(f"实际解码帧数不符: {decoded} != {expected_frames}")
        if a.duration is None or abs(float(a.duration * a.time_base) - expected_sec) > 1 / 30:
            raise RuntimeError("音轨时长与校准总时长误差超过 1 帧")


def accept_cloud_zip(
    zip_path: Path,
    engine_root: Path,
    ws_dir: Path,
    pack_override: str = "",
    overwrite: bool = False,
    skip_video_decode_check: bool = False,
) -> dict:
    """校验云端返回的 .cloud-out.zip 并原子发布终片 MP4 与 final_manifest.json."""
    if not zip_path.is_file():
        raise FileNotFoundError(f"找不到云端回流包: {zip_path}")

    with zipfile.ZipFile(zip_path, "r") as zf:
        if "bridge.json" not in zf.namelist():
            raise ValueError(f"{zip_path.name}: 缺少 bridge.json")
        meta = json.loads(zf.read("bridge.json").decode("utf-8"))
        ep_id = str(meta.get("episodeId") or "")
        if not SAFE_ID_RE.fullmatch(ep_id):
            raise ValueError(f"非法 episodeId: {ep_id}")
        preset = str(meta.get("preset") or "ruanmei")
        if not SAFE_ID_RE.fullmatch(preset) or preset.casefold() == "preview":
            raise ValueError(f"非法 preset: {preset}")
        pack = pack_override or str(meta.get("pack") or "")
        if pack not in ("bio", "math", "psych"):
            raise ValueError(f"缺少合法 pack（bio/math/psych）: {pack}")

        tl_path = engine_root / "src" / "episodes" / ep_id / "timeline.json"
        script_path = ws_dir / ep_id / "01_文稿" / "04_script.json"
        wav_path = engine_root / "public" / "audio" / f"{ep_id}_mix_48k.wav"

        out_dir = ws_dir / ep_id / "04_成片交付"
        out_dir.mkdir(parents=True, exist_ok=True)
        video_name = f"{ep_id}_{preset}_1080p30.mp4"
        final_mp4 = out_dir / video_name
        final_manifest = out_dir / "final_manifest.json"
        if not overwrite and (final_manifest.exists() or final_mp4.exists()):
            raise FileExistsError(f"{ep_id}: 已存在终片或 final_manifest.json（确认替换请显式加 --overwrite）")

        if fin.sha256_of(script_path) != meta.get("scriptSha256"):
            raise RuntimeError(f"{ep_id}: 本地 04_script.json 在云渲期间已改变，拒绝合入")
        tl = json.loads(tl_path.read_text(encoding="utf-8"))
        tl_hash_ok = fin.sha256_of(tl_path) == meta.get("timelineSha256")
        if not tl_hash_ok and overwrite and final_manifest.is_file():
            # Prior accept removed `pendingVideo`; allow re-accept only if current timeline matches the approved manifest.
            prev_m = json.loads(final_manifest.read_text(encoding="utf-8"))
            if prev_m.get("scriptSha256") == meta.get("scriptSha256") and prev_m.get("timeline") == tl:
                tl_hash_ok = True
        if not tl_hash_ok:
            raise RuntimeError(f"{ep_id}: 本地 timeline.json 在云渲期间已改变，拒绝合入")
        if fin.sha256_of(wav_path) != meta.get("audioSha256"):
            raise RuntimeError(f"{ep_id}: 本地混音 WAV 在云渲期间已改变，拒绝合入")

        if int(tl.get("totalFrames", -1)) != int(meta.get("frames", -2)):
            raise RuntimeError(f"{ep_id}: timeline totalFrames 与 bridge.json 不一致")

        expected_v_hash = str(meta.get("videoSha256") or "")
        if not expected_v_hash:
            raise ValueError(f"{ep_id}: bridge.json 缺少 videoSha256")
        if video_name not in zf.namelist():
            raise ValueError(f"{zip_path.name}: 包内未找到预期视频文件 {video_name}")

        approved_tl = {k: v for k, v in tl.items() if k != "pendingVideo"}

        with tempfile.TemporaryDirectory(dir=out_dir, prefix=".cloud-stage-") as stage:
            staged_mp4 = Path(stage) / video_name
            with zf.open(video_name, "r") as src_f, staged_mp4.open("wb") as dst_f:
                shutil.copyfileobj(src_f, dst_f)

            actual_v_hash = fin.sha256_of(staged_mp4)
            if actual_v_hash != expected_v_hash:
                raise RuntimeError(f"{ep_id}: MP4 SHA256 校验失败 ({actual_v_hash} != {expected_v_hash})")

            if not skip_video_decode_check:
                verify_video_stream_pyav(staged_mp4, int(approved_tl["totalFrames"]), float(approved_tl["totalSec"]))

            fin.publish_manifest(staged_mp4, script_path, approved_tl, pack, preset, meta["scriptSha256"])

            staged_manifest = Path(stage) / "final_manifest.json"
            prev_backup = Path(stage) / "previous.mp4"
            if final_mp4.exists():
                os.replace(final_mp4, prev_backup)
            try:
                os.replace(staged_mp4, final_mp4)
                os.replace(staged_manifest, final_manifest)
            except BaseException:
                if prev_backup.exists():
                    os.replace(prev_backup, final_mp4)
                raise

        write_json_atomic(tl_path, approved_tl)

    return {
        "ok": True,
        "episodeId": ep_id,
        "pack": pack,
        "preset": preset,
        "frames": int(approved_tl["totalFrames"]),
        "seconds": float(approved_tl["totalSec"]),
        "video": str(final_mp4),
        "manifest": str(final_manifest),
    }


def cmd_pack(args: argparse.Namespace) -> int:
    engine_root, ws_dir, bridge_dir = resolve_roots(args)
    explicit = [x for x in args.episodes.split(",") if x.strip()] if args.episodes else None
    episodes = list_chapter_episodes(ws_dir, explicit)

    to_pack: list[str] = []
    skipped: list[dict] = []
    for ep in episodes:
        if not args.force and (ws_dir / ep / "04_成片交付" / "final_manifest.json").is_file():
            skipped.append({"episodeId": ep, "reason": "already_finalized"})
        elif not args.force and (bridge_dir / f"{ep}.cloud-in.zip").is_file():
            skipped.append({"episodeId": ep, "reason": "already_packed"})
        else:
            to_pack.append(ep)

    if args.dry_run:
        print(json.dumps({
            "ok": True,
            "dryRun": True,
            "chapter": args.chapter,
            "pack": args.pack,
            "preset": args.preset,
            "bridgeDir": str(bridge_dir),
            "toPack": to_pack,
            "skipped": skipped,
        }, ensure_ascii=False, indent=2))
        return 0

    if not to_pack:
        print(json.dumps({"ok": True, "packed": [], "skipped": skipped, "failed": []}, ensure_ascii=False, indent=2))
        return 0

    bridge_dir.mkdir(parents=True, exist_ok=True)
    lock_path = bridge_dir / "_bridge_pack.lock"
    try:
        fd = os.open(str(lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        raise SystemExit(f"❌ 云桥配音互斥锁已存在（严禁并发 CPU 配音）：{lock_path}")
    with os.fdopen(fd, "w", encoding="utf-8") as lf:
        lf.write(str(os.getpid()))

    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8", PYTHONUNBUFFERED="1")
    packed: list[dict] = []
    failed: list[dict] = []

    try:
        if not args.no_ensure_service and not args.skip_synth:
            svc_script = WORKBENCH_ROOT / ".agents" / "skills" / "gsv-tts" / "scripts" / "svc.py"
            subprocess.run(
                [sys.executable, "-X", "utf8", str(svc_script), "ensure"],
                cwd=str(WORKBENCH_ROOT),
                env=env,
                timeout=360,
                check=True,
            )

        for ep in to_pack:
            try:
                if not args.skip_synth:
                    subprocess.run(
                        [
                            sys.executable, "-X", "utf8", "-u",
                            str(HERE / "local_gsv_finalize.py"),
                            "--chapter", args.chapter,
                            "--episode", ep,
                            "--pack", args.pack,
                            "--preset", args.preset,
                            "--speed", str(args.speed),
                            "--render-mode", "audio-only",
                        ],
                        cwd=str(engine_root),
                        env=env,
                        timeout=args.timeout,
                        check=True,
                    )
                zip_out, meta = build_cloud_in_zip(
                    engine_root, ws_dir, bridge_dir, args.chapter, ep, args.pack, args.preset, args.speed
                )
                packed.append({"episodeId": ep, "zip": str(zip_out), "frames": meta["frames"], "seconds": meta["seconds"]})
            except Exception as exc:
                failed.append({"episodeId": ep, "error": str(exc)})
                write_json_atomic(bridge_dir / f"{ep}.failure.json", {
                    "episodeId": ep,
                    "error": str(exc),
                    "time": datetime.now().isoformat(timespec="seconds"),
                })

        print(json.dumps({"ok": not failed, "packed": packed, "skipped": skipped, "failed": failed}, ensure_ascii=False, indent=2))
        return 0 if not failed else 1
    finally:
        lock_path.unlink(missing_ok=True)


def cmd_accept(args: argparse.Namespace) -> int:
    engine_root, ws_dir, _ = resolve_roots(args)
    res = accept_cloud_zip(
        Path(args.zip).resolve(),
        engine_root,
        ws_dir,
        pack_override=args.pack or "",
        overwrite=args.overwrite,
    )
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


def cmd_accept_all(args: argparse.Namespace) -> int:
    engine_root, ws_dir, bridge_dir = resolve_roots(args)
    zips = sorted(bridge_dir.glob("*.cloud-out.zip")) if bridge_dir.is_dir() else []
    accepted: list[dict] = []
    skipped: list[dict] = []
    failed: list[dict] = []

    for zp in zips:
        try:
            res = accept_cloud_zip(zp, engine_root, ws_dir, pack_override=args.pack or "", overwrite=args.overwrite)
            accepted.append(res)
        except FileExistsError as exc:
            skipped.append({"zip": zp.name, "reason": str(exc)})
        except Exception as exc:
            failed.append({"zip": zp.name, "error": str(exc)})

    print(json.dumps({
        "ok": not failed,
        "chapter": args.chapter,
        "accepted": accepted,
        "skipped": skipped,
        "failed": failed,
    }, ensure_ascii=False, indent=2))
    return 0 if not failed else 1


def cmd_status(args: argparse.Namespace) -> int:
    _, ws_dir, bridge_dir = resolve_roots(args)
    episodes = list_chapter_episodes(ws_dir)
    finalized, cloud_out_ready, awaiting_cloud, not_started = [], [], [], []
    for ep in episodes:
        if (ws_dir / ep / "04_成片交付" / "final_manifest.json").is_file():
            finalized.append(ep)
        elif (bridge_dir / f"{ep}.cloud-out.zip").is_file():
            cloud_out_ready.append(ep)
        elif (bridge_dir / f"{ep}.cloud-in.zip").is_file():
            awaiting_cloud.append(ep)
        else:
            not_started.append(ep)
    print(json.dumps({
        "ok": True,
        "chapter": args.chapter,
        "total": len(episodes),
        "finalizedCount": len(finalized),
        "cloudOutPendingAcceptCount": len(cloud_out_ready),
        "awaitingCloudCount": len(awaiting_cloud),
        "notStartedCount": len(not_started),
        "cloudOutPendingAccept": cloud_out_ready,
        "awaitingCloud": awaiting_cloud,
        "notStarted": not_started,
    }, ensure_ascii=False, indent=2))
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Study Video Studio 本机配音 + 云端并行渲染桥")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_pack = sub.add_parser("pack", help="本机串行 audio-only 配音并生成 .cloud-in.zip")
    p_pack.add_argument("--chapter", required=True)
    p_pack.add_argument("--pack", required=True, choices=["bio", "math", "psych"])
    p_pack.add_argument("--episodes", default="")
    p_pack.add_argument("--preset", default="ruanmei")
    p_pack.add_argument("--speed", type=float, default=1.08)
    p_pack.add_argument("--bridge-dir", default="")
    p_pack.add_argument("--studio-root", default="")
    p_pack.add_argument("--timeout", type=int, default=900)
    p_pack.add_argument("--force", action="store_true")
    p_pack.add_argument("--no-ensure-service", action="store_true")
    p_pack.add_argument("--skip-synth", action="store_true", help="跳过语音合成，直接打包已校准音频与源码")
    p_pack.add_argument("--dry-run", action="store_true")

    p_acc = sub.add_parser("accept", help="验收单个 .cloud-out.zip 并原子发布终片")
    p_acc.add_argument("--chapter", required=True)
    p_acc.add_argument("--pack", default="", choices=["", "bio", "math", "psych"])
    p_acc.add_argument("--zip", required=True)
    p_acc.add_argument("--bridge-dir", default="")
    p_acc.add_argument("--studio-root", default="")
    p_acc.add_argument("--overwrite", action="store_true")

    p_all = sub.add_parser("accept-all", help="批量验收目录下全部 .cloud-out.zip")
    p_all.add_argument("--chapter", required=True)
    p_all.add_argument("--pack", default="", choices=["", "bio", "math", "psych"])
    p_all.add_argument("--bridge-dir", default="")
    p_all.add_argument("--studio-root", default="")
    p_all.add_argument("--overwrite", action="store_true")

    p_st = sub.add_parser("status", help="查看章节云桥出片状态")
    p_st.add_argument("--chapter", required=True)
    p_st.add_argument("--bridge-dir", default="")
    p_st.add_argument("--studio-root", default="")

    args = ap.parse_args(argv)
    if args.cmd == "pack":
        return cmd_pack(args)
    if args.cmd == "accept":
        return cmd_accept(args)
    if args.cmd == "accept-all":
        return cmd_accept_all(args)
    return cmd_status(args)


if __name__ == "__main__":
    raise SystemExit(main())
