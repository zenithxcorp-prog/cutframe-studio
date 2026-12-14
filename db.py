import base64
import hashlib
import hmac
import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STORAGE_DIR = BASE_DIR / "storage"
DB_PATH = STORAGE_DIR / "studio.db"
SECRET_KEY_PATH = STORAGE_DIR / ".secret.key"

def _now() -> str:
    return datetime.now(timezone.utc).isoformat()

def _get_master_key() -> bytes:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    if not SECRET_KEY_PATH.exists():
        SECRET_KEY_PATH.write_bytes(os.urandom(32))
        try:
            os.chmod(SECRET_KEY_PATH, 0o600)
        except OSError:
            pass
    return SECRET_KEY_PATH.read_bytes()

def encrypt_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    key = _get_master_key()
    nonce = os.urandom(16)
    data = plaintext.encode("utf-8")
    stream = bytearray()
    c = 0
    while len(stream) < len(data):
        stream.extend(hashlib.sha256(key + nonce + c.to_bytes(4, "big")).digest())
        c += 1
    cipher = bytes(a ^ b for a, b in zip(data, stream[:len(data)]))
    mac = hmac.new(key, nonce + cipher, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(nonce + mac + cipher).decode("ascii")

def decrypt_secret(token: str) -> str:
    if not token:
        return ""
    key = _get_master_key()
    raw = base64.urlsafe_b64decode(token.encode("ascii"))
    nonce, mac, cipher = raw[:16], raw[16:48], raw[48:]
    if not hmac.compare_digest(mac, hmac.new(key, nonce + cipher, hashlib.sha256).digest()):
        raise ValueError("Invalid encrypted credential")
    stream = bytearray()
    c = 0
    while len(stream) < len(cipher):
        stream.extend(hashlib.sha256(key + nonce + c.to_bytes(4, "big")).digest())
        c += 1
    return bytes(a ^ b for a, b in zip(cipher, stream[:len(cipher)])).decode("utf-8")

def mask_key(raw_key: str) -> str:
    return f"{raw_key[:4]}...{raw_key[-4:]}" if raw_key and len(raw_key) >= 8 else "****"

def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db() -> None:
    for sub in ["uploads", "keyframes", "renders", "subtitles"]:
        (STORAGE_DIR / sub).mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS providers (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, provider_type TEXT NOT NULL,
                api_key_enc TEXT NOT NULL, base_url TEXT DEFAULT '',
                vision_model TEXT NOT NULL, text_model TEXT NOT NULL,
                is_active INTEGER DEFAULT 0, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS style_profiles (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, version INTEGER DEFAULT 1,
                profile_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, mode TEXT DEFAULT 'B',
                style_profile_id TEXT, current_plan_json TEXT,
                chat_history_json TEXT DEFAULT '[]', status TEXT DEFAULT 'draft',
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS media_assets (
                id TEXT PRIMARY KEY, project_id TEXT NOT NULL, role TEXT DEFAULT 'raw_video',
                filename TEXT NOT NULL, file_path TEXT NOT NULL,
                metadata_json TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS render_jobs (
                id TEXT PRIMARY KEY, project_id TEXT NOT NULL, status TEXT DEFAULT 'queued',
                progress INTEGER DEFAULT 0, log TEXT DEFAULT '', output_path TEXT DEFAULT '',
                qa_report_json TEXT DEFAULT '{}', unsupported_json TEXT DEFAULT '[]',
                created_at TEXT NOT NULL
            );
        """)

def new_id() -> str:
    return str(uuid.uuid4())

def to_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)

def from_json(text: str, default=None):
    if not text:
        return default
    try:
        return json.loads(text)
    except Exception:
        return default
