const sendTelegram = require("./telegram");

// Yalnızca sabit işlem adları kullanılır. İstek ve hata içeriği gönderilmez.
const nextAttempt = new Map();

module.exports = async function criticalAlert(operation) {
  const now = Date.now();
  if (now < (nextAttempt.get(operation) || 0)) return;
  nextAttempt.set(operation, now + 5 * 60_000);
  try {
    const result = await sendTelegram(
      "🔴 Genel Sıralama\n" + operation + " başarısız oldu. Vercel günlüklerini kontrol edin.",
      3000
    );
    if (!result?.sent) nextAttempt.set(operation, Date.now() + 60_000);
  } catch {
    nextAttempt.set(operation, Date.now() + 60_000);
    console.error("Kritik hata bildirimi gönderilemedi.");
  }
};
