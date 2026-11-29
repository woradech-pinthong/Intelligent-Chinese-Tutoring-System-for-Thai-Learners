"""ค่าตั้งจาก env — อ่านจาก environment ก่อน แล้วค่อย apps/api/.env (ไฟล์นี้ไม่ commit)"""
import os
from pathlib import Path


def _load_env() -> dict:
    env = {}
    p = Path(__file__).resolve().parent.parent / ".env"
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


ENV = _load_env()


def get(name: str, default: str | None = None) -> str | None:
    return os.environ.get(name) or ENV.get(name) or default


DB_URL = get("SUPABASE_DB_URL")
