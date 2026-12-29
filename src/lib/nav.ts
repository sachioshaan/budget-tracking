export type NavItem = { href: string; label: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  { title: "Overview", items: [{ href: "/", label: "Home" }] },
  {
    title: "Money",
    items: [
      { href: "/transactions", label: "Transactions" },
      { href: "/import", label: "Import statements" },
      { href: "/recurring", label: "Recurring" },
      { href: "/allocations", label: "Distribute income" },
    ],
  },
  { title: "Plan", items: [{ href: "/budgets", label: "Budgets" }, { href: "/goals", label: "Goals" }, { href: "/alerts", label: "Alerts" }] },
  {
    title: "Setup",
    items: [
      { href: "/accounts", label: "Accounts" },
      { href: "/categories", label: "Categories" },
      { href: "/rules", label: "Category rules" },
      { href: "/tags", label: "Tags" },
      { href: "/deposits", label: "Deposits" },
      { href: "/settings", label: "Settings" },
    ],
  },
];

export const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
