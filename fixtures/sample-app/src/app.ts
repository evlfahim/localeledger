import { t } from "./i18n";

export function renderGreeting(name: string) {
  return t("greeting.hello", { name });
}

export function renderNav() {
  return [t("nav.home"), t("nav.settings")];
}
