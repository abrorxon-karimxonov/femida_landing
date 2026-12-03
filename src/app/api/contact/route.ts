import { NextResponse } from "next/server";

// Telegram HTML parse mode: user input must not inject tags.
const field = (v: unknown, max: number) =>
  typeof v === "string"
    ? v.trim().slice(0, max).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    : "";

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  const body = await req.json().catch(() => null);
  const name = field(body?.name, 200);
  const phone = field(body?.phone, 50);
  if (!name || !phone) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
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
