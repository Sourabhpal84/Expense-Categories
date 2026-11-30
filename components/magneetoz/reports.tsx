"use client";

import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const money = (value: number) => `Rs ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const totalCartSales = (cart: { cashSales: number; upiSales: number; ownlySales: number; zomatoSales: number; swiggySales: number }) => cart.cashSales + cart.upiSales + cart.ownlySales + cart.zomatoSales + cart.swiggySales;

export function BusinessReports() {
  const { entries, expenses, error } = useMagneetozData();
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [message, setMessage] = useState("");
  const revenueRows = useMemo(() => entries.filter((entry) => entry.date >= from && entry.date <= to).sort((a, b) => a.date.localeCompare(b.date)), [entries, from, to]);
  const expenseRows = useMemo(() => expenses.filter((expense) => expense.date >= from && expense.date <= to).sort((a, b) => a.date.localeCompare(b.date)), [expenses, from, to]);
  const revenue = revenueRows.reduce((sum, entry) => sum + totalCartSales(entry.existing) + (entry.additionalCarts || []).reduce((cartSum, cart) => cartSum + totalCartSales(cart), 0), 0);
  const expenseTotal = expenseRows.reduce((sum, expense) => sum + expense.amount, 0);
  const profit = revenue - expenseTotal;

  function downloadPdf() {
    const pdf = new jsPDF({ format: "a4", unit: "mm" });
    let y = 18;
    const line = (text: string, bold = false) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      const parts = pdf.splitTextToSize(text, 178) as string[];
      if (y + parts.length * 6 > 278) { pdf.addPage(); y = 18; }
      pdf.text(parts, 16, y); y += parts.length * 6;
    };
    pdf.setFontSize(20); line("MAGNEETOZ", true);
    pdf.setFontSize(10); line("Business report · Taste of Attraction"); line(`Period: ${from} to ${to}`, true); y += 3;
    line(`Total revenue: ${money(revenue)}`, true); line(`Total expenses: ${money(expenseTotal)}`, true); line(`Revenue after expenses: ${money(profit)}`); y += 5;
    line("REVENUE", true);
    if (!revenueRows.length) line("No revenue recorded for this period.");
    for (const entry of revenueRows) {
      const row = entry.existing;
      line(`${entry.date} · ${entry.cartName || "Main Cart"} · Cash ${money(row.cashSales)} · UPI ${money(row.upiSales)} · Ownly ${money(row.ownlySales)} · Zomato ${money(row.zomatoSales)} · Swiggy ${money(row.swiggySales)} · Total ${money(totalCartSales(row))}`);
      for (const cart of entry.additionalCarts || []) line(`${entry.date} · ${cart.name} · Cash ${money(cart.cashSales)} · UPI ${money(cart.upiSales)} · Ownly ${money(cart.ownlySales)} · Zomato ${money(cart.zomatoSales)} · Swiggy ${money(cart.swiggySales)} · Total ${money(totalCartSales(cart))}`);
    }
    y += 5; line("EXPENSES", true);
    if (!expenseRows.length) line("No expenses recorded for this period.");
    for (const expense of expenseRows) line(`${expense.date}  |  ${expense.notes || expense.vendor}  |  ${money(expense.amount)}`);
    pdf.save(`magneetoz-report-${from}-to-${to}.pdf`); setMessage("PDF downloaded.");
  }

  return <div className="mx-auto max-w-5xl space-y-6 text-slate-900"><header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Reports</h1><p className="mt-1 text-slate-600">Choose one day or any date range, then download a clear PDF.</p></header>
    {error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="flex flex-wrap items-end gap-4 p-5"><div className="space-y-2"><Label htmlFor="report-from">From</Label><Input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="report-to">To</Label><Input id="report-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div><Button onClick={downloadPdf} disabled={from > to}>Download PDF</Button>{from > to && <p className="text-sm text-rose-700">Start date must be before end date.</p>}</CardContent></Card>
    <section className="grid gap-4 sm:grid-cols-3">{[["Revenue", revenue], ["Expenses", expenseTotal], ["Revenue minus expenses", profit]].map(([label, value]) => <Card key={String(label)} className="border-slate-200 bg-white shadow-sm"><CardContent className="p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{currency(Number(value))}</p></CardContent></Card>)}</section>
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Revenue</CardTitle></CardHeader><CardContent className="space-y-2">{revenueRows.flatMap((entry) => [{ name: entry.cartName || "Main Cart", sales: entry.existing }, ...(entry.additionalCarts || []).map((cart) => ({ name: cart.name, sales: cart }))].map((cart, index) => <div key={`${entry.id}-${index}`} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span>{entry.date} · <b>{cart.name}</b> · Cash {currency(cart.sales.cashSales)} · UPI {currency(cart.sales.upiSales)} · Ownly {currency(cart.sales.ownlySales)} · Zomato {currency(cart.sales.zomatoSales)} · Swiggy {currency(cart.sales.swiggySales)}</span><b>{currency(totalCartSales(cart.sales))}</b></div>))}{!revenueRows.length && <p className="text-sm text-slate-500">No revenue in this period.</p>}</CardContent></Card>
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Expenses</CardTitle></CardHeader><CardContent className="space-y-2">{expenseRows.map((expense) => <div key={expense.id} className="flex justify-between border-b border-slate-100 py-2 text-sm"><span>{expense.date} · {expense.notes || expense.vendor}</span><b>{currency(expense.amount)}</b></div>)}{!expenseRows.length && <p className="text-sm text-slate-500">No expenses in this period.</p>}</CardContent></Card>
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}</div>;
}
