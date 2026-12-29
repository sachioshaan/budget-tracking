import { signIn, signUp } from "./actions";
import { LanguageSwitch } from "@/components/language-switch";
import { ForgetLocalData } from "@/components/forget-local-data";
import { getT } from "@/lib/i18n/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const tr = await getT();
  const { error, message } = await searchParams;
  const input =
    "w-full rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
  const button = "w-full rounded-md px-3 py-2 font-medium";

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <ForgetLocalData />
      <div className="self-end"><LanguageSwitch /></div>
      <h1 className="text-2xl font-semibold">{tr("Budget Tracker")}</h1>
      {error && <p role="alert" className="text-sm text-red-600">{tr(error)}</p>}
      {message && <p className="text-sm text-green-700">{message}</p>}
      <form className="flex flex-col gap-3">
        <input className={input} name="name" placeholder={tr("Name (sign up only)")} autoComplete="name" />
        <input className={input} name="email" type="email" placeholder={tr("Email")} required autoComplete="email" />
        <input className={input} name="password" type="password" placeholder={tr("Password (min 8)")} required minLength={8} autoComplete="current-password" />
        <button formAction={signIn} className={`${button} bg-zinc-900 text-white dark:bg-white dark:text-zinc-900`}>
          {tr("Sign in")}</button>
        <button formAction={signUp} className={`${button} border border-zinc-300 dark:border-zinc-700`}>
          {tr("Create account")}</button>
      </form>
    </main>
  );
}
