"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowRight, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { currency } from "@/lib/utils";
import { saveDailyEntry } from "@/services/magneetoz-service";
import type { DailyEntry } from "@/types/magneetoz";

const today = () => new Date().toLocaleDateString("en-CA");
const asAmount = (value: string) => Number(value || 0);
const previousDate = (value: string) => {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return date.toLocaleDateString("en-CA");
};

export default function DailyHisaabPage() {
  const { user } = useAuth();
  const { entries, expenses, personalExpenses, emiPayments, configured, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [openingCash, setOpeningCash] = useState("");
  const [openingUpi, setOpeningUpi] = useState("");
  const [closingCash, setClosingCash] = useState("");
  const [closingUpi, setClosingUpi] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const entry = entries.find((row) => row.date === date);
  const previousEntry = entries.find((row) => row.date === previousDate(date));

  useEffect(() => {
    const cashOpen = entry?.existing.openingCash ? entry.existing.openingCash : previousEntry?.existing.closingCash ?? entry?.existing.openingCash;
    const upiOpen = entry?.existing.openingUpi ? entry.existing.openingUpi : previousEntry?.existing.closingUpi ?? entry?.existing.openingUpi;
    setOpeningCash(cashOpen !== undefined ? String(cashOpen) : "");
    setOpeningUpi(upiOpen !== undefined ? String(upiOpen) : "");
    setClosingCash(entry?.existing.closingCash ? String(entry.existing.closingCash) : "");
    setClosingUpi(entry?.existing.closingUpi ? String(entry.existing.closingUpi) : "");
  }, [date, entry, previousEntry]);

  const totals = useMemo(() => {
    const dayEntry = entry;
    const carts = dayEntry ? [dayEntry.existing, ...(dayEntry.additionalCarts || [])] : [];
    const cashRevenue = carts.reduce((sum, cart) => sum + cart.cashSales, 0) + (dayEntry?.gniot.cashSales || 0) + (dayEntry?.jagat.cashSales || 0);
    const upiRevenue = carts.reduce((sum, cart) => sum + cart.upiSales, 0) + (dayEntry?.gniot.upiSales || 0) + (dayEntry?.jagat.upiSales || 0);
    const dayExpenses = expenses.filter((expense) => expense.date === date);
    const cashExpenses = dayExpenses.filter((expense) => expense.paidFrom === "shop_cash").reduce((sum, expense) => sum + expense.amount, 0);
    const upiExpenses = dayExpenses.filter((expense) => expense.paidFrom === "business_bank_upi").reduce((sum, expense) => sum + expense.amount, 0);
    const unknownBusinessExpenses = dayExpenses.filter((expense) => !expense.paidFrom || expense.paidFrom === "unknown").length;
    const dayPersonal = personalExpenses.filter((expense) => expense.date === date);
    const cashPersonal = dayPersonal.filter((expense) => expense.paymentMethod?.toLocaleLowerCase().includes("cash")).reduce((sum, expense) => sum + expense.amount, 0);
    const upiPersonal = dayPersonal.filter((expense) => expense.paymentMethod?.toLocaleLowerCase().includes("upi")).reduce((sum, expense) => sum + expense.amount, 0);
    const unknownPersonalExpenses = dayPersonal.filter((expense) => !expense.paymentMethod || (!expense.paymentMethod.toLocaleLowerCase().includes("cash") && !expense.paymentMethod.toLocaleLowerCase().includes("upi"))).length;
    const dayEmis = emiPayments.filter((payment) => payment.date === date);
    const cashEmi = dayEmis.filter((payment) => payment.paymentMethod === "Cash").reduce((sum, payment) => sum + payment.amount, 0);
    const upiEmi = dayEmis.filter((payment) => payment.paymentMethod === "UPI").reduce((sum, payment) => sum + payment.amount, 0);
    return { cashRevenue, upiRevenue, cashExpenses, upiExpenses, cashPersonal, upiPersonal, cashEmi, upiEmi, unknownBusinessExpenses, unknownPersonalExpenses };
  }, [date, entry, expenses, personalExpenses, emiPayments]);

  const expectedCash = asAmount(openingCash) + totals.cashRevenue - totals.cashExpenses - totals.cashPersonal - totals.cashEmi;
  const expectedUpi = asAmount(openingUpi) + totals.upiRevenue - totals.upiExpenses - totals.upiPersonal - totals.upiEmi;
  const cashReceivedFromCount = closingCash === "" ? null : asAmount(closingCash) + totals.cashExpenses + totals.cashPersonal + totals.cashEmi - asAmount(openingCash);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!user || !configured) { setMessage("Sign in to save the opening and closing balances."); return; }
    const amounts = [openingCash, openingUpi, closingCash, closingUpi];
    if (amounts.some((value) => value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0))) { setMessage("Enter zero or a positive amount in each balance."); return; }
    setSaving(true);
    setMessage("");
    try {
      const zeroCart = { opening: 0, sales: 0, cashSales: 0, upiSales: 0, expenses: 0, closing: 0, closingCash: 0, closingUpi: 0 };
      const existing = entry?.existing || { openingCash: 0, openingUpi: 0, cashSales: 0, upiSales: 0, ownlySales: 0, swiggySales: 0, zomatoSales: 0, expenses: 0, cashExpenses: 0, upiExpenses: 0, closingCash: 0, closingUpi: 0 };
      const otherCartCash = (entry?.additionalCarts || []).reduce((sum, cart) => sum + cart.cashSales, 0) + (entry?.gniot.cashSales || 0) + (entry?.jagat.cashSales || 0);
      const inferredMainCartCash = cashReceivedFromCount !== null && cashReceivedFromCount >= 0 ? Math.max(0, cashReceivedFromCount - otherCartCash) : existing.cashSales;
      await saveDailyEntry(user.uid, date, {
        existing: { ...existing, cashSales: inferredMainCartCash, openingCash: asAmount(openingCash), openingUpi: asAmount(openingUpi), closingCash: asAmount(closingCash), closingUpi: asAmount(closingUpi) },
        gniot: entry?.gniot || zeroCart,
        jagat: entry?.jagat || zeroCart,
        ...(entry?.cartName ? { cartName: entry.cartName } : {}),
        additionalCarts: entry?.additionalCarts || [],
        notes: entry?.notes || ""
      });
      setMessage(cashReceivedFromCount === null ? "Opening and closing balances saved." : cashReceivedFromCount < 0 ? "Balances saved. Cash sales were not updated because the estimate is below zero; check the cash count and expenses." : `Balances saved. Estimated cash sales ${currency(cashReceivedFromCount)} were also saved in Revenue.`);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not save balances.");
    } finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-4xl space-y-6 text-slate-900">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Daily Hisaab</h1><p className="mt-1 text-slate-600">Aaj ki entries se expected Cash aur UPI balance apne aap niklega.</p></header>
    {error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="grid gap-4 p-5 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="hisaab-date">Date</Label><Input id="hisaab-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div><div className="flex items-end text-sm text-slate-500">Kal ka closing balance aaj ke opening mein auto-fill hota hai. Zaroorat ho to opening badal sakte hain.</div></CardContent></Card>
    <section className="grid gap-4 sm:grid-cols-2">
      {[{ name: "Cash", opening: openingCash, setOpening: setOpeningCash, revenue: totals.cashRevenue, expense: totals.cashExpenses, personal: totals.cashPersonal, emi: totals.cashEmi, expected: expectedCash, closing: closingCash, setClosing: setClosingCash }, { name: "UPI", opening: openingUpi, setOpening: setOpeningUpi, revenue: totals.upiRevenue, expense: totals.upiExpenses, personal: totals.upiPersonal, emi: totals.upiEmi, expected: expectedUpi, closing: closingUpi, setClosing: setClosingUpi }].map((item) => <Card key={item.name} className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>{item.name} balance</CardTitle></CardHeader><CardContent className="space-y-4">
        <div className="space-y-2"><Label htmlFor={`opening-${item.name}`}>Opening {item.name}</Label><Input id={`opening-${item.name}`} inputMode="decimal" type="number" min="0" step="0.01" value={item.opening} onChange={(event) => item.setOpening(event.target.value)} placeholder="0" /></div>
        <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm"><div className="flex justify-between gap-3"><span>{item.name} sales saved in Revenue</span><b className="shrink-0">+ {currency(item.revenue)}</b></div><div className="flex justify-between gap-3"><span>Shop purchases paid by {item.name.toLowerCase()}</span><b className="shrink-0">− {currency(item.expense)}</b></div><div className="flex justify-between gap-3"><span>Personal spending paid by {item.name.toLowerCase()}</span><b className="shrink-0">− {currency(item.personal)}</b></div><div className="flex justify-between gap-3"><span>Loan EMI paid by {item.name.toLowerCase()}</span><b className="shrink-0">− {currency(item.emi)}</b></div><div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-semibold"><span>Total {item.name.toLowerCase()} spent today (incl. EMI)</span><b className="shrink-0">{currency(item.expense + item.personal + item.emi)}</b></div></div>
        <div className="rounded-lg bg-teal-50 p-4"><p className="text-sm text-teal-900">Expected {item.name} left at day end</p><p className="mt-1 text-2xl font-bold text-teal-950">{currency(item.expected)}</p><p className="mt-2 text-xs text-teal-800">Opening {item.name} + received today − shop purchases − personal spending − loan EMI</p></div>
        <div className="space-y-2"><Label htmlFor={`closing-${item.name}`}>Actual closing {item.name} (optional)</Label><Input id={`closing-${item.name}`} inputMode="decimal" type="number" min="0" step="0.01" value={item.closing} onChange={(event) => item.setClosing(event.target.value)} placeholder="Enter what you counted" /></div>
        {item.name === "Cash" && cashReceivedFromCount !== null && <div className="rounded-lg border border-sky-200 bg-sky-50 p-3"><p className="text-sm font-medium text-sky-950">Cash sales estimated from your count</p>{cashReceivedFromCount >= 0 ? <p className="mt-1 text-xl font-bold text-sky-950">{currency(cashReceivedFromCount)}</p> : <p className="mt-1 text-sm text-rose-700">This comes out below zero. Please check opening cash, cash expenses, and closing cash.</p>}<p className="mt-1 text-xs text-sky-800">Closing cash + cash shop, personal, and EMI payments − opening cash</p></div>}
        {item.closing !== "" && (() => { const difference = asAmount(item.closing) - item.expected; return <p className={`text-sm font-semibold ${difference < 0 ? "text-rose-700" : difference > 0 ? "text-amber-700" : "text-emerald-700"}`}>{difference < 0 ? `${currency(Math.abs(difference))} kam` : difference > 0 ? `${currency(difference)} zyada` : "Hisaab barabar"}</p>; })()}
      </CardContent></Card>)}
    </section>
    {(totals.unknownBusinessExpenses > 0 || totals.unknownPersonalExpenses > 0) && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Some old expenses have no Cash/UPI mode saved, so they are not included in either balance. New entries will count automatically.</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Daily entries</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-3">{[{ href: "/dashboard/revenue", title: "Add revenue" }, { href: "/dashboard/expenses", title: "Add business expense" }, { href: "/dashboard/personal-expenses", title: "Add personal expense" }].map((link) => <Link key={link.href} href={link.href} className="flex items-center justify-between rounded-lg border border-slate-200 p-4 text-sm font-medium hover:border-teal-300 hover:bg-teal-50">{link.title}<ArrowRight className="h-4 w-4" /></Link>)}</CardContent></Card>
    <form onSubmit={save} className="space-y-3"><Button type="submit" disabled={saving} className="h-12 w-full sm:w-auto"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save opening / closing"}</Button>{message && <p role="status" className="text-sm text-slate-600">{message}</p>}</form>
  </div>;
}
