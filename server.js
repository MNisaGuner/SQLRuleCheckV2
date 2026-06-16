'use strict';

const express = require('express');
const path    = require('path');
const fs      = require('fs');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Model listesi ────────────────────────────────────────────────────────────
const DEFAULT_MODELS = {
  claude: {
    name: 'Claude (Anthropic)',
    models: [
      { id: 'claude-sonnet-4-6',        name: 'Claude Sonnet 4.6' },
      { id: 'claude-opus-4-7',           name: 'Claude Opus 4.7'   },
      { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5'  },
    ],
  },
  openai: {
    name: 'OpenAI',
    models: [
      { id: 'gpt-4o',        name: 'GPT-4o'        },
      { id: 'gpt-4o-mini',   name: 'GPT-4o Mini'   },
      { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo' },
    ],
  },
  qwen: {
    name: 'Qwen (Alibaba)',
    models: [
      { id: 'qwen-max',   name: 'Qwen Max'   },
      { id: 'qwen-plus',  name: 'Qwen Plus'  },
      { id: 'qwen-turbo', name: 'Qwen Turbo' },
    ],
  },
  ollama: {
    name: 'Ollama (Yerel)',
    models: [
      { id: 'llama3.2',    name: 'Llama 3.2'         },
      { id: 'llama3.1',    name: 'Llama 3.1'         },
      { id: 'mistral',     name: 'Mistral'            },
      { id: 'gemma2',      name: 'Gemma 2'            },
      { id: 'qwen2.5',     name: 'Qwen 2.5'          },
      { id: '__custom__',  name: 'Diğer (manuel gir)' },
    ],
  },
  custom: {
    name: 'Özel (OpenAI Uyumlu)',
    models: [{ id: '__custom__', name: 'Manuel girin' }],
  },
};

function getModels() {
  const p = path.join(__dirname, 'models.json');
  if (fs.existsSync(p)) {
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (e) {
      console.error('Error reading models.json:', e.message);
    }
  }
  return DEFAULT_MODELS;
}

// ─── SQL Server sorgusu ───────────────────────────────────────────────────────
async function runQuery() {
  const mssql = require('mssql');

  const cfg = {
    server:   process.env.DB_SERVER   || 'localhost',
    port:     parseInt(process.env.DB_PORT || '1433'),
    database: process.env.DB_DATABASE || 'master',
    options: {
      encrypt:                process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_CERT !== 'false',
    },
    connectionTimeout: 30000,
    requestTimeout:    60000,
  };

  if (process.env.DB_TRUSTED_CONNECTION?.toLowerCase() === 'yes') {
    cfg.options.trustedConnection = true;
  } else {
    cfg.user     = process.env.DB_USERNAME;
    cfg.password = process.env.DB_PASSWORD;
  }

  const pool   = await mssql.connect(cfg);
  const result = await pool.request().query(process.env.SQL_QUERY);
  await pool.close();
  return result.recordset;
}

// ─── Model çağrısı ────────────────────────────────────────────────────────────
async function callModel(provider, modelId, prompt, apiKey, baseUrl) {
  // Claude — Anthropic REST API
  if (provider === 'claude') {
    const key = apiKey || process.env.ANTHROPIC_API_KEY || '';
    const res  = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key':         key,
        'anthropic-version': '2023-06-01',
        'content-type':      'application/json',
      },
      body: JSON.stringify({
        model:      modelId,
        max_tokens: 20,
        messages:   [{ role: 'user', content: prompt }],
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Claude API hatası');
    return data.content[0].text.trim().toUpperCase();
  }

  // OpenAI-uyumlu (openai / qwen / ollama / custom)
  const BASE = {
    openai: 'https://api.openai.com/v1',
    qwen:   'https://dashscope.aliyuncs.com/compatible-mode/v1',
    ollama: (baseUrl || 'http://localhost:11434').replace(/\/$/, '') + '/v1',
    custom: (baseUrl || process.env.CUSTOM_BASE_URL || 'http://localhost:8080/v1').replace(/\/$/, ''),
  };
  const KEY = {
    openai: apiKey || process.env.OPENAI_API_KEY || '',
    qwen:   apiKey || process.env.QWEN_API_KEY   || '',
    ollama: apiKey || 'ollama',
    custom: apiKey || process.env.CUSTOM_API_KEY || 'custom',
  };

  const endpoint = `${BASE[provider]}/chat/completions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${KEY[provider]}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      model:      modelId,
      max_tokens: 20,
      messages:   [{ role: 'user', content: prompt }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `${provider} API hatası`);
  return data.choices[0].message.content.trim().toUpperCase();
}

function parseResponse(raw) {
  const upper = raw.toUpperCase();
  let status;
  if (upper.includes('ONAY'))     status = 'ONAY';
  else if (upper.includes('RED')) status = 'RED';
  else                            status = 'İADE';

  const m = raw.match(/GEREKÇE[:\s]+([\s\S]*)/i);
  const reason = m ? m[1].trim() : '';
  return { status, reason };
}

function getCol(row, ...names) {
  const lm = {};
  for (const k of Object.keys(row)) lm[k.toLowerCase()] = k;
  for (const n of names) {
    if (row[n] !== undefined)       return String(row[n] ?? '');
    if (lm[n.toLowerCase()])        return String(row[lm[n.toLowerCase()]] ?? '');
  }
  return '';
}

// ─── API ──────────────────────────────────────────────────────────────────────
app.get('/api/models', (_req, res) => res.json(getModels()));

app.get('/api/config', (_req, res) => res.json({
  default_provider: process.env.DEFAULT_PROVIDER || 'claude',
  default_model:    process.env.DEFAULT_MODEL    || 'claude-sonnet-4-6',
}));

app.get('/api/rules', (_req, res) => {
  const p = path.join(__dirname, 'rules.txt');
  if (!fs.existsSync(p)) return res.json({ rules: '', exists: false });
  res.json({ rules: fs.readFileSync(p, 'utf8'), exists: true });
});

// SSE: sorguyu çalıştır + her satırı modelle denetle
app.post('/api/run', async (req, res) => {
  const { provider, model, api_key, base_url, custom_model_name } = req.body;

  const modelsConfig = getModels();
  const providerData = modelsConfig[provider];
  const modelObj = providerData?.models.find(m => m.id === model);

  const activeApiKey = modelObj?.apiKey || api_key;
  const activeBaseUrl = modelObj?.apiBase || base_url;

  res.setHeader('Content-Type',      'text/event-stream');
  res.setHeader('Cache-Control',     'no-cache');
  res.setHeader('Connection',        'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const send = obj => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  // rules.txt kontrolü
  const rulesPath = path.join(__dirname, 'rules.txt');
  if (!fs.existsSync(rulesPath)) {
    send({ type: 'error', message: 'rules.txt bulunamadı. Lütfen proje klasöründe oluşturun.' });
    return res.end();
  }
  const rules = fs.readFileSync(rulesPath, 'utf8').trim();
  if (!rules) {
    send({ type: 'error', message: 'rules.txt boş. Lütfen denetim kurallarını ekleyin.' });
    return res.end();
  }

  // SQL çalıştır
  let rows;
  try {
    rows = await runQuery();
  } catch (e) {
    send({ type: 'error', message: `Veritabanı hatası: ${e.message}` });
    return res.end();
  }

  const total   = rows.length;
  const modelId = custom_model_name || model;
  send({ type: 'start', total });

  for (let i = 0; i < rows.length; i++) {
    const row      = rows[i];
    const id       = getCol(row, 'id', 'ID', 'Id');
    const location = getCol(row, 'LocationName', 'LOCATIONNAME');
    const schema   = getCol(row, 'SchemaName',   'SCHEMANAME');
    const table    = getCol(row, 'TableName',    'TABLENAME');
    const hasStd   = id || location || schema || table;
    const label    = hasStd
      ? `${id}-${location}-${schema}-${table}`
      : `Kayit-${i + 1}`;

    send({ type: 'progress', current: i + 1, total, label });

    const recordStr = Object.entries(row)
      .map(([k, v]) => `  ${k}: ${v}`)
      .join('\n');

    const prompt = `Sen bir veri kalite denetleyicisisin. Aşağıdaki kurallara göre bu veritabanı kaydını değerlendir.

KURALLAR:
${rules}

KAYIT:
${recordStr}

Tam olarak aşağıdaki iki satır formatında cevap ver (başka hiçbir şey yazma):
KARAR: [ONAY veya RED veya İADE]
GEREKÇE: [Kararının kısa gerekçesi, 1-2 cümle]

Cevap:`;

    let status, reason = '';
    try {
      const raw = await callModel(provider, modelId, prompt, activeApiKey, activeBaseUrl);
      ({ status, reason } = parseResponse(raw));
    } catch (e) {
      status = 'İADE';
      reason = `Model hatası: ${e.message}`;
      send({ type: 'row_error', label, message: e.message, current: i + 1, total });
    }

    send({ type: 'result', label, status, reason, current: i + 1, total });
  }

  send({ type: 'done', total });
  res.end();
});

// ─── Başlat ───────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3000');
app.listen(PORT, () => {
  console.log(`\n  SQL Kural Denetleyici → http://localhost:${PORT}\n`);
});
