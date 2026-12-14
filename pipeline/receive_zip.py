#!/usr/bin/env python3
"""Safe zip extraction helper for pipeline/receive.mjs (guards against zip-slip, symlinks, encrypted entries, and zip bombs)."""
from __future__ import annotations

import stat
import sys
import zipfile
from pathlib import Path

MAX_ENTRIES = 512
MAX_TOTAL_BYTES = 64 * 1024 * 1024
MAX_SINGLE_BYTES = 16 * 1024 * 1024


def safe_extract(zip_path: Path, dest_dir: Path) -> None:
    dest_resolved = dest_dir.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        entries = zf.infolist()
        if len(entries) > MAX_ENTRIES:
            raise ValueError(f"ZIP 条目数超限 ({len(entries)} > {MAX_ENTRIES})")
        total_size = sum(e.file_size for e in entries)
        if total_size > MAX_TOTAL_BYTES:
            raise ValueError(f"ZIP 解压总大小超限 ({total_size} > {MAX_TOTAL_BYTES})")

        # Preflight EVERY entry before writing any file
        planned: list[tuple[zipfile.ZipInfo, Path]] = []
        for entry in entries:
            if entry.flag_bits & 1:
                raise ValueError(f"拒绝加密 ZIP 条目: {entry.filename}")
            if entry.file_size > MAX_SINGLE_BYTES:
                raise ValueError(f"单文件超限: {entry.filename}")
            mode_type = stat.S_IFMT(entry.external_attr >> 16)
            if mode_type not in (0, stat.S_IFREG, stat.S_IFDIR):
                raise ValueError(f"拒绝符号链接或特殊文件条目: {entry.filename}")
            norm = entry.filename.replace("\\", "/")
            if norm.startswith("/") or ":" in norm or ".." in norm.split("/"):
                raise ValueError(f"非法 ZIP 路径 (Zip-Slip 拦截): {entry.filename}")
            if entry.is_dir() or norm.startswith("__MACOSX/") or norm.endswith(".DS_Store"):
                continue
            target = (dest_resolved / norm).resolve()
            if not str(target).startswith(str(dest_resolved)):
                raise ValueError(f"路径越界拦截: {entry.filename}")
            planned.append((entry, target))

        for entry, target in planned:
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(entry, "r") as src, open(target, "wb") as dst:
                dst.write(src.read())


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.stderr.write("Usage: python receive_zip.py <zip_path> <dest_dir>\n")
        raise SystemExit(2)
    try:
        safe_extract(Path(sys.argv[1]), Path(sys.argv[2]))
    except Exception as exc:
        sys.stderr.write(f"ZIP 安全校验失败: {exc}\n")
        raise SystemExit(1)
