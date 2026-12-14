"use client";

import { Flex } from "@mantine/core";
import { useForm } from "@mantine/form";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";

import { type CSSProperties, useEffect, useRef } from "react";

import { useLocale, useTranslations } from "next-intl";

import { BtnBasic, InputBasic, TextAreaBasic } from "@/shared/ui";

// Bot trap: off screen and out of the Tab order, so people never fill it in;
// bots that fill every input do.
const trapStyle: CSSProperties = {
  position: "absolute",
  left: "-10000px",
  width: 1,
  height: 1,
  overflow: "hidden",
};

export const ContactForm = () => {
  const t = useTranslations("contactForm");
  const locale = useLocale();
  const captchaRef = useRef<TurnstileInstance>(null);
  const trapRef = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);
  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      name: "",
      phone: "",
      topic: "",
      message: "",
    },
  });

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const handleSubmitted = (values: typeof form.values) => {
    const captcha = captchaRef.current?.getResponse();
    if (!captcha) {
      alert(t("errorCaptcha"));
      return;
    }

    // Returned so the form tracks `submitting`: the button stays disabled until
    // the answer comes back, so a double click sends one message. A captcha
    // token passes the server check once, so the widget resets after each send.
    return fetch("/api/contact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...values,
        website: trapRef.current?.value ?? "",
        fillMs: Date.now() - openedAt.current,
        captcha,
        page: window.location.href,
        referrer: document.referrer,
        screen: `${window.screen.width}×${window.screen.height}`,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    })
      .then((res) => {
        if (res.status === 403) {
          alert(t("errorCaptcha"));
          return;
        }
        if (!res.ok) {
          throw new Error("Network response was not ok");
        }
        form.reset();
        alert(t("success_message"));
        return res.json();
      })
      .catch((err) => alert("Error: " + err))
      .finally(() => captchaRef.current?.reset());
  };

  return (
    <Flex
      direction={"column"}
      gap={"lg"}
      w={"100%"}
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        form.onSubmit(handleSubmitted)();
      }}
    >
      <InputBasic
        label={t("labelName")}
        placeholder={t("placeholderName")}
        type="text"
        required
        key={form.key("name")}
        {...form.getInputProps("name")}
      />
      <InputBasic
        label={t("labelPhone")}
        placeholder={t("placeholderPhone")}
        type="tel"
        required
        key={form.key("phone")}
        {...form.getInputProps("phone")}
      />
      <InputBasic
        label={t("labelTopic")}
        placeholder={t("placeholderTopic")}
        type="text"
        key={form.key("topic")}
        {...form.getInputProps("topic")}
      />
      <TextAreaBasic
        label={t("labelMessage")}
        placeholder={t("placeholderMessage")}
        key={form.key("message")}
        {...form.getInputProps("message")}
      />
      <div
        aria-hidden="true"
        style={trapStyle}
      >
        <input
          ref={trapRef}
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>
      <Turnstile
        ref={captchaRef}
        siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
        options={{
          // Turnstile has no Uzbek; "auto" uses the browser's language.
          language: locale === "uz" ? "auto" : locale,
          size: "flexible",
          theme: "light",
        }}
      />
      <BtnBasic
        fullWidth
        size="md"
        type="submit"
        loading={form.submitting}
      >
        {t("buttonSend")}
      </BtnBasic>
    </Flex>
  );
};
