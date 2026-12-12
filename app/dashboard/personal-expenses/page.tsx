"use client";

import { FormEvent, useMemo, useState } from "react";
import { Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { addPersonalExpense } from "@/services/data-service";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");

export default function PersonalExpensesPage() {
  const { user, configured } = useAuth();
  const { personalExpenses, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "UPI">("Cash");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedDayExpenses = useMemo(
    () => personalExpenses.filter((expense) => expense.date === date),
    [date, personalExpenses]
  );
  const total = selectedDayExpenses.reduce((sum, expense) => sum + expense.amount, 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    const description = title.trim();
    if (!user || !configured) { setMessage("Please sign in to save personal expenses."); return; }
    if (!description) { setMessage("Write what the expense was for."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }

    setSaving(true);
    setMessage("");
    try {
      await addPersonalExpense({ userId: user.uid, title: description, amount: value, category: "Other", date, paymentMethod });
      setTitle("");
      setAmount("");
      setMessage("Personal expense saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not save personal expense.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="mx-auto max-w-4xl space-y-6 text-slate-900">
    <header>
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-teal-700"><Wallet className="h-4 w-4" /> Personal</p>
      <h1 className="mt-2 text-3xl font-bold">Personal expenses</h1>
      <p className="mt-1 text-slate-600">Apne personal kharche yahan note karein. Ye shop expenses se alag rahenge.</p>
    </header>

    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in to save and view personal expenses.</p>}
    {error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}

    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader><CardTitle>Add a personal expense</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="personal-expense-date">Date</Label>
            <Input id="personal-expense-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="personal-expense-title">What did you spend on?</Label>
            <Input id="personal-expense-title" placeholder="e.g. Lunch, travel, recharge" value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="personal-expense-amount">Amount (₹)</Label>
            <Input id="personal-expense-amount" type="number" min="0.01" step="0.01" placeholder="e.g. 300" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="personal-expense-mode">Paid by</Label>
            <select id="personal-expense-mode" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as "Cash" | "UPI")}><option>Cash</option><option>UPI</option></select>
          </div>
          <Button type="submit" disabled={saving} className="h-12 sm:col-span-2"><Plus className="h-4 w-4" />{saving ? "Saving…" : "Save personal expense"}</Button>
        </form>
        {message && <p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
      </CardContent>
    </Card>

    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-3"><span>Personal expenses for {date}</span><span className="text-lg text-teal-800">{currency(total)}</span></CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {selectedDayExpenses.map((expense) => <div key={expense.id} className="flex items-center justify-between gap-4 rounded-lg border border-slate-100 p-3">
          <div><p className="font-medium">{expense.title}</p><p className="text-xs text-slate-500">{expense.date}</p></div>
          <b className="shrink-0">{currency(expense.amount)}</b>
        </div>)}
        {selectedDayExpenses.length === 0 && <p className="py-3 text-sm text-slate-500">No personal expenses saved for this day yet.</p>}
      </CardContent>
    </Card>
  </div>;
}
