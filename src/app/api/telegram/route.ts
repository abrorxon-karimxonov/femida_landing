import { NextResponse } from "next/server";

import { blockButton, setBlocked, telegram } from "../_lib/blocklist";

const IP = /^[0-9a-fA-F:.]{3,45}$/;

// Telegram calls this when someone taps the block button under a request.
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (
    !secret ||
    req.headers.get("x-telegram-bot-api-secret-token") !== secret
  ) {
    return new NextResponse(null, { status: 401 });
  }

  const query = (await req.json().catch(() => null))?.callback_query;
  const data = String(query?.data ?? "");
  const split = data.indexOf(":"); // IPv6 has colons: split on the first one only
  const action = data.slice(0, split);
  const ip = data.slice(split + 1);
  // Only taps in our own chat count; anything else is ignored.
  if (
    String(query?.message?.chat?.id) !== process.env.TELEGRAM_CHAT_ID ||
    !["block", "unblock"].includes(action) ||
    !IP.test(ip)
  ) {
    return NextResponse.json({ ok: true });
  }

  const blocked = action === "block";
  await setBlocked(ip, blocked);
  await telegram("answerCallbackQuery", {
    callback_query_id: query.id,
    text: blocked
      ? `IP ${ip} заблокирован на 30 дней`
      : `IP ${ip} разблокирован`,
  });
  await telegram("editMessageReplyMarkup", {
    chat_id: query.message.chat.id,
    message_id: query.message.message_id,
    reply_markup: blockButton(ip, blocked),
  });
  return NextResponse.json({ ok: true });
}

// One-time setup after deploy: open /api/telegram?setup=<TELEGRAM_WEBHOOK_SECRET>.
// Points the bot's button taps at this route.
export async function GET(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || new URL(req.url).searchParams.get("setup") !== secret) {
    return new NextResponse(null, { status: 404 });
  }
  const before = await (await telegram("getWebhookInfo", {})).json();
  const set = await (
    await telegram("setWebhook", {
      url: new URL("/api/telegram", req.url).href,
      secret_token: secret,
      allowed_updates: ["callback_query"],
    })
  ).json();
  return NextResponse.json({ before: before.result?.url ?? null, set });
}
