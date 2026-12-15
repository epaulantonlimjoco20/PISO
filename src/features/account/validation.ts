export const supportedTimezones = ["Asia/Manila", "Asia/Singapore", "UTC"];
export function validateProfile(input: Record<string, unknown>) {
  const fields: Record<string, string> = {};
  if (typeof input.displayName !== "string" || !input.displayName.trim() || input.displayName.trim().length > 80) fields.displayName = "Enter a display name of 1–80 characters.";
  if (typeof input.timezone !== "string" || !supportedTimezones.includes(input.timezone)) fields.timezone = "Choose a supported timezone.";
  if (!["LIGHT", "DARK", "SYSTEM"].includes(input.theme as string)) fields.theme = "Choose a supported theme.";
  if (input.currency !== "PHP") fields.currency = "PHP is the supported currency.";
  if (input.language !== "en") fields.language = "English is the supported language.";
  if (typeof input.hideBalances !== "boolean" || typeof input.notificationsEnabled !== "boolean") fields.preferences = "Choose valid privacy and notification preferences.";
  return fields;
}
