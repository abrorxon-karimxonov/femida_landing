// 7–15 digits (the E.164 maximum) with the usual separators: +998 (90) 123-45-67.
const PHONE_CHARS = /^\+?[\d\s().-]+$/;

export const isPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").length;
  return PHONE_CHARS.test(value.trim()) && digits >= 7 && digits <= 15;
};
