const { timingSafeEqual } = require("node:crypto");

function check(header, expected) {
  return (req, res, next) => {
    const key = Buffer.from(req.get(header) || "");
    const secret = Buffer.from(expected || "");
    if (!secret.length || key.length !== secret.length || !timingSafeEqual(key, secret)) {
      return res.status(403).send("Erişim Reddedildi");
    }
    next();
  };
}

const { ADMIN_KEY, CRON_SECRET } = process.env;
module.exports = check("x-api-key", ADMIN_KEY);
// Geçiş sırasında eksik veya hatalı Cron ayarı yönetici erişimini etkilemez.
const enabled = CRON_SECRET?.trim().length >= 32 && CRON_SECRET !== ADMIN_KEY;
module.exports.verifyCron = check("x-cron-key", enabled ? CRON_SECRET : "");
