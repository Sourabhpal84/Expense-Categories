"use client";

import { FormEvent, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { addExpense } from "@/services/data-service";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const items = ["Burger bun", "White cheese dressing", "Magneetoz mayo", "Cheese slice", "Onion", "Food paper", "Packaging bag", "Sticker", "Oil", "Peri peri powder", "Herb chilli", "Milk", "Frappe", "Ice", "Sugar", "Glass", "Straw", "Fire box", "Tooth pick", "Other"];

export default function ExpensesPage() {
  const { user, configured } = useAuth();
  const { expenses, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [item, setItem] = useState(items[0]);
  const [otherItem, setOtherItem] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const recent = useMemo(() => expenses.slice(0, 60), [expenses]);
  const total = expenses.filter((expense) => expense.date === date).reduce((sum, expense) => sum + expense.amount, 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    const expenseItem = item === "Other" ? otherItem.trim() : item;
    if (!user || !configured) { setMessage("Please sign in to save your expense."); return; }
    if (!expenseItem) { setMessage("Enter the name of the other item."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }
    setSaving(true);
    try {
      await addExpense({ userId: user.uid, vendor: expenseItem, category: "Ingredients", cart: "existing", amount: value, date, paidFrom: "shop_cash", notes: expenseItem, createdBy: user.email || user.uid });
      setAmount("");
      if (item === "Other") setOtherItem("");
      setMessage(`${expenseItem} expense saved.`);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save expense."); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-4xl space-y-6 text-slate-900">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Expenses</h1><p className="mt-1 text-slate-600">Choose an item, enter what you paid, and save.</p></header>
    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in to save and view expenses.</p>}{error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Add an expense</CardTitle></CardHeader><CardContent><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="expense-date">Date</Label><Input id="expense-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="expense-item">Item</Label><select id="expense-item" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={item} onChange={(event) => setItem(event.target.value)}>{items.map((name) => <option key={name}>{name}</option>)}</select></div>
      {item === "Other" && <div className="space-y-2 sm:col-span-2"><Label htmlFor="expense-other-item">Other item name</Label><Input id="expense-other-item" placeholder="Write the item name" value={otherItem} onChange={(event) => setOtherItem(event.target.value)} /></div>}
      <div className="space-y-2 sm:col-span-2"><Label htmlFor="expense-amount">Amount (₹)</Label><Input id="expense-amount" type="number" min="0.01" step="0.01" placeholder="e.g. 300" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
      <Button type="submit" disabled={saving} className="h-12 sm:col-span-2"><Plus className="h-4 w-4" />{saving ? "Saving…" : "Save expense"}</Button>
    </form>{message && <p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}</CardContent></Card>
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center justify-between">Expenses for {date}<span className="text-lg text-teal-800">{currency(total)}</span></CardTitle></CardHeader><CardContent className="space-y-2">{recent.filter((expense) => expense.date === date).map((expense) => <div key={expense.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-3"><div><p className="font-medium">{expense.notes || expense.vendor}</p><p className="text-xs text-slate-500">{expense.date}</p></div><b>{currency(expense.amount)}</b></div>)}{recent.filter((expense) => expense.date === date).length === 0 && <p className="py-3 text-sm text-slate-500">No expenses saved for this day yet.</p>}</CardContent></Card>
  </div>;
}
