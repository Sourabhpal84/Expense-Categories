"use client";

import { FormEvent, useMemo, useState } from "react";
import jsPDF from "jspdf";
import { Banknote, Check, Download, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { addEmiPayment, deleteEmiPayment, updateEmiPayment } from "@/services/data-service";
import { currency } from "@/lib/utils";
import type { EmiPayment } from "@/types";

const today = () => new Date().toLocaleDateString("en-CA");
const monthStart = () => `${today().slice(0, 7)}-01`;
const money = (value: number) => `Rs ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function EmiPage() {
  const { user, configured } = useAuth();
  const { emiPayments, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [lender, setLender] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "UPI">("UPI");
  const [notes, setNotes] = useState("");
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editLender, setEditLender] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState<"Cash" | "UPI">("UPI");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const validRange = from <= to;
  const reportRows = useMemo(() => validRange ? emiPayments.filter((item) => item.date >= from && item.date <= to).sort((a, b) => a.date.localeCompare(b.date) || a.lender.localeCompare(b.lender)) : [], [emiPayments, from, to, validRange]);
  const total = reportRows.reduce((sum, row) => sum + row.amount, 0);
  const cashTotal = reportRows.filter((row) => row.paymentMethod === "Cash").reduce((sum, row) => sum + row.amount, 0);
  const upiTotal = reportRows.filter((row) => row.paymentMethod === "UPI").reduce((sum, row) => sum + row.amount, 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    const name = lender.trim();
    if (!user || !configured) { setMessage("Please sign in to save EMI payments."); return; }
    if (!name) { setMessage("Enter the loan or EMI name."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }
    setSaving(true); setMessage("");
    try {
      await addEmiPayment({ userId: user.uid, lender: name, amount: value, date, paymentMethod, ...(notes.trim() ? { notes: notes.trim() } : {}) });
      setLender(""); setAmount(""); setNotes(""); setMessage("EMI payment saved.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save EMI payment."); }
    finally { setSaving(false); }
  }

  function startEditing(row: EmiPayment) {
    setEditingId(row.id); setEditDate(row.date); setEditLender(row.lender); setEditAmount(String(row.amount)); setEditPaymentMethod(row.paymentMethod); setEditNotes(row.notes || ""); setMessage("");
  }

  async function saveEdit(event: FormEvent, id: string) {
    event.preventDefault();
    const value = Number(editAmount); const name = editLender.trim();
    if (!name) { setMessage("Enter the loan or EMI name."); return; }
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter an amount greater than zero."); return; }
    setSaving(true); setMessage("");
    try {
      await updateEmiPayment(id, { lender: name, date: editDate, amount: value, paymentMethod: editPaymentMethod, notes: editNotes.trim() });
      setEditingId(null); setMessage("EMI payment updated.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not update EMI payment."); }
    finally { setSaving(false); }
  }

  async function remove(row: EmiPayment) {
    if (!window.confirm(`Delete ${row.lender} EMI payment from ${row.date}? This cannot be undone.`)) return;
    setSaving(true); setMessage("");
    try { await deleteEmiPayment(row.id); if (editingId === row.id) setEditingId(null); setMessage("EMI payment deleted."); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not delete EMI payment."); }
    finally { setSaving(false); }
  }

  function downloadReport() {
    if (!validRange) return;
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const width = pdf.internal.pageSize.getWidth(); const height = pdf.internal.pageSize.getHeight(); const margin = 14; const tableWidth = width - margin * 2;
    const columns = [{ title: "DATE", width: 33 }, { title: "LOAN / EMI", width: 55 }, { title: "NOTES", width: tableWidth - 33 - 55 - 37 - 40 }, { title: "PAID BY", width: 37 }, { title: "AMOUNT", width: 40 }];
    let y = 0;
    const drawPageHeader = (continued = false) => {
      pdf.setFillColor(13, 66, 66); pdf.rect(0, 0, width, 31, "F"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(17); pdf.setTextColor(255, 255, 255); pdf.text("MAGNEETOZ", margin, 12);
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.text(`Loan EMI detailed report${continued ? " - continued" : ""}`, margin, 19); pdf.text(`${from} to ${to}`, width - margin, 19, { align: "right" }); y = 38;
    };
    const drawTableHeader = () => {
      pdf.setFillColor(226, 241, 239); pdf.rect(margin, y, tableWidth, 9, "F"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(8); pdf.setTextColor(13, 66, 66); let x = margin;
      columns.forEach((column) => { pdf.text(column.title, x + 2, y + 6); x += column.width; }); y += 9;
    };
    drawPageHeader();
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(13, 66, 66); pdf.text(`TOTAL EMI PAID  ${money(total)}`, margin, y + 5); pdf.text(`CASH  ${money(cashTotal)}`, margin + 90, y + 5); pdf.text(`UPI  ${money(upiTotal)}`, margin + 165, y + 5); pdf.text(`PAYMENTS  ${reportRows.length}`, width - margin, y + 5, { align: "right" }); y += 13;
    drawTableHeader();
    reportRows.forEach((row, index) => {
      const noteLines = pdf.splitTextToSize(row.notes?.trim() || "-", columns[2].width - 5) as string[]; const rowHeight = Math.max(9, noteLines.length * 4 + 3);
      if (y + rowHeight > height - 14) { pdf.addPage("a4", "landscape"); drawPageHeader(true); drawTableHeader(); }
      if (index % 2) { pdf.setFillColor(248, 251, 250); pdf.rect(margin, y, tableWidth, rowHeight, "F"); }
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(30, 41, 59);
      pdf.text(row.date, margin + 2, y + 6); pdf.text(pdf.splitTextToSize(row.lender, columns[1].width - 5) as string[], margin + columns[0].width + 2, y + 5); pdf.text(noteLines, margin + columns[0].width + columns[1].width + 2, y + 5);
      pdf.text(row.paymentMethod, margin + columns[0].width + columns[1].width + columns[2].width + 2, y + 6); pdf.text(money(row.amount), width - margin - 2, y + 6, { align: "right" });
      pdf.setDrawColor(232, 238, 237); pdf.line(margin, y + rowHeight, margin + tableWidth, y + rowHeight); y += rowHeight;
    });
    if (!reportRows.length) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139); pdf.text("No EMI payments for this period.", margin + 2, y + 7); }
    const pages = pdf.getNumberOfPages();
    for (let page = 1; page <= pages; page += 1) { pdf.setPage(page); pdf.setDrawColor(220, 231, 229); pdf.line(margin, height - 9, width - margin, height - 9); pdf.setFont("helvetica", "normal"); pdf.setFontSize(7); pdf.setTextColor(100, 116, 139); pdf.text("MAGNEETOZ · Loan EMI report", margin, height - 4); pdf.text(`Page ${page} of ${pages}`, width - margin, height - 4, { align: "right" }); }
    pdf.save(`magneetoz-loan-emi-${from}-to-${to}.pdf`); setMessage("Detailed EMI PDF downloaded.");
  }

  return <div className="mx-auto max-w-4xl space-y-6 text-slate-900">
    <header><p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-teal-700"><Banknote className="h-4 w-4" /> MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Loan EMI</h1><p className="mt-1 text-slate-600">Har EMI payment ko date ke saath yahan alag note karein.</p></header>
    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in to save and view EMI payments.</p>}{error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Add EMI payment</CardTitle></CardHeader><CardContent><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="emi-date">Payment date</Label><Input id="emi-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="emi-lender">Loan / EMI name</Label><Input id="emi-lender" placeholder="e.g. Personal loan, bike loan" value={lender} onChange={(event) => setLender(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="emi-amount">Amount (₹)</Label><Input id="emi-amount" type="number" min="0.01" step="0.01" placeholder="e.g. 5000" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="emi-mode">Paid by</Label><select id="emi-mode" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as "Cash" | "UPI")}><option>UPI</option><option>Cash</option></select></div>
      <div className="space-y-2 sm:col-span-2"><Label htmlFor="emi-notes">Note (optional)</Label><Input id="emi-notes" placeholder="e.g. December installment" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
      <Button type="submit" disabled={saving} className="h-12 sm:col-span-2"><Plus className="h-4 w-4" />{saving ? "Saving…" : "Save EMI payment"}</Button>
    </form></CardContent></Card>

    <Card className="border-teal-100 bg-white shadow-sm"><CardHeader><CardTitle>EMI report</CardTitle><p className="text-sm text-slate-500">Choose dates to see all loan payments and download the full details.</p></CardHeader><CardContent className="space-y-4">
      <div className="flex flex-wrap items-end gap-3"><div className="space-y-2"><Label htmlFor="emi-from">From</Label><Input id="emi-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="emi-to">To</Label><Input id="emi-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div><Button type="button" variant="outline" onClick={downloadReport} disabled={!validRange}><Download className="h-4 w-4" />Download detailed PDF</Button></div>
      {!validRange && <p role="alert" className="text-sm text-rose-700">From date must be before To date.</p>}
      <div className="grid gap-3 sm:grid-cols-4"><div className="rounded-lg bg-teal-50 p-3"><p className="text-xs text-teal-800">TOTAL EMI</p><b className="mt-1 block text-lg text-teal-950">{currency(total)}</b></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">PAYMENTS</p><b className="mt-1 block text-lg">{reportRows.length}</b></div><div className="rounded-lg bg-amber-50 p-3"><p className="text-xs text-amber-800">CASH</p><b className="mt-1 block text-lg text-amber-950">{currency(cashTotal)}</b></div><div className="rounded-lg bg-sky-50 p-3"><p className="text-xs text-sky-800">UPI</p><b className="mt-1 block text-lg text-sky-950">{currency(upiTotal)}</b></div></div>
      <div className="space-y-2">{reportRows.map((row) => editingId === row.id ? <form key={row.id} onSubmit={(event) => saveEdit(event, row.id)} className="grid gap-3 rounded-lg border border-teal-200 bg-teal-50/40 p-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor={`emi-edit-date-${row.id}`}>Date</Label><Input id={`emi-edit-date-${row.id}`} type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} /></div><div className="space-y-1"><Label htmlFor={`emi-edit-lender-${row.id}`}>Loan / EMI name</Label><Input id={`emi-edit-lender-${row.id}`} value={editLender} onChange={(event) => setEditLender(event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor={`emi-edit-amount-${row.id}`}>Amount (₹)</Label><Input id={`emi-edit-amount-${row.id}`} type="number" min="0.01" step="0.01" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} /></div><div className="space-y-1"><Label htmlFor={`emi-edit-mode-${row.id}`}>Paid by</Label><select id={`emi-edit-mode-${row.id}`} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={editPaymentMethod} onChange={(event) => setEditPaymentMethod(event.target.value as "Cash" | "UPI")}><option>UPI</option><option>Cash</option></select></div>
        <div className="space-y-1"><Label htmlFor={`emi-edit-notes-${row.id}`}>Note</Label><Input id={`emi-edit-notes-${row.id}`} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} /></div><div className="flex items-end gap-2"><Button type="submit" size="sm" disabled={saving}><Check className="h-4 w-4" />Save</Button><Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}><X className="h-4 w-4" />Cancel</Button></div>
      </form> : <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3"><div><p className="font-medium">{row.lender}</p><p className="text-xs text-slate-500">{row.date}{row.notes ? ` · ${row.notes}` : ""} · {row.paymentMethod}</p></div><div className="flex items-center gap-3"><b>{currency(row.amount)}</b><Button type="button" size="sm" variant="outline" onClick={() => startEditing(row)}><Pencil className="h-4 w-4" />Edit</Button><Button type="button" size="sm" variant="outline" disabled={saving} aria-label={`Delete ${row.lender}`} onClick={() => remove(row)}><Trash2 className="h-4 w-4" />Delete</Button></div></div>)}{!reportRows.length && <p className="py-3 text-sm text-slate-500">No EMI payments in this date range.</p>}</div>
      {message && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
    </CardContent></Card>
  </div>;
}
