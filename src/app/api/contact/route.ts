import { NextResponse } from "next/server";

import { blockButton, isBlocked, telegram } from "../_lib/blocklist";

// People need more than a few seconds to fill in the form; scripts don't.
const MIN_FILL_MS = 3000;

// Telegram HTML parse mode: user input must not inject tags.
const field = (v: unknown, max: number) =>
  typeof v === "string"
    ? v
        .trim()
        .slice(0, max)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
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

const row = (label: string, value: string) =>
  `<tr><th align="left">${label}</th><td align="left">${value}</td></tr>`;

const decode = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

const device = (ua: string) => {
  const os =
    /iPhone|iPad/.exec(ua)?.[0] ||
    (/Android/.test(ua) && "Android") ||
    (/Windows/.test(ua) && "Windows") ||
    (/Mac OS X/.test(ua) && "macOS") ||
    (/Linux/.test(ua) && "Linux");
  const browser =
    (/YaBrowser/.test(ua) && "Яндекс") ||
    (/Edg\//.test(ua) && "Edge") ||
    (/OPR\//.test(ua) && "Opera") ||
    (/Firefox\//.test(ua) && "Firefox") ||
    (/Chrome\//.test(ua) && "Chrome") ||
    (/Safari\//.test(ua) && "Safari");
  return [os, browser].filter(Boolean).join(" · ");
};

// What we know about the sender: Vercel headers (IP, place) and what the form
// sent from the browser (page, referrer, screen, time zone, fill time).
const visitor = (req: Request, body: Record<string, unknown> | null) => {
  const h = (name: string) => req.headers.get(name) ?? "";
  const ua = h("user-agent");
  const place = [
    decode(h("x-vercel-ip-city")),
    decode(h("x-vercel-ip-country-region")),
    h("x-vercel-ip-country"),
  ]
    .filter(Boolean)
    .join(", ");
  const rows: [string, string][] = [
    ["IP", h("x-real-ip") && `<code>${field(h("x-real-ip"), 64)}</code>`],
    [
      "Место",
      [field(place, 120), field(h("x-vercel-ip-timezone"), 60)]
        .filter(Boolean)
        .join(" · "),
    ],
    ["Устройство", field(device(ua), 60)],
    ["Язык", field(h("accept-language").split(",")[0], 40)],
    ["Страница", field(body?.page, 300)],
    ["Пришёл с", field(body?.referrer, 300) || "прямой заход"],
    [
      "Экран",
      [field(body?.screen, 20), field(body?.timezone, 60)]
        .filter(Boolean)
        .join(" · "),
    ],
    ["Заполнял", `${Math.round(Number(body?.fillMs) / 1000)} сек`],
  ];
  return (
    `<table compact>${rows
      .filter(([, v]) => v)
      .map(([l, v]) => row(l, v))
      .join("")}</table>` + (ua ? `<p><code>${field(ua, 400)}</code></p>` : "")
  );
};

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const captchaSecret = process.env.TURNSTILE_SECRET_KEY;
  if (!token || !chatId || !captchaSecret) {
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  const ip = req.headers.get("x-real-ip");
  // Blocked from the Telegram button: same quiet "ok" as the bot traps.
  if (ip && (await isBlocked(ip))) {
    console.warn("[contact] dropped: blocked IP");
    return NextResponse.json({ ok: true });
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
  if (!name || !phone) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  if (!(await passedCaptcha(body?.captcha, captchaSecret, ip))) {
    return NextResponse.json({ error: "Captcha failed" }, { status: 403 });
  }
  // A real number links to the sender's Telegram profile (t.me/+<digits>).
  const digits = phone.replace(/\D/g, "");
  const phoneCell =
    digits.length >= 7 && digits.length <= 15
      ? `<a href="https://t.me/+${digits}">${phone}</a>`
      : phone;
  const topic = field(body?.topic, 300) || "—";
  // Rich HTML collapses raw newlines, so line breaks become <br>.
  const message = (field(body?.message, 3000) || "—").replace(/\n/g, "<br>");

  const res = await telegram("sendRichMessage", {
    chat_id: chatId,
    rich_message: {
      html:
        `<h3>📩 Новая заявка с сайта</h3>` +
        `<table bordered striped>${row("Имя", name)}${row("Телефон", phoneCell)}${row("Тема", topic)}</table>` +
        `<p><b>Сообщение:</b><br>${message}</p>` +
        `<details><summary>ℹ️ О посетителе</summary>${visitor(req, body)}</details>`,
    },
    ...(ip && { reply_markup: blockButton(ip, false) }),
  });

  if (!res.ok) {
    return NextResponse.json({ error: "Telegram error" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
