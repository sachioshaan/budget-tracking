import { I18nProvider } from "@/components/i18n-provider";
import { getLocale } from "@/lib/i18n/server";
import { ID } from "@/lib/i18n/messages-id";

/** Makes the chosen language available to every client component below. */
export async function LocaleBoundary({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return <I18nProvider locale={locale} dict={locale === "id" ? ID : {}}>{children}</I18nProvider>;
}
