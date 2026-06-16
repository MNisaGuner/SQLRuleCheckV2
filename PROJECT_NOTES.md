# SQL Kural Denetleyici — Proje Notları

## Amaç
MS SQL Server'daki bir SQL sorgusunu çalıştırıp her satırı AI modeli aracılığıyla
`rules.txt` dosyasındaki kurallara göre **ONAY / RED / İADE** olarak sınıflandırmak.
Her karar için modelin **neden** o kararı verdiği de ayrıca gösterilir.

---

## Teknoloji Stack
| Katman | Teknoloji |
|---|---|
| Backend | Node.js (>=18) · Express.js |
| Frontend | Vanilla HTML/CSS/JS — koyu tema dashboard |
| Veritabanı | MS SQL Server (`mssql` paketi) |
| AI Modeller | Claude · OpenAI · Qwen · Ollama · Özel endpoint |
| Canlı güncelleme | SSE (Server-Sent Events) |

---

## Dosya Yapısı
```
sql-rule-checker/
├── server.js          ← Express backend + SSE + model çağrıları
├── package.json       ← Node.js bağımlılıkları
├── models.json        ← Aktif sağlayıcı/model listesi (DEFAULT_MODELS'ı ezer)
├── .env.example       ← .env şablonu (kopyalayıp .env yap, doldur)
├── .env               ← GİZLİ — git'e gitmez
├── rules.txt          ← Denetim kuralları (sen doldur)
├── .gitignore         ← node_modules ve .env hariç tutuluyor
├── start.bat          ← Windows başlatma scripti
├── install.bat        ← npm install scripti
├── PROJECT_NOTES.md   ← Bu dosya
└── public/
    └── index.html     ← Dashboard arayüzü
```

---

## Kurulum
```bash
# 1. Bağımlılıkları kur
npm install
# veya: install.bat

# 2. .env dosyası oluştur
copy .env.example .env
# .env içindeki değerleri doldur (DB bilgileri, API key)

# 3. rules.txt içine kuralları yaz

# 4. Uygulamayı başlat
node server.js
# veya: start.bat
# → http://localhost:3000
```

---

