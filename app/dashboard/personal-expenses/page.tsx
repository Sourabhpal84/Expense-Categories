"use client";

import { FormEvent, useMemo, useState } from "react";
import jsPDF from "jspdf";
import { Check, Download, Pencil, Plus, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { addPersonalExpense, updatePersonalExpense } from "@/services/data-service";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const last30Start = () => { const date = new Date(); date.setDate(date.getDate() - 29); return date.toLocaleDateString("en-CA"); };
type ExpenseType = "Room" | "Self";
const roomCategories = new Set(["Room Rent", "Electricity", "Water", "Internet", "Groceries", "Laundry", "Room Maintenance"]);
const expenseType = (expense: { expenseType?: ExpenseType; category: string }): ExpenseType => expense.expenseType || (roomCategories.has(expense.category) ? "Room" : "Self");
const money = (amount: number) => `Rs ${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function PersonalExpensesPage() {
  const { user, configured } = useAuth();
  const { personalExpenses, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [type, setType] = useState<ExpenseType>("Self");
  const [notes, setNotes] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "UPI">("Cash");
  const [reportFrom, setReportFrom] = useState(last30Start);
  const [reportTo, setReportTo] = useState(today);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editType, setEditType] = useState<ExpenseType>("Self");
  const [editNotes, setEditNotes] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState<"Cash" | "UPI">("Cash");

  const selectedDayExpenses = useMemo(
    () => personalExpenses.filter((expense) => expense.date === date),
    [date, personalExpenses]
  );
  const total = selectedDayExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const validReportRange = reportFrom <= reportTo;
  const reportExpenses = useMemo(() => validReportRange ? personalExpenses.filter((expense) => expense.date >= reportFrom && expense.date <= reportTo).sort((a, b) => a.date.localeCompare(b.date)) : [], [personalExpenses, reportFrom, reportTo, validReportRange]);
  const roomTotal = reportExpenses.filter((expense) => expenseType(expense) === "Room").reduce((sum, expense) => sum + expense.amount, 0);
  const selfTotal = reportExpenses.filter((expense) => expenseType(expense) === "Self").reduce((sum, expense) => sum + expense.amount, 0);
  const reportTotal = roomTotal + selfTotal;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!user || !configured) { setMessage("Please sign in to save personal expenses."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }

    setSaving(true);
    setMessage("");
    try {
      const note = notes.trim();
      await addPersonalExpense({ userId: user.uid, title: note || `${type} expense`, amount: value, category: type === "Room" ? "Room Rent" : "Other", expenseType: type, date, paymentMethod, ...(note ? { notes: note } : {}) });
      setNotes("");
      setAmount("");
      setMessage("Personal expense saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not save personal expense.");
    } finally {
      setSaving(false);
    }
  }

  function startEditing(expense: (typeof personalExpenses)[number]) {
    setEditingId(expense.id);
    setEditDate(expense.date);
    setEditType(expenseType(expense));
    setEditNotes(expense.notes || expense.title || "");
    setEditAmount(String(expense.amount));
    setEditPaymentMethod(expense.paymentMethod === "UPI" ? "UPI" : "Cash");
    setMessage("");
  }

  async function saveEdit(event: FormEvent, expenseId: string) {
    event.preventDefault();
    const value = Number(editAmount);
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }
    if (!user || !configured) { setMessage("Please sign in to update personal expenses."); return; }
    setSaving(true);
    setMessage("");
    try {
      const note = editNotes.trim();
      await updatePersonalExpense(expenseId, { date: editDate, expenseType: editType, title: note || `${editType} expense`, category: editType === "Room" ? "Room Rent" : "Other", notes: note, amount: value, paymentMethod: editPaymentMethod });
      setEditingId(null);
      setMessage("Personal expense updated.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not update personal expense.");
    } finally {
      setSaving(false);
    }
  }

  function downloadReport() {
    if (!validReportRange) return;
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const margin = 14;
    const tableWidth = width - margin * 2;
    const columns = [{ title: "DATE", width: 32 }, { title: "TYPE", width: 31 }, { title: "DETAILS", width: tableWidth - 32 - 31 - 35 - 39 }, { title: "PAID BY", width: 35 }, { title: "AMOUNT", width: 39 }];
    let y = 0;
    const drawHeader = (continued = false) => {
      pdf.setFillColor(13, 66, 66); pdf.rect(0, 0, width, 31, "F");
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(17); pdf.setTextColor(255, 255, 255); pdf.text("MAGNEETOZ", margin, 12);
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.text(`Personal expenses summary${continued ? " - continued" : ""}`, margin, 19); pdf.text(`${reportFrom} to ${reportTo}`, width - margin, 19, { align: "right" });
      y = 39;
    };
    const drawTableHead = () => {
      pdf.setFillColor(226, 241, 239); pdf.rect(margin, y, tableWidth, 9, "F");
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(8); pdf.setTextColor(13, 66, 66);
      let x = margin;
      columns.forEach((column) => { pdf.text(column.title, x + 2, y + 6); x += column.width; });
      y += 9;
    };
    drawHeader();
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(71, 85, 105); pdf.text("Detailed summary of Room and Self expenses", margin, y); y += 6;
    const cardGap = 4; const cardWidth = (tableWidth - cardGap * 2) / 3;
    [{ label: "ROOM TOTAL", amount: roomTotal }, { label: "SELF TOTAL", amount: selfTotal }, { label: "TOTAL PERSONAL EXPENSES", amount: reportTotal }].forEach((card, index) => {
      const x = margin + index * (cardWidth + cardGap);
      pdf.setFillColor(244, 249, 248); pdf.setDrawColor(211, 228, 225); pdf.roundedRect(x, y, cardWidth, 22, 2, 2, "FD");
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(8); pdf.setTextColor(13, 66, 66); pdf.text(card.label, x + 4, y + 7);
      pdf.setFontSize(14); pdf.text(money(card.amount), x + 4, y + 17);
    });
    y += 29; pdf.setFont("helvetica", "bold"); pdf.setFontSize(10); pdf.setTextColor(13, 66, 66); pdf.text("EXPENSE DETAILS", margin, y); y += 5; drawTableHead();
    reportExpenses.forEach((expense, index) => {
      const detail = expense.notes?.trim() || expense.title || `${expenseType(expense)} expense`;
      const details = pdf.splitTextToSize(detail, columns[2].width - 5) as string[];
      const rowHeight = Math.max(9, details.length * 4 + 3);
      if (y + rowHeight > height - 14) { pdf.addPage("a4", "landscape"); drawHeader(true); drawTableHead(); }
      if (index % 2) { pdf.setFillColor(248, 251, 250); pdf.rect(margin, y, tableWidth, rowHeight, "F"); }
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(35, 45, 55);
      pdf.text(expense.date, margin + 2, y + 6); pdf.text(expenseType(expense), margin + columns[0].width + 2, y + 6); pdf.text(details, margin + columns[0].width + columns[1].width + 2, y + 5);
      pdf.text(expense.paymentMethod || "Not recorded", margin + columns[0].width + columns[1].width + columns[2].width + 2, y + 6);
      pdf.text(money(expense.amount), width - margin - 2, y + 6, { align: "right" });
      pdf.setDrawColor(232, 238, 237); pdf.line(margin, y + rowHeight, margin + tableWidth, y + rowHeight); y += rowHeight;
    });
    if (!reportExpenses.length) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139); pdf.text("No personal expenses for this period.", margin + 2, y + 7); }
    const pages = pdf.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) { pdf.setPage(page); pdf.setDrawColor(220, 231, 229); pdf.line(margin, height - 9, width - margin, height - 9); pdf.setFont("helvetica", "normal"); pdf.setFontSize(7); pdf.setTextColor(100, 116, 139); pdf.text("MAGNEETOZ - Personal expense report", margin, height - 4); pdf.text(`Page ${page} of ${pages}`, width - margin, height - 4, { align: "right" }); }
    pdf.save(`magneetoz-personal-expenses-${reportFrom}-to-${reportTo}.pdf`);
    setMessage("Personal expenses PDF downloaded.");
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
            <Label htmlFor="personal-expense-type">Expense type</Label>
            <select id="personal-expense-type" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={type} onChange={(event) => setType(event.target.value as ExpenseType)}><option value="Room">Room</option><option value="Self">Self / Personal</option></select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="personal-expense-amount">Amount (₹)</Label>
            <Input id="personal-expense-amount" type="number" min="0.01" step="0.01" placeholder="e.g. 300" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="personal-expense-notes">Note (optional)</Label><Input id="personal-expense-notes" placeholder="e.g. Rent, lunch, travel" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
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
        {selectedDayExpenses.map((expense) => editingId === expense.id ? <form key={expense.id} onSubmit={(event) => saveEdit(event, expense.id)} className="grid gap-3 rounded-lg border border-teal-200 bg-teal-50/40 p-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor={`personal-edit-date-${expense.id}`}>Date</Label><Input id={`personal-edit-date-${expense.id}`} type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor={`personal-edit-type-${expense.id}`}>Type</Label><select id={`personal-edit-type-${expense.id}`} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={editType} onChange={(event) => setEditType(event.target.value as ExpenseType)}><option value="Room">Room</option><option value="Self">Self / Personal</option></select></div>
          <div className="space-y-1"><Label htmlFor={`personal-edit-notes-${expense.id}`}>Note</Label><Input id={`personal-edit-notes-${expense.id}`} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor={`personal-edit-amount-${expense.id}`}>Amount (₹)</Label><Input id={`personal-edit-amount-${expense.id}`} type="number" min="0.01" step="0.01" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor={`personal-edit-mode-${expense.id}`}>Paid by</Label><select id={`personal-edit-mode-${expense.id}`} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={editPaymentMethod} onChange={(event) => setEditPaymentMethod(event.target.value as "Cash" | "UPI")}><option>Cash</option><option>UPI</option></select></div>
          <div className="flex items-end gap-2"><Button type="submit" size="sm" disabled={saving}><Check className="h-4 w-4" />Save</Button><Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}><X className="h-4 w-4" />Cancel</Button></div>
        </form> : <div key={expense.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-100 p-3">
          <div><p className="font-medium">{expenseType(expense)}{expense.notes ? ` - ${expense.notes}` : ""}</p><p className="text-xs text-slate-500">{expense.date} · {expense.paymentMethod || "Mode not recorded"}</p></div>
          <div className="flex items-center gap-3"><b className="shrink-0">{currency(expense.amount)}</b><Button type="button" size="sm" variant="outline" onClick={() => startEditing(expense)}><Pencil className="h-4 w-4" />Edit</Button></div>
        </div>)}
        {selectedDayExpenses.length === 0 && <p className="py-3 text-sm text-slate-500">No personal expenses saved for this day yet.</p>}
      </CardContent>
    </Card>

    <Card className="border-teal-100 bg-white shadow-sm">
      <CardHeader><CardTitle>Personal expense report</CardTitle><p className="text-sm text-slate-500">Choose dates to see Room and Self totals with every entry, then download a detailed PDF.</p></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3"><div className="space-y-2"><Label htmlFor="personal-report-from">From</Label><Input id="personal-report-from" type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="personal-report-to">To</Label><Input id="personal-report-to" type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} /></div><Button type="button" variant="outline" onClick={downloadReport} disabled={!validReportRange}><Download className="h-4 w-4" />Download detailed PDF</Button></div>
        {!validReportRange && <p role="alert" className="text-sm text-rose-700">From date must be before To date.</p>}
        <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg bg-teal-50 p-4"><p className="text-sm text-teal-800">Room</p><p className="mt-1 text-xl font-bold text-teal-950">{currency(roomTotal)}</p></div><div className="rounded-lg bg-violet-50 p-4"><p className="text-sm text-violet-800">Self / Personal</p><p className="mt-1 text-xl font-bold text-violet-950">{currency(selfTotal)}</p></div><div className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-600">Total</p><p className="mt-1 text-xl font-bold">{currency(reportTotal)}</p></div></div>
        <div className="space-y-2">{reportExpenses.map((expense) => <div key={expense.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span><b className="mr-2 text-slate-500">{expense.date}</b><span className="mr-2 font-medium">{expenseType(expense)}</span>{expense.notes || expense.title}</span><span className="text-slate-500">{expense.paymentMethod || "Mode not recorded"}</span><b>{currency(expense.amount)}</b></div>)}{!reportExpenses.length && <p className="py-2 text-sm text-slate-500">No personal expenses in this date range.</p>}</div>
      </CardContent>
    </Card>
  </div>;
}
