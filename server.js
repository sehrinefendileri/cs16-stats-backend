const path = require("node:path");
const express = require("express");

const hosted = process.env.VERCEL === "1";
if (hosted) {
  if (process.env.VERCEL_ENV !== "production") {
    throw new Error("Bu sürüm yalnızca Vercel Production ortamına açıktır.");
  }
  process.env.NODE_ENV = "production";
} else {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Yerel bilgisayarda production ortamında çalıştırma engellendi.");
  }
  const result = require("dotenv").config({
    path: path.join(__dirname, ".env.local"),
    override: true
  });
  if (result.error || !result.parsed?.DATABASE_URL || !result.parsed?.ADMIN_KEY) {
    throw new Error(".env.local içinde yerel DATABASE_URL ve ADMIN_KEY gerekli.");
  }
  process.env.NODE_ENV = "development";
  process.env.DISABLE_EXTERNAL_NOTIFICATIONS = "true";
}

const required = ["DATABASE_URL", "ADMIN_KEY"];
if (process.env.DISABLE_EXTERNAL_NOTIFICATIONS !== "true") {
  required.push("EMAIL_USER", "EMAIL_PASS", "EMAIL_TO");
}
for (const name of required) {
  if (!process.env[name]?.trim()) throw new Error("Eksik ayar: " + name);
}

const { pool, initDB } = require("./config/database");
const criticalAlert = require("./services/criticalAlert");
const { rateLimit, cleanRateMap } = require("./middleware/rateLimit");
const webRoutes = require("./routes/web");
const apiRoutes = require("./routes/api");
const adminRoutes = require("./routes/admin");

const app = express();

if (hosted) app.set("trust proxy", 1);

// --------------------------------------------------
// STATİK DOSYALAR
// --------------------------------------------------

const publicDirectory = path.join(__dirname, "public");

app.use(express.static(publicDirectory));

// Ana dizindeki background.jpeg dosyasına erişim.
// Orijinal URL korunur.
app.get("/background.jpeg", (req, res) => {
  res.sendFile(
    path.join(__dirname, "background.jpeg"),
    (err) => {
      if (err && !res.headersSent) {
        res.status(err.statusCode || 404).end();
      }
    }
  );
});

// --------------------------------------------------
// İSTEK SINIRLANDIRMA
// --------------------------------------------------

let nextCleanup = 0;

app.use((req, res, next) => {
  if (Date.now() >= nextCleanup) {
    cleanRateMap();
    nextCleanup = Date.now() + 60000;
  }

  if (!rateLimit(req)) {
    return res
      .status(429)
      .send("Çok fazla istek yolladınız. Lütfen biraz bekleyin.");
  }

  next();
});

// --------------------------------------------------
// SAĞLIK KONTROLÜ
// --------------------------------------------------

app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    return res.status(200).json({
      status: "ok"
    });

  } catch (error) {
    console.error(
      "Sağlık kontrolü hatası:",
      error.message
    );

    await criticalAlert("Veritabanı sağlık kontrolü");

    return res.status(500).json({
      status: "error"
    });
  }
});

// --------------------------------------------------
// ROTALAR
// --------------------------------------------------

app.use("/", webRoutes);
app.use("/api", apiRoutes);
app.use("/", adminRoutes);

// --------------------------------------------------
// KRİTİK HATA BİLDİRİMLERİ
// --------------------------------------------------

app.use(async (err, req, res, next) => {
  const status = err.statusCode || err.status;

  if (status >= 400 && status < 500) {
    return next(err);
  }

  console.error("Beklenmedik uygulama hatası", err.name);

  await criticalAlert("Uygulama isteği");

  if (res.headersSent) {
    return next(err);
  }

  return res.status(500).send("Sunucu hatası.");
});

// --------------------------------------------------
// VERCEL DIŞA AKTARIM
// --------------------------------------------------

module.exports = app;

// --------------------------------------------------
// YEREL SUNUCU
// --------------------------------------------------

if (!hosted && require.main === module) {
  const port = Number(process.env.PORT || 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Geçersiz PORT");
  }

  initDB().then(() => {
    app.listen(port, "127.0.0.1", () => {
      console.log("Yerel sunucu: http://127.0.0.1:" + port);
    });
  }).catch(async () => {
    console.error("Yerel PostgreSQL başlatılamadı. DATABASE_URL ayarını kontrol edin.");
    process.exitCode = 1;
    await pool.end();
  });
}