## .env Değişkenleri
| Değişken | Açıklama |
|---|---|
| `DB_SERVER` | SQL Server adresi (örn: `SRVDEV\YAKUT`) |
| `DB_PORT` | Port (varsayılan: 1433) |
| `DB_DATABASE` | Veritabanı adı |
| `DB_TRUSTED_CONNECTION` | `yes` → Windows Auth (kullanıcı adı/parola gerekmez) |
| `DB_USERNAME` / `DB_PASSWORD` | SQL kimlik bilgileri (`DB_TRUSTED_CONNECTION=no` ise) |
| `DB_ENCRYPT` | Şifreleme (varsayılan: false) |
| `DB_TRUST_CERT` | Sertifikaya güven (varsayılan: true) |
| `SQL_QUERY` | Çalıştırılacak sorgu (UI'da görünmez, arka planda çalışır) |
| `DEFAULT_PROVIDER` | Başlangıç model sağlayıcısı |
| `DEFAULT_MODEL` | Başlangıç model ID'si |
| `ANTHROPIC_API_KEY` | Claude API anahtarı |
| `OPENAI_API_KEY` | OpenAI API anahtarı |
| `QWEN_API_KEY` | Qwen API anahtarı |
| `CUSTOM_BASE_URL` | Özel endpoint URL'si |
| `CUSTOM_API_KEY` | Özel endpoint API anahtarı |
| `PORT` | Sunucu portu (varsayılan: 3000) |

### Windows Auth Örneği (.env)
```env
DB_SERVER=SRVDEV\YAKUT
DB_PORT=1433
DB_DATABASE=DataGov
DB_TRUSTED_CONNECTION=yes
DB_ENCRYPT=false
DB_TRUST_CERT=true
```
> Windows Auth kullanılırken `DB_USERNAME` ve `DB_PASSWORD` satırları boş bırakılabilir veya silinebilir.
> Node.js sunucusu hangi Windows kullanıcısıyla çalışıyorsa o kullanıcının yetkisiyle bağlanır.

---

## Desteklenen Modeller

### models.json ile Yönetim
Model listesi `models.json` dosyasından okunur. Bu dosya varsa `server.js` içindeki
varsayılan listeyi tamamen ezer. Dosya yoksa veya bozuksa varsayılan liste devreye girer.

**Örnek models.json:**
```json
{
  "claude": {
    "name": "Claude (Anthropic)",
    "models": [
      { "id": "claude-sonnet-4-6", "name": "Claude Sonnet 4.6" }
    ]
  },
  "custom": {
    "name": "Özel (OpenAI Uyumlu)",
    "models": [
      {
        "id": "/data/models--Qwen--Qwen3-235B-FP8",
        "name": "Qwen3-235B KT",
        "apiBase": "https://apisix-gateway-gpudtx.kuveytturk.com.tr/vllm-qwen3-235b-fp8/v1",
        "apiKey": "dummy"
      }
    ]
  }
}
```

> `apiBase` ve `apiKey` alanları modele özgü tanımlanabilir; tanımlanırsa `.env`'deki genel ayarları ezer.

### Varsayılan Desteklenen Sağlayıcılar (models.json yoksa)
| Sağlayıcı | Modeller |
|---|---|
| **Claude** (Anthropic) | claude-sonnet-4-6, claude-opus-4-7, claude-haiku-4-5 |
| **OpenAI** | gpt-4o, gpt-4o-mini, gpt-3.5-turbo |
| **Qwen** (Alibaba) | qwen-max, qwen-plus, qwen-turbo |
| **Ollama** (yerel) | llama3.2, mistral, gemma2, qwen2.5 + manuel giriş |
| **Özel** | Herhangi bir OpenAI uyumlu endpoint |

---

## SQL Sorgu Formatı

Sorgu herhangi bir formatta olabilir. Dönen kolonlar şunlara göre davranır:

- Eğer `id`, `LocationName`, `SchemaName`, `TableName` kolonları varsa → etiket bu kolonlardan oluşur.
- Bu kolonlar yoksa (örn: sadece `ScriptText` döndürülüyorsa) → etiket `Kayit-1`, `Kayit-2` şeklinde oluşturulur.

Her satırın tüm kolonu içeriği AI modeline gönderilir.

---

## Karar + Gerekçe Formatı

AI modeline her kayıt için şu formatta yanıt vermesi istenir:

```
KARAR: [ONAY veya RED veya İADE]
GEREKÇE: [Kararının kısa gerekçesi, 1-2 cümle]
```

Arayüzde her kayıt şu şekilde görünür:

```
✓ ONAY
  Kayit-1
    → Tüm alanlar dolu ve kurallara uygun.

↩ İADE
  Kayit-3
    → ScriptText alanı boş bırakılmış, içerik eksik.
```

Kopyala butonuna basıldığında etiket ve gerekçe birlikte kopyalanır.

---

## API Endpoint'leri
| Method | URL | Açıklama |
|---|---|---|
| `GET` | `/` | Frontend (dashboard) |
| `GET` | `/api/config` | .env'den varsayılan ayarlar |
| `GET` | `/api/models` | models.json veya varsayılan model listesi |
| `GET` | `/api/rules` | rules.txt içeriği |
| `POST` | `/api/run` | SQL çalıştır + kural denetle (SSE stream) |

---

## Önemli Notlar
- SQL sorgusu **sadece .env'den** okunur, arayüzde gösterilmez.
- **Denetle** butonuna basılınca sorgu çalışır, her satır modele gönderilir.
- Model çağrıları **sıralı** yapılır (rate limit aşımını önler).
- Model yanıtı `ONAY/RED/İADE` içermiyorsa otomatik **İADE** atanır.
- `rules.txt` boş veya yoksa uygulama hata mesajı gösterir.
- `node_modules/` ve `.env` dosyası **git'e gitmez** (.gitignore ile korunur).

---

## GitHub
Repo: https://github.com/MNisaGuner/SQLRuleCheck

Başka bilgisayarda kullanmak için:
```bash
# GitHub'dan klonla:
git clone https://github.com/MNisaGuner/SQLRuleCheck.git
cd SQLRuleCheck
npm install

# .env dosyasını oluştur ve doldur:
copy .env.example .env
# Not: .env git'e gitmez, elle doldurman gerekir

# Başlat:
node server.js
# → http://localhost:3000
```

### .env'de Doldurulması Gereken Alanlar (diğer PC)
```env
DB_SERVER=SRVDEV\YAKUT
DB_PORT=1433
DB_DATABASE=DataGov
DB_TRUSTED_CONNECTION=yes
SQL_QUERY=SELECT T7.ScriptText FROM ...  ← tam sorguyu buraya yapıştır
DEFAULT_PROVIDER=custom
DEFAULT_MODEL=/data/models--Qwen--Qwen3-235B-FP8
CUSTOM_BASE_URL=https://apisix-gateway-gpudtx.kuveytturk.com.tr/vllm-qwen3-235b-fp8/v1
CUSTOM_API_KEY=dummy
```
