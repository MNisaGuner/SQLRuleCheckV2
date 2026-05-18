import os
import json
import asyncio
from typing import AsyncGenerator, Optional
from fastapi import FastAPI
from fastapi.responses import HTMLResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="SQL Kural Denetleyici")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MODELS_CONFIG = {
    "claude": {
        "name": "Claude (Anthropic)",
        "models": [
            {"id": "claude-sonnet-4-6", "name": "Claude Sonnet 4.6"},
            {"id": "claude-opus-4-7", "name": "Claude Opus 4.7"},
            {"id": "claude-haiku-4-5-20251001", "name": "Claude Haiku 4.5"},
        ],
    },
    "openai": {
        "name": "OpenAI",
        "models": [
            {"id": "gpt-4o", "name": "GPT-4o"},
            {"id": "gpt-4o-mini", "name": "GPT-4o Mini"},
            {"id": "gpt-3.5-turbo", "name": "GPT-3.5 Turbo"},
        ],
    },
    "qwen": {
        "name": "Qwen (Alibaba)",
        "models": [
            {"id": "qwen-max", "name": "Qwen Max"},
            {"id": "qwen-plus", "name": "Qwen Plus"},
            {"id": "qwen-turbo", "name": "Qwen Turbo"},
        ],
    },
    "ollama": {
        "name": "Ollama (Yerel)",
        "models": [
            {"id": "llama3.2", "name": "Llama 3.2"},
            {"id": "llama3.1", "name": "Llama 3.1"},
            {"id": "mistral", "name": "Mistral"},
            {"id": "gemma2", "name": "Gemma 2"},
            {"id": "qwen2.5", "name": "Qwen 2.5 (Local)"},
        ],
    },
    "custom": {
        "name": "Özel (OpenAI Uyumlu)",
        "models": [
            {"id": "__custom__", "name": "Manuel model adı girin"},
        ],
    },
}


class RunRequest(BaseModel):
    sql_query: str
    provider: str
    model: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    custom_model_name: Optional[str] = None


def run_db_query(sql_query: str):
    import pyodbc

    server = os.getenv("DB_SERVER", "localhost")
    database = os.getenv("DB_DATABASE", "master")
    username = os.getenv("DB_USERNAME", "")
    password = os.getenv("DB_PASSWORD", "")
    driver = os.getenv("DB_DRIVER", "ODBC Driver 17 for SQL Server")
    trusted = os.getenv("DB_TRUSTED_CONNECTION", "no").lower() in ("yes", "true", "1")
    port = os.getenv("DB_PORT", "")

    server_str = f"{server},{port}" if port else server

    if trusted:
        conn_str = f"DRIVER={{{driver}}};SERVER={server_str};DATABASE={database};Trusted_Connection=yes"
    else:
        conn_str = f"DRIVER={{{driver}}};SERVER={server_str};DATABASE={database};UID={username};PWD={password}"

    conn = pyodbc.connect(conn_str, timeout=30)
    cursor = conn.cursor()
    cursor.execute(sql_query)
    columns = [desc[0] for desc in cursor.description]
    rows = cursor.fetchall()
    cursor.close()
    conn.close()
    return columns, rows


