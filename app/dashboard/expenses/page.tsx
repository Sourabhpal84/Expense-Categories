"use client";

import { FormEvent, useMemo, useState } from "react";
import jsPDF from "jspdf";
import { Check, Download, Pencil, Plus, Search, Trash2, X } from "lucide-react";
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
  const [search, setSearch] = useState("");
  const [item, setItem] = useState(items[0]);
  const [otherItem, setOtherItem] = useState("");
  const [amount, setAmount] = useState("");
  const [paidFrom, setPaidFrom] = useState<"shop_cash" | "business_bank_upi">("shop_cash");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editPaidFrom, setEditPaidFrom] = useState<"shop_cash" | "business_bank_upi">("shop_cash");
  const [workingOnId, setWorkingOnId] = useState<string | null>(null);
  const recent = expenses;
  const total = expenses.filter((expense) => expense.date === date).reduce((sum, expense) => sum + expense.amount, 0);
  const filtered = useMemo(() => recent.filter((expense) => expense.date === date && `${expense.notes || ""} ${expense.vendor || ""}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())), [recent, date, search]);
  const filteredTotal = filtered.reduce((sum, expense) => sum + expense.amount, 0);

  function downloadSearchPdf() {
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const margin = 16;
    pdf.setFillColor(13, 66, 66); pdf.rect(0, 0, width, 39, "F");
    pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); pdf.text("MAGNEETOZ", margin, 15);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.text("Expense search report", margin, 23); pdf.text(`Date: ${date}`, width - margin, 23, { align: "right" });
    pdf.setTextColor(35, 55, 55); pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.text(`Search: ${search.trim() || "All items"}`, margin, 51);
    pdf.setFillColor(239, 247, 245); pdf.roundedRect(margin, 57, width - margin * 2, 20, 2, 2, "F");
    pdf.setFontSize(9); pdf.text(`MATCHING ENTRIES  ${filtered.length}`, margin + 5, 65); pdf.text(`TOTAL SPENT  Rs ${filteredTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, margin + 5, 71);
    let y = 88;
    const drawHeader = () => { pdf.setFillColor(226, 241, 239); pdf.rect(margin, y, width - margin * 2, 9, "F"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(13, 66, 66); pdf.text("ITEM", margin + 3, y + 6); pdf.text("AMOUNT", width - margin - 3, y + 6, { align: "right" }); y += 9; };
    drawHeader();
    filtered.forEach((expense, index) => {
      if (y > height - 20) { pdf.addPage(); y = 18; drawHeader(); }
      if (index % 2) { pdf.setFillColor(248, 251, 250); pdf.rect(margin, y, width - margin * 2, 9, "F"); }
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(35, 45, 55); pdf.text(pdf.splitTextToSize(expense.notes || expense.vendor || "Other", width - margin * 2 - 30), margin + 3, y + 6); pdf.text(`Rs ${expense.amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, width - margin - 3, y + 6, { align: "right" }); y += 9;
    });
    if (!filtered.length) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.setTextColor(100, 116, 139); pdf.text("No matching expenses for this date.", margin, y + 8); }
    pdf.setFontSize(8); pdf.setTextColor(100, 116, 139); pdf.text("Magneetoz · Expense details", margin, height - 8); pdf.save(`magneetoz-expenses-${date}.pdf`);
    setMessage("Filtered expense PDF downloaded.");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    const expenseItem = item === "Other" ? otherItem.trim() : item;
    if (!user || !configured) { setMessage("Please sign in to save your expense."); return; }
    if (!expenseItem) { setMessage("Enter the name of the other item."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }
    setSaving(true);
    try {
      await addExpense({ userId: user.uid, vendor: expenseItem, category: "Ingredients", cart: "existing", amount: value, date, paidFrom, notes: expenseItem, createdBy: user.email || user.uid });
      setAmount("");
      if (item === "Other") setOtherItem("");
      setMessage(`${expenseItem} expense saved.`);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save expense."); }
    finally { setSaving(false); }
  }

  function startEditing(expenseId: string, currentTitle: string, currentAmount: number, currentDate: string, currentPaidFrom?: string) {
    setEditingId(expenseId);
    setEditTitle(currentTitle);
    setEditAmount(String(currentAmount));
    setEditDate(currentDate);
    setEditPaidFrom(currentPaidFrom === "business_bank_upi" ? "business_bank_upi" : "shop_cash");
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
      await updateExpense(expenseId, { vendor: title, notes: title, amount: value, date: editDate, paidFrom: editPaidFrom });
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
      <div className="space-y-2"><Label htmlFor="expense-paid-from">Paid by</Label><select id="expense-paid-from" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={paidFrom} onChange={(event) => setPaidFrom(event.target.value as "shop_cash" | "business_bank_upi")}><option value="shop_cash">Cash</option><option value="business_bank_upi">UPI</option></select></div>
      <div className="space-y-2"><Label htmlFor="expense-amount">Amount (₹)</Label><Input id="expense-amount" type="number" min="0.01" step="0.01" placeholder="e.g. 300" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
      <Button type="submit" disabled={saving} className="h-12 sm:col-span-2"><Plus className="h-4 w-4" />{saving ? "Saving…" : "Save expense"}</Button>
    </form>{message && <p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}</CardContent></Card>
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center justify-between">Expenses for {date}<span className="text-lg text-teal-800">{currency(total)}</span></CardTitle></CardHeader><CardContent className="space-y-3">
      <div className="flex flex-wrap items-end gap-3"><div className="min-w-56 flex-1 space-y-2"><Label htmlFor="expense-search">Search item details</Label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><Input id="expense-search" className="pl-9" placeholder="e.g. fries, milk, chilli" value={search} onChange={(event) => setSearch(event.target.value)} /></div></div><Button type="button" variant="outline" onClick={downloadSearchPdf}><Download className="h-4 w-4"/>Download results PDF</Button></div>
      <div className="flex justify-between rounded-md bg-slate-50 px-3 py-2 text-sm"><span>{filtered.length} matching entries · filtered total</span><b>{currency(filteredTotal)}</b></div>
      {filtered.map((expense) => {
        const title = expense.notes || expense.vendor;
        const isEditing = editingId === expense.id;
        return <div key={expense.id} className="rounded-lg border border-slate-100 p-3">
          {isEditing ? <form onSubmit={(event) => saveEdit(event, expense.id)} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor={`edit-title-${expense.id}`}>Item</Label><Input id={`edit-title-${expense.id}`} value={editTitle} onChange={(event) => setEditTitle(event.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor={`edit-amount-${expense.id}`}>Amount (₹)</Label><Input id={`edit-amount-${expense.id}`} type="number" min="0.01" step="0.01" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor={`edit-date-${expense.id}`}>Date</Label><Input id={`edit-date-${expense.id}`} type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor={`edit-paid-from-${expense.id}`}>Paid by</Label><select id={`edit-paid-from-${expense.id}`} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={editPaidFrom} onChange={(event) => setEditPaidFrom(event.target.value as "shop_cash" | "business_bank_upi")}><option value="shop_cash">Cash</option><option value="business_bank_upi">UPI</option></select></div>
            <div className="flex items-end gap-2">
              <Button type="submit" size="sm" disabled={workingOnId === expense.id}><Check className="h-4 w-4" />Save</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}><X className="h-4 w-4" />Cancel</Button>
            </div>
          </form> : <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-medium">{title}</p><p className="text-xs text-slate-500">{expense.date}</p></div>
            <div className="flex items-center gap-3"><b>{currency(expense.amount)}</b>
              <Button type="button" size="sm" variant="outline" aria-label={`Edit ${title}`} onClick={() => startEditing(expense.id, title, expense.amount, expense.date, expense.paidFrom)}><Pencil className="h-4 w-4" />Edit</Button>
              <Button type="button" size="sm" variant="outline" aria-label={`Delete ${title}`} disabled={workingOnId === expense.id} onClick={() => removeExpense(expense.id, title)}><Trash2 className="h-4 w-4" />Delete</Button>
            </div>
          </div>}
        </div>;
      })}
      {filtered.length === 0 && <p className="py-3 text-sm text-slate-500">No matching expenses for this day. Try another search or clear it.</p>}
      {message && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
    </CardContent></Card>
  </div>;
}
