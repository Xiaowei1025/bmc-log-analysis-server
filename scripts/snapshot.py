"""Offline backup for the default SQLite and uploads layout."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]


def inventory(folder):
    hashes = {}
    for path in folder.rglob("*"):
        if path.is_symlink():
            raise ValueError("拒绝符号链接")
        if path.is_file() and path != folder / "manifest.json":
            digest = hashlib.sha256()
            with path.open("rb") as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b""):
                    digest.update(block)
            hashes[str(path.relative_to(folder))] = digest.hexdigest()
    return hashes


def verify(folder):
    expected = json.loads((folder / "manifest.json").read_text())
    if inventory(folder) != expected["files"]:
        raise ValueError("备份文件缺失、增加或损坏")
    with closing(sqlite3.connect((folder / "data/bmc_hub.db").as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)] or db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("数据库一致性检查失败")
        for table, column in (("analyses", "storage_path"), ("case_imports", "storage_path"),
                              ("tools", "logo_path"), ("tool_versions", "file_path")):
            for row_id, value in db.execute(f"SELECT id,{column} FROM {table}"):
                if value:
                    relative = Path(value).relative_to(Path(expected["root"]) / "uploads")
                    if ".." in relative.parts or not (folder / "uploads" / relative).is_file():
                        raise ValueError(f"附件缺失 {table} #{row_id}")


def backup(root, folder):
    if folder.is_relative_to(root) or os.getenv("DATABASE_PATH"):
        raise ValueError("仅支持默认数据库，目标须在工程外")
    folder.mkdir(mode=0o700)
    (folder / "data").mkdir()
    with closing(sqlite3.connect((root / "data/bmc_hub.db").as_uri() + "?mode=ro", uri=True)) as src:
        with closing(sqlite3.connect(folder / "data/bmc_hub.db")) as dest:
            src.backup(dest)
    shutil.copytree(root / "uploads", folder / "uploads", symlinks=True)
    (folder / "manifest.json").write_text(json.dumps({"root": str(root), "files": inventory(folder)}))
    verify(folder)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["backup-offline", "verify"])
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    target = args.folder.resolve()
    if args.action == "backup-offline":
        backup(ROOT, target)
    else:
        verify(target)
    print("备份校验通过", target)
