import { Redis } from "@upstash/redis";

// IPs blocked from the Telegram button. Blocks expire: home IPs get reassigned,
// and a forever-block would later hit a real client.
const BLOCK_SECONDS = 30 * 24 * 60 * 60;

const redis = Redis.fromEnv();
const key = (ip: string) => `blocked-ip:${ip}`;

export const isBlocked = async (ip: string) =>
  (await redis.exists(key(ip))) === 1;

export const setBlocked = async (ip: string, blocked: boolean) => {
  if (blocked) await redis.set(key(ip), Date.now(), { ex: BLOCK_SECONDS });
  else await redis.del(key(ip));
};

export const telegram = (method: string, body: object) =>
  fetch(
    `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

// The one button under each request: block that IP, or undo a block.
export const blockButton = (ip: string, blocked: boolean) => ({
  inline_keyboard: [
    [
      blocked
        ? {
            text: "✅ IP заблокирован · разблокировать",
            callback_data: `unblock:${ip}`,
          }
        : { text: "🚫 Заблокировать IP", callback_data: `block:${ip}` },
    ],
  ],
});
