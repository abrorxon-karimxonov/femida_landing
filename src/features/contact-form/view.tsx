"use client";

import { Flex } from "@mantine/core";
import { useForm } from "@mantine/form";

import { useTranslations } from "next-intl";

import { BtnBasic, InputBasic, TextAreaBasic } from "@/shared/ui";

export const ContactForm = () => {
  const t = useTranslations("contactForm");
  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      name: "",
      phone: "",
      topic: "",
      message: "",
    },
  });

  const handleSubmitted = (values: typeof form.values) => {
    fetch("/api/contact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(values),
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("Network response was not ok");
        }
        form.reset();
        alert(t("success_message"));
        return res.json();
      })
      .catch((err) => alert("Error: " + err));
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
        key={"name"}
        {...form.getInputProps("name")}
      />
      <InputBasic
        label={t("labelPhone")}
        placeholder={t("placeholderPhone")}
        type="tel"
        required
        key={"phone"}
        {...form.getInputProps("phone")}
      />
      <InputBasic
        label={t("labelTopic")}
        placeholder={t("placeholderTopic")}
        type="text"
        key={"topic"}
        {...form.getInputProps("topic")}
      />
      <TextAreaBasic
        label={t("labelMessage")}
        placeholder={t("placeholderMessage")}
        key={"message"}
        {...form.getInputProps("message")}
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
