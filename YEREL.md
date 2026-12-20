# Genel Sıralama yerel testi

GitHub'dan indirilen cs16-stats-backend-main klasörünün ayrı bir kopyasına ZIP içeriğini çıkarın. package.json ve server.js aynı dizinde olmalı. Kopyanın terminalinde aşağıdaki komutları sırayla çalıştırın.

    npm ci
    npm test

Projenin hedefi Node 26.x. Testler sahte anahtarlar ve örnek veriler kullanır. .env.local, PostgreSQL ve canlı erişim gerekmez. npm ci paketleri indirir. Testlerin kendisi yalnızca bilgisayar içindeki geçici HTTP sunucusuna bağlanır.

## İsteğe bağlı tarayıcı testi

Yalnızca bilgisayarda ayrı bir PostgreSQL test veritabanı hazırsa uygulayın. .env.example dosyasını .env.local olarak kopyalayın. DATABASE_URL değerini yerel cs16_test bağlantısıyla, ADMIN_KEY değerini yalnızca testte kullanılacak rastgele bir anahtarla doldurun. Anahtar üretmek için terminalde şu komut kullanılabilir.

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

npm start ile http://127.0.0.1:3000/ açılır. Başlatma yerel veritabanında eksik tabloları ve indeksi oluşturur. Boş veritabanında sıralama boş olabilir. Canlı oyuncular indirilmez. Ctrl+C ile durdurun. Vercel değişkenlerini veya Supabase bağlantısını bilgisayara kopyalamayın.

## İleride canlıya geçiş için notlar

Bu aşamada hiçbir panel ayarını değiştirmeyin. Bu sürüm Vercel'de yalnızca Production ortamını kabul eder. Preview ve vercel dev kapsam dışıdır. Production'da var olan tablolar kullanılır. DATABASE_URL ve ADMIN_KEY korunur. DISABLE_EXTERNAL_NOTIFICATIONS=true ise e-posta ayarları gerekmez. RENDER ve ENABLE_SCRAPER kullanılmaz. Dahili periyodik güncelleme yoktur. Mevcut GET /force-update ve x-api-key geçiş boyunca çalışır. Yönetici bekleme süresi ve 30 saniyelik sayfa önbelleği her sunucu örneğine özeldir. Aynı anda yazmayı önleyen işlem kilidi veritabanında paylaşılır.

Yeni sürüm yayınlanıp doğrulandıktan sonra ayrı bir rastgele anahtarı Vercel Production'da CRON_SECRET, Supabase Vault'ta CS16_CRON_SECRET olarak tanımlayın. En az 32 karakter kullanın ve ADMIN_KEY değerinden farklı tutun. Değişkenin yeni dağıtımda etkin olduğunu doğrulayın. Mevcut genel-siralama-guncelle görevinin zamanlamasını koruyun. İkinci görev eklemeyin. Eski SQL'i saklayıp yalnızca görevin SQL alanını aşağıdakiyle değiştirin.

```sql
SELECT net.http_post(
  url := 'https://cs16-stats-backend.vercel.app/cron/update',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'x-cron-key', (SELECT decrypted_secret FROM vault.decrypted_secrets
                   WHERE name = 'CS16_CRON_SECRET')
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 120000
);
```

Vercel'de POST /cron/update yanıtını kontrol edin. HTTP 200 ile updated veya unchanged beklenir. Değişiklik yoksa son veri zamanı aynı kalır. 403 anahtar reddi, 409 süren güncelleme, 500 işlem hatasıdır. Cron görevindeki Succeeded tek başına HTTP sonucunu doğrulamaz. Sorun olursa eski görev SQL'ine dönün. Anahtarları GitHub'a veya ekran görüntüsüne eklemeyin.
