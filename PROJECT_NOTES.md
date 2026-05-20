# SQL Kural Denetleyici — Proje Notları

## Amaç
MS SQL Server'daki bir SQL sorgusunu çalıştırıp her satırı AI modeli aracılığıyla
`rules.txt` dosyasındaki kurallara göre **ONAY / RED / İADE** olarak sınıflandırmak.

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
| `DB_SERVER` | SQL Server adresi |
| `DB_PORT` | Port (varsayılan: 1433) |
| `DB_DATABASE` | Veritabanı adı |
| `DB_USERNAME` / `DB_PASSWORD` | SQL kimlik bilgileri |
| `DB_TRUSTED_CONNECTION` | `yes` → Windows Auth |
| `DB_ENCRYPT` | Şifreleme (varsayılan: false) |
| `DB_TRUST_CERT` | Sertifikaya güven (varsayılan: true) |
| `SQL_QUERY` | Çalıştırılacak sorgu (UI'da görünmez, arka planda çalışır) |
| `DEFAULT_PROVIDER` | Başlangıç model sağlayıcısı |
| `DEFAULT_MODEL` | Başlangıç model ID'si |
| `ANTHROPIC_API_KEY` | Claude API anahtarı |
| `OPENAI_API_KEY` | OpenAI API anahtarı |
| `QWEN_API_KEY` | Qwen API anahtarı |
| `CUSTOM_BASE_URL` | Özel endpoint URL'si |
| `PORT` | Sunucu portu (varsayılan: 3000) |

---

## Desteklenen Modeller
| Sağlayıcı | Modeller |
|---|---|
| **Claude** (Anthropic) | claude-sonnet-4-6, claude-opus-4-7, claude-haiku-4-5 |
| **OpenAI** | gpt-4o, gpt-4o-mini, gpt-3.5-turbo |
| **Qwen** (Alibaba) | qwen-max, qwen-plus, qwen-turbo |
| **Ollama** (yerel) | llama3.2, mistral, gemma2, qwen2.5 + manuel giriş |
| **Özel** | Herhangi bir OpenAI uyumlu endpoint |

Model değiştirmek için UI'daki **Sağlayıcı** ve **Model** dropdown'larını kullan.
Varsayılanı kalıcı değiştirmek için `.env` içindeki `DEFAULT_PROVIDER` ve `DEFAULT_MODEL` satırlarını güncelle.

---

## SQL Sorgu Formatı
Sorgunun döndürmesi beklenen kolonlar:
- `id`
- `LocationName`
- `SchemaName`
- `TableName`

Her satır için oluşturulan etiket: `{id}-{LocationName}-{SchemaName}-{TableName}`

---

## Çıktı Formatı
```
ONAY: 1-Istanbul-dbo-Customers, 2-Ankara-staging-Orders
RED:  3-Izmir-unknown-Test
İADE: 4-Bursa--Products
```
Her grup için ayrı **Kopyala** butonu var.

---

## API Endpoint'leri
| Method | URL | Açıklama |
|---|---|---|
| `GET` | `/` | Frontend (dashboard) |
| `GET` | `/api/config` | .env'den varsayılan ayarlar |
| `GET` | `/api/models` | Desteklenen model listesi |
| `GET` | `/api/rules` | rules.txt içeriği |
| `POST` | `/api/run` | SQL çalıştır + kural denetle (SSE stream) |

---

## Önemli Notlar
- SQL sorgusu **sadece .env'den** okunur, arayüzde gösterilmez.
- **Denetle** butonuna basılınca sorgu çalışır, her satır modele gönderilir.
- Model çağrıları **sıralı** yapılır (rate limit aşımını önler).
- Model yanıtı `ONAY/RED/İADE` dışında bir şey dönerse otomatik **İADE** atanır.
- `rules.txt` boş veya yoksa uygulama hata mesajı gösterir.
- `node_modules/` ve `.env` dosyası **git'e gitmez** (.gitignore ile korunur).

---

## GitHub
Repo: https://github.com/MNisaGuner/SQLRuleCheck

Başka bilgisayarda kullanmak için:
```bash
# ZIP ile aktarıldıysa:
npm install
copy .env.example .env   # doldurun
node server.js

# GitHub erişimi varsa:
git clone https://github.com/MNisaGuner/SQLRuleCheck.git
cd SQLRuleCheck
npm install
copy .env.example .env
node server.js
```
