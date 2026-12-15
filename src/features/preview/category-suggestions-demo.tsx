"use client";
import { useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { CategorySuggestionControl, type SuggestionLookup } from "@/features/finance/category-suggestion";
import { suggestCategory, type CategorySample } from "@/features/finance/category-suggestions";

const categories = [{ id: "sample-food", name: "Food & Drinks" }, { id: "sample-groceries", name: "Groceries" }];
const samples: CategorySample[] = Array.from({ length: 4 }, () => ({ merchant: "Sample Cafe", categoryId: categories[0].id, categoryName: categories[0].name }));
const lookup: SuggestionLookup = async merchant => suggestCategory(merchant, samples);

export function CategorySuggestionsDemo() {
  const [merchant, setMerchant] = useState("Sample Cafe");
  const [categoryId, setCategoryId] = useState("");
  const categoryControl = useRef<HTMLSelectElement>(null);
  return <>
    <div className="page-heading"><div><p className="eyebrow">LESS REPETITION, YOUR CHOICE</p><h1>Category suggestions.</h1><p className="muted">A little help with familiar expenses. You always choose what to record.</p></div></div>
    <Card className="settings-card"><h2>Try a sample suggestion</h2><p className="notice">Interactive example using four synthetic expenses at Sample Cafe. No account history is accessed and no transaction is saved.</p>
      <div className="finance-form"><label className="field">Merchant or description<input value={merchant} maxLength={120} onChange={event => setMerchant(event.target.value)} /></label>
        <label className="field">Category<select ref={categoryControl} value={categoryId} onChange={event => setCategoryId(event.target.value)}><option value="">Choose a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <CategorySuggestionControl key={JSON.stringify([merchant, categoryId])} merchant={merchant} categories={categories} onApply={id => { setCategoryId(id); categoryControl.current?.focus(); }} lookup={lookup} />
      </div>
      <p className="field-hint">Try “Sample Cafe”, then request and review the suggestion. Changing the merchant to something new shows the no-history state. In your account, suggestions use only your own recent expenses.</p>
    </Card>
  </>;
}
