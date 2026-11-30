"use client";

import { FormEvent, useEffect, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { saveDailyEntry } from "@/services/magneetoz-service";
import type { DailyEntry } from "@/types/magneetoz";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const channels = [["cashSales", "Cash"], ["upiSales", "UPI"], ["ownlySales", "Ownly"], ["zomatoSales", "Zomato"], ["swiggySales", "Swiggy"]] as const;
type SalesField = typeof channels[number][0];
const blank = () => Object.fromEntries(channels.map(([key]) => [key, ""])) as Record<SalesField, string>;

export default function RevenuePage() {
  const { user, configured } = useAuth();
  const { entries, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [sales, setSales] = useState<Record<SalesField, string>>(blank);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const entry = entries.find((record) => record.date === date);
  useEffect(() => {
    const row = entries.find((record) => record.date === date);
    setSales(row ? Object.fromEntries(channels.map(([key]) => [key, row.existing[key] ? String(row.existing[key]) : ""])) as Record<SalesField, string> : blank());
  }, [date, entries]);
  const total = channels.reduce((sum, [key]) => sum + Number(sales[key] || 0), 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || !configured) { setMessage("Please sign in to save revenue."); return; }
    if (channels.some(([key]) => !Number.isFinite(Number(sales[key] || 0)) || Number(sales[key] || 0) < 0)) { setMessage("Enter zero or a positive amount in each field."); return; }
    setSaving(true);
    try {
      const existing: DailyEntry["existing"] = { ...(entry?.existing || { openingCash: 0, openingUpi: 0, expenses: 0, cashExpenses: 0, upiExpenses: 0, closingCash: 0, closingUpi: 0 }), cashSales: Number(sales.cashSales || 0), upiSales: Number(sales.upiSales || 0), ownlySales: Number(sales.ownlySales || 0), zomatoSales: Number(sales.zomatoSales || 0), swiggySales: Number(sales.swiggySales || 0) };
      const data = { existing, gniot: entry?.gniot || { opening: 0, sales: 0, cashSales: 0, upiSales: 0, expenses: 0, closing: 0, closingCash: 0, closingUpi: 0 }, jagat: entry?.jagat || { opening: 0, sales: 0, cashSales: 0, upiSales: 0, expenses: 0, closing: 0, closingCash: 0, closingUpi: 0 }, notes: entry?.notes || "" };
      await saveDailyEntry(user.uid, date, data);
      setMessage("Revenue saved.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save revenue."); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-4xl space-y-6 text-slate-900">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Revenue</h1><p className="mt-1 text-slate-600">Enter one amount for each payment or delivery channel.</p></header>
    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in to save and view revenue.</p>}{error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Revenue for one cart</CardTitle><p className="text-sm text-slate-500">Add another cart later if you need it.</p></CardHeader><CardContent><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2"><Label htmlFor="revenue-date">Date</Label><Input id="revenue-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
      {channels.map(([key, label]) => <div className="space-y-2" key={key}><Label htmlFor={key}>{label} (₹)</Label><Input id={key} type="number" min="0" step="0.01" placeholder="0" value={sales[key]} onChange={(event) => setSales((current) => ({ ...current, [key]: event.target.value }))} /></div>)}
      <div className="rounded-lg bg-teal-50 p-4 sm:col-span-2"><p className="text-sm text-slate-600">Total revenue</p><p className="text-2xl font-bold text-teal-900">{currency(total)}</p></div>
      <Button type="submit" disabled={saving} className="h-12 sm:col-span-2"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save revenue"}</Button>
    </form>{message && <p role="status" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}</CardContent></Card>
  </div>;
}
