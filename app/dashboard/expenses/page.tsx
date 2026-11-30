"use client";

import { FormEvent, useMemo, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { addExpense, deleteExpense, updateExpense } from "@/services/data-service";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const items = ["Burger bun", "White cheese dressing", "Magneetoz mayo", "Cheese slice", "Onion", "Food paper", "Packaging bag", "Sticker", "Oil", "Peri peri powder", "Herb chilli", "Fries", "Fries box", "Milk", "Frappe", "Ice", "Sugar", "Glass", "Straw", "Tooth pick", "Other"];

export default function ExpensesPage() {
  const { user, configured } = useAuth();
  const { expenses, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [item, setItem] = useState(items[0]);
  const [otherItem, setOtherItem] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [workingOnId, setWorkingOnId] = useState<string | null>(null);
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

  function startEditing(expenseId: string, currentTitle: string, currentAmount: number, currentDate: string) {
    setEditingId(expenseId);
    setEditTitle(currentTitle);
    setEditAmount(String(currentAmount));
    setEditDate(currentDate);
    setMessage("");
  }

  async function saveEdit(event: FormEvent, expenseId: string) {
    event.preventDefault();
    const title = editTitle.trim();
    const value = Number(editAmount);
    if (!title) { setMessage("Enter an item name."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }

    setWorkingOnId(expenseId);
    setMessage("");
    try {
      await updateExpense(expenseId, { vendor: title, notes: title, amount: value, date: editDate });
      setEditingId(null);
      setMessage("Expense updated.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not update expense.");
    } finally {
      setWorkingOnId(null);
    }
  }

  async function removeExpense(expenseId: string, title: string) {
    if (!window.confirm(`Delete “${title}” expense? This cannot be undone.`)) return;
    setWorkingOnId(expenseId);
    setMessage("");
    try {
      await deleteExpense(expenseId);
      if (editingId === expenseId) setEditingId(null);
      setMessage("Expense deleted.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not delete expense.");
    } finally {
      setWorkingOnId(null);
    }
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
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center justify-between">Expenses for {date}<span className="text-lg text-teal-800">{currency(total)}</span></CardTitle></CardHeader><CardContent className="space-y-2">
      {recent.filter((expense) => expense.date === date).map((expense) => {
        const title = expense.notes || expense.vendor;
        const isEditing = editingId === expense.id;
        return <div key={expense.id} className="rounded-lg border border-slate-100 p-3">
          {isEditing ? <form onSubmit={(event) => saveEdit(event, expense.id)} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor={`edit-title-${expense.id}`}>Item</Label><Input id={`edit-title-${expense.id}`} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor={`edit-amount-${expense.id}`}>Amount (₹)</Label><Input id={`edit-amount-${expense.id}`} type="number" min="0.01" step="0.01" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor={`edit-date-${expense.id}`}>Date</Label><Input id={`edit-date-${expense.id}`} type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} /></div>
            <div className="flex items-end gap-2">
              <Button type="submit" size="sm" disabled={workingOnId === expense.id}><Check className="h-4 w-4" />Save</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}><X className="h-4 w-4" />Cancel</Button>
            </div>
          </form> : <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-medium">{title}</p><p className="text-xs text-slate-500">{expense.date}</p></div>
            <div className="flex items-center gap-3"><b>{currency(expense.amount)}</b>
              <Button type="button" size="sm" variant="outline" aria-label={`Edit ${title}`} onClick={() => startEditing(expense.id, title, expense.amount, expense.date)}><Pencil className="h-4 w-4" />Edit</Button>
              <Button type="button" size="sm" variant="outline" aria-label={`Delete ${title}`} disabled={workingOnId === expense.id} onClick={() => removeExpense(expense.id, title)}><Trash2 className="h-4 w-4" />Delete</Button>
            </div>
          </div>}
        </div>;
      })}
      {recent.filter((expense) => expense.date === date).length === 0 && <p className="py-3 text-sm text-slate-500">No expenses saved for this day yet.</p>}
      {message && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
    </CardContent></Card>
  </div>;
}
