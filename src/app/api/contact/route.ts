import { NextResponse } from "next/server";

import { isPhone } from "@/shared/lib/phone";

// People need more than a few seconds to fill in the form; scripts don't.
const MIN_FILL_MS = 3000;

// Telegram HTML parse mode: user input must not inject tags.
const field = (v: unknown, max: number) =>
  typeof v === "string"
    ? v.trim().slice(0, max).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    : "";

// Cloudflare Turnstile: the widget in the form gives each visitor a one-time
// token, and Cloudflare tells us whether it is real and still unused.
const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const passedCaptcha = async (
  captcha: unknown,
  secret: string,
  ip: string | null,
) => {
  if (typeof captcha !== "string" || !captcha) return false;
  const res = await fetch(SITEVERIFY_URL, {
    method: "POST",
    body: new URLSearchParams({
      secret,
      response: captcha,
      ...(ip ? { remoteip: ip } : {}),
    }),
  });
  const result = await res.json().catch(() => null);
  return result?.success === true;
};

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const captchaSecret = process.env.TURNSTILE_SECRET_KEY;
  if (!token || !chatId || !captchaSecret) {
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  const body = await req.json().catch(() => null);
  // Bot traps: the form sends a hidden "website" field (always empty for people)
  // and how long it was open (missing when a script posts here directly).
  // A caught bot still gets "ok", so it has no reason to change and retry.
  const fillMs = Number(body?.fillMs);
  if (body?.website || !(fillMs >= MIN_FILL_MS)) {
    console.warn("[contact] dropped as bot", {
      website: Boolean(body?.website),
      fillMs,
    });
    return NextResponse.json({ ok: true });
  }

  const name = field(body?.name, 200);
  const phone = field(body?.phone, 50);
  if (!name || !isPhone(phone)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const ip = req.headers.get("x-real-ip");
  if (!(await passedCaptcha(body?.captcha, captchaSecret, ip))) {
    return NextResponse.json({ error: "Captcha failed" }, { status: 403 });
  }
  const topic = field(body?.topic, 300) || "Нет сообщения";
  const message = field(body?.message, 3000) || "Нет сообщения";

  const text = `📩 Получена новая форма:

👤 Имя: ${name}
📧 Телефон: ${phone}
📍 Тема: ${topic}
💬 Сообщение: ${message}`;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
  });

  if (!res.ok) {
    return NextResponse.json({ error: "Telegram error" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
