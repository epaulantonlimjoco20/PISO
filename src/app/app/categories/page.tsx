import { requireProfile } from "@/lib/auth/profile";
import { optionsFor } from "@/features/finance/read";
import { localToday } from "@/features/finance/domain";
import { Card } from "@/components/ui/card";
import { CategoryCreateButton, CategoryActions, FinanceIcon } from "@/features/finance/forms";
export default async function CategoriesPage() {
  const profile = await requireProfile(true);
  const options = await optionsFor(profile.id, localToday(new Date(), profile.preferences?.timezone));
  return <><div className="page-heading finance-heading"><div><h1>Your categories.</h1><p className="muted">Personal labels for your income and expenses.</p></div><CategoryCreateButton /></div><div className="account-summary-grid">{options.categories.map(category => <Card key={category.id}><div className={`wallet-symbol tone-${category.color}`}><FinanceIcon name={category.icon} /></div><h2 className="account-card-title">{category.name}</h2><p className="muted">{category.isIncome ? "Income" : "Expense"}{category.archivedAt ? " · Archived" : ""}</p><CategoryActions category={category} /></Card>)}</div></>;
}