def call_model(provider: str, model: str, prompt: str, api_key: str = None, base_url: str = None) -> str:
    if provider == "claude":
        import anthropic

        key = api_key or os.getenv("ANTHROPIC_API_KEY", "")
        client = anthropic.Anthropic(api_key=key)
        message = client.messages.create(
            model=model,
            max_tokens=20,
            messages=[{"role": "user", "content": prompt}],
        )
        return message.content[0].text.strip().upper()

    elif provider in ("openai", "qwen", "ollama", "custom"):
        from openai import OpenAI

        if provider == "qwen":
            url = base_url or "https://dashscope.aliyuncs.com/compatible-mode/v1"
            key = api_key or os.getenv("QWEN_API_KEY", "")
        elif provider == "ollama":
            url = base_url or "http://localhost:11434/v1"
            key = api_key or "ollama"
        elif provider == "custom":
            url = base_url or os.getenv("CUSTOM_BASE_URL", "http://localhost:8080/v1")
            key = api_key or os.getenv("CUSTOM_API_KEY", "custom")
        else:
            url = base_url or None
            key = api_key or os.getenv("OPENAI_API_KEY", "")

        kwargs = {"api_key": key}
        if url:
            kwargs["base_url"] = url
        client = OpenAI(**kwargs)
        response = client.chat.completions.create(
            model=model,
            max_tokens=20,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.choices[0].message.content.strip().upper()

    return "İADE"


def classify_record(record: dict, rules: str, provider: str, model: str, api_key: str = None, base_url: str = None) -> str:
    record_str = "\n".join([f"  {k}: {v}" for k, v in record.items()])
    prompt = f"""Sen bir veri kalite denetleyicisisin. Aşağıdaki kurallara göre bu veritabanı kaydını değerlendir.

KURALLAR:
{rules}

KAYIT:
{record_str}

Sadece şu üç karardan birini ver (başka hiçbir şey yazma):
ONAY - Kayıt kurallara uygun
RED - Kayıt kurallara aykırı
İADE - Kayıt eksik veya düzeltilmesi gerekiyor

Cevap:"""

    try:
        result = call_model(provider, model, prompt, api_key, base_url)
        if "ONAY" in result:
            return "ONAY"
        elif "RED" in result:
            return "RED"
        elif "İADE" in result or "IADE" in result:
            return "İADE"
        return "İADE"
    except Exception as e:
        raise RuntimeError(f"Model hatası: {str(e)}")


def get_col(record: dict, *names: str) -> str:
    lower_map = {k.lower(): k for k in record}
    for name in names:
        if name in record:
            v = record[name]
            return "" if v is None else str(v)
        if name.lower() in lower_map:
            v = record[lower_map[name.lower()]]
            return "" if v is None else str(v)
    return ""


async def stream_run(request: RunRequest) -> AsyncGenerator[str, None]:
    base_dir = os.path.dirname(os.path.abspath(__file__))
    rules_path = os.path.join(base_dir, "rules.txt")

    if not os.path.exists(rules_path):
        yield f"data: {json.dumps({'type': 'error', 'message': 'rules.txt bulunamadı. Lütfen proje klasöründe rules.txt dosyasını oluşturun.'})}\n\n"
        return

    with open(rules_path, "r", encoding="utf-8") as f:
        rules = f.read().strip()

    if not rules:
        yield f"data: {json.dumps({'type': 'error', 'message': 'rules.txt boş. Lütfen denetim kurallarını ekleyin.'})}\n\n"
        return

    try:
        columns, rows = await asyncio.to_thread(run_db_query, request.sql_query)
    except Exception as e:
        yield f"data: {json.dumps({'type': 'error', 'message': f'Veritabanı hatası: {str(e)}'})}\n\n"
        return

    total = len(rows)
    yield f"data: {json.dumps({'type': 'start', 'total': total})}\n\n"

    model_id = request.custom_model_name or request.model

    for i, row in enumerate(rows):
        record = dict(zip(columns, row))

        id_val = get_col(record, "id", "ID", "Id")
        location = get_col(record, "LocationName", "locationname", "LOCATIONNAME")
        schema = get_col(record, "SchemaName", "schemaname", "SCHEMANAME")
        table = get_col(record, "TableName", "tablename", "TABLENAME")
        label = f"{id_val}-{location}-{schema}-{table}"

        yield f"data: {json.dumps({'type': 'progress', 'current': i + 1, 'total': total, 'label': label})}\n\n"

        try:
            status = await asyncio.to_thread(
                classify_record,
                record, rules,
                request.provider, model_id,
                request.api_key, request.base_url,
            )
        except Exception as e:
            yield f"data: {json.dumps({'type': 'row_error', 'label': label, 'message': str(e), 'current': i + 1, 'total': total})}\n\n"
            status = "İADE"

        yield f"data: {json.dumps({'type': 'result', 'label': label, 'status': status, 'current': i + 1, 'total': total})}\n\n"

    yield f"data: {json.dumps({'type': 'done', 'total': total})}\n\n"


@app.get("/api/models")
async def get_models():
    return MODELS_CONFIG


@app.get("/api/config")
async def get_config():
    return {
        "sql_query": os.getenv("SQL_QUERY", "SELECT id, LocationName, SchemaName, TableName FROM YourTable"),
        "default_provider": os.getenv("DEFAULT_PROVIDER", "claude"),
        "default_model": os.getenv("DEFAULT_MODEL", "claude-sonnet-4-6"),
    }


@app.get("/api/rules")
async def get_rules():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    rules_path = os.path.join(base_dir, "rules.txt")
    if not os.path.exists(rules_path):
        return {"rules": "", "exists": False}
    with open(rules_path, "r", encoding="utf-8") as f:
        content = f.read()
    return {"rules": content, "exists": True}


@app.post("/api/run")
async def run_check(request: RunRequest):
    return StreamingResponse(
        stream_run(request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/")
async def index():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    html_path = os.path.join(base_dir, "static", "index.html")
    with open(html_path, "r", encoding="utf-8") as f:
        return HTMLResponse(f.read())


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    print(f"\n  SQL Kural Denetleyici başlatılıyor → http://localhost:{port}\n")
    uvicorn.run(app, host="0.0.0.0", port=port, log_level="warning")
