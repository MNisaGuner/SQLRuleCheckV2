# SQL Kural Denetleyici — Proje Notları

## Amaç
MS SQL Server'daki bir sorguyu çalıştırıp her satırı AI modeli aracılığıyla
`rules.txt` dosyasındaki kurallara göre **ONAY / RED / İADE** olarak sınıflandırmak.

## Teknoloji Stack
| Katman | Teknoloji |
|---|---|
| Backend | Python 3.10+ · FastAPI · Uvicorn |
| Frontend | Vanilla HTML/CSS/JS (koyu tema, SSE ile canlı güncelleme) |
| Veritabanı | MS SQL Server (pyodbc) |
| AI Modeller | Claude (Anthropic) · OpenAI · Qwen · Ollama · Özel endpoint |

## Dosya Yapısı
```
sql-rule-checker/
├── main.py              ← FastAPI backend (SSE streaming)
├── requirements.txt     ← Python bağımlılıkları
├── .env.example         ← .env şablonu (kopyalayıp .env yapın)
├── rules.txt            ← Denetim kuralları (siz doldurun)
├── start.bat            ← Windows başlatma scripti
├── install.bat          ← Paket kurulum scripti
├── PROJECT_NOTES.md     ← Bu dosya
└── static/
    └── index.html       ← Tek sayfa frontend
```

## Kurulum
```bash
# 1. Bağımlılıkları kur
pip install -r requirements.txt

# ya da Windows'ta:
install.bat

# 2. .env dosyasını oluştur
copy .env.example .env
# .env içindeki DB_ değerlerini doldurun

# 3. rules.txt'i düzenle
# İçine kurallarınızı yazın

# 4. Uygulamayı başlat
python main.py
# ya da:
start.bat
```

## .env Yapılandırması
| Değişken | Açıklama |
|---|---|
| `DB_SERVER` | SQL Server adresi |
| `DB_PORT` | Port (varsayılan 1433) |
| `DB_DATABASE` | Veritabanı adı |
| `DB_USERNAME` / `DB_PASSWORD` | SQL kimlik bilgileri |
| `DB_TRUSTED_CONNECTION` | `yes` = Windows Auth |
| `DB_DRIVER` | ODBC sürücü adı |
| `SQL_QUERY` | Çalıştırılacak sorgu |
| `DEFAULT_PROVIDER` | Başlangıç model sağlayıcısı |
| `DEFAULT_MODEL` | Başlangıç model ID'si |
| `ANTHROPIC_API_KEY` | Claude API anahtarı |
| `OPENAI_API_KEY` | OpenAI API anahtarı |
| `QWEN_API_KEY` | Qwen API anahtarı |

## Desteklenen Modeller
- **Claude** (Anthropic): claude-sonnet-4-6, claude-opus-4-7, claude-haiku-4-5
- **OpenAI**: gpt-4o, gpt-4o-mini, gpt-3.5-turbo
- **Qwen** (Alibaba DashScope): qwen-max, qwen-plus, qwen-turbo
- **Ollama** (yerel): llama3.2, mistral, gemma2, qwen2.5 + manuel giriş
- **Özel**: herhangi bir OpenAI uyumlu endpoint + manuel model adı

## Model Değiştirme
UI'daki "Sağlayıcı" ve "Model" dropdown'larından anlık değiştirebilirsiniz.
Varsayılanı kalıcı değiştirmek için `.env` içindeki:
```
DEFAULT_PROVIDER=qwen
DEFAULT_MODEL=qwen-plus
```
satırlarını güncelleyin.

## SQL Sorgu Formatı
Sorgunun şu kolonları döndürmesi beklenir:
- `id` (veya `ID`)
- `LocationName`
- `SchemaName`
- `TableName`

Sonuç etiketi: `{id}-{LocationName}-{SchemaName}-{TableName}`

## Çıktı Formatı
```
ONAY: 1-Istanbul-dbo-Customers, 2-Ankara-staging-Orders
RED:  3-Izmir-unknown-Test
İADE: 4-Bursa--Products
```
Her satırın sağında **Kopyala** butonu bulunur.

## API Endpoint'leri
| Method | URL | Açıklama |
|---|---|---|
| GET | `/` | Frontend |
| GET | `/api/config` | .env'den varsayılan ayarlar |
| GET | `/api/models` | Desteklenen model listesi |
| GET | `/api/rules` | rules.txt içeriği |
| POST | `/api/run` | Sorgu çalıştır + kural denetle (SSE stream) |

## Notlar
- Model çağrıları **sıralı** yapılır (rate limit aşımını önlemek için).
- Model yanıtı `ONAY/RED/İADE` dışında bir şey dönerse **İADE** atanır.
- `rules.txt` boş veya yoksa uygulama hata verir.
- Ollama için `base_url` varsayılanı `http://localhost:11434/v1`.
