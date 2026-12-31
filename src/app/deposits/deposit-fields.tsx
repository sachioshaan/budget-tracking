import { inputClass } from "@/lib/form";
import { getT } from "@/lib/i18n/server";

export type Deposit = {
  id: string; account_id: string; name: string; principal: number;
  interest_rate_pct: number; start_date: string | null; maturity_date: string;
  auto_renew: boolean; status: string;
};

export async function DepositFields({ d }: { d?: Deposit }) {
  const tr = await getT();
  return (
    <>
      <input className={inputClass} name="name" placeholder={tr("Name (e.g. Max Deposito)")} defaultValue={d?.name} required />
      <input className={inputClass} name="principal" placeholder={tr("Principal (e.g. 20.000.000)")} defaultValue={d ? d.principal / 100 : ""} required />
      <input className={inputClass} name="rate" placeholder={tr("Interest % p.a.")} defaultValue={d?.interest_rate_pct} required inputMode="decimal" />
      <label className="flex flex-col text-xs">{tr("Start date")}<input className={inputClass} type="date" name="start" defaultValue={d?.start_date ?? ""} />
      </label>
      <label className="flex flex-col text-xs">{tr("Maturity date")}<input className={inputClass} type="date" name="maturity" defaultValue={d?.maturity_date} required />
      </label>
      <label className="flex flex-col text-xs">{tr("Status")}<select className={inputClass} name="status" defaultValue={d?.status ?? "active"}>
          <option value="active">{tr("active")}</option>
          <option value="matured">{tr("matured")}</option>
          <option value="closed">{tr("closed")}</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" name="auto_renew" defaultChecked={d?.auto_renew} />  {tr("Auto-renew")}</label>
    </>
  );
}

