"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/providers/auth-provider";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { moveDailyEntry, saveDailyEntry } from "@/services/magneetoz-service";
import type { DailyEntry } from "@/types/magneetoz";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const channels = [["cashSales", "Cash"], ["upiSales", "UPI"], ["ownlySales", "Ownly"], ["zomatoSales", "Zomato"], ["swiggySales", "Swiggy"]] as const;
type SalesField = typeof channels[number][0];
type CartSales = { name: string; cashSales: string; upiSales: string; ownlySales: string; zomatoSales: string; swiggySales: string };
const blankCart = (name = "") => ({ name, cashSales: "", upiSales: "", ownlySales: "", zomatoSales: "", swiggySales: "" });
const sumCart = (cart: CartSales) => channels.reduce((sum, [key]) => sum + Number(cart[key] || 0), 0);

export default function RevenuePage() {
  const { user, configured } = useAuth();
  const { entries, error } = useMagneetozData();
  const [date, setDate] = useState(today());
  const [carts, setCarts] = useState<CartSales[]>([blankCart("Main Cart")]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const entry = entries.find((record) => record.date === date);
  const activeEntry = editingDate ? entries.find((record) => record.date === editingDate) : entry;

  useEffect(() => {
    if (editingDate) return;
    const row = entries.find((record) => record.date === date);
    const main = row ? { name: row.cartName || "Main Cart", cashSales: String(row.existing.cashSales || ""), upiSales: String(row.existing.upiSales || ""), ownlySales: String(row.existing.ownlySales || ""), zomatoSales: String(row.existing.zomatoSales || ""), swiggySales: String(row.existing.swiggySales || "") } : blankCart("Main Cart");
    const extra = (row?.additionalCarts || []).map((cart) => ({ name: cart.name, cashSales: String(cart.cashSales || ""), upiSales: String(cart.upiSales || ""), ownlySales: String(cart.ownlySales || ""), zomatoSales: String(cart.zomatoSales || ""), swiggySales: String(cart.swiggySales || "") }));
    setCarts([main, ...extra]);
  }, [date, entries, editingDate]);

  const total = carts.reduce((sum, cart) => sum + sumCart(cart), 0);
  function updateCart(index: number, key: keyof CartSales, value: string) {
    setCarts((current) => current.map((cart, position) => position === index ? { ...cart, [key]: value } : cart));
  }
  function addCart() {
    setCarts((current) => [...current, blankCart(`Cart ${current.length + 1}`)]);
    setMessage("");
  }

  function startEditing(record: DailyEntry) {
    setEditingDate(record.date);
    setDate(record.date);
    setCarts([
      { name: record.cartName || "Main Cart", cashSales: String(record.existing.cashSales || ""), upiSales: String(record.existing.upiSales || ""), ownlySales: String(record.existing.ownlySales || ""), zomatoSales: String(record.existing.zomatoSales || ""), swiggySales: String(record.existing.swiggySales || "") },
      ...(record.additionalCarts || []).map((cart) => ({ name: cart.name, cashSales: String(cart.cashSales || ""), upiSales: String(cart.upiSales || ""), ownlySales: String(cart.ownlySales || ""), zomatoSales: String(cart.zomatoSales || ""), swiggySales: String(cart.swiggySales || "") }))
    ]);
    setMessage("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || !configured) { setMessage("Please sign in to save revenue."); return; }
    if (carts.some((cart) => !cart.name.trim())) { setMessage("Enter a name for every cart."); return; }
    if (new Set(carts.map((cart) => cart.name.trim().toLowerCase())).size !== carts.length) { setMessage("Each cart needs a different name."); return; }
    if (carts.some((cart) => channels.some(([key]) => !Number.isFinite(Number(cart[key] || 0)) || Number(cart[key] || 0) < 0))) { setMessage("Enter zero or a positive amount in each field."); return; }
    setSaving(true);
    try {
      const [main, ...additional] = carts;
      const existing: DailyEntry["existing"] = { ...(activeEntry?.existing || { openingCash: 0, openingUpi: 0, expenses: 0, cashExpenses: 0, upiExpenses: 0, closingCash: 0, closingUpi: 0 }), cashSales: Number(main.cashSales || 0), upiSales: Number(main.upiSales || 0), ownlySales: Number(main.ownlySales || 0), zomatoSales: Number(main.zomatoSales || 0), swiggySales: Number(main.swiggySales || 0) };
      const additionalCarts = additional.map((cart) => ({ name: cart.name.trim(), cashSales: Number(cart.cashSales || 0), upiSales: Number(cart.upiSales || 0), ownlySales: Number(cart.ownlySales || 0), zomatoSales: Number(cart.zomatoSales || 0), swiggySales: Number(cart.swiggySales || 0) }));
      const data = { existing, gniot: activeEntry?.gniot || { opening: 0, sales: 0, cashSales: 0, upiSales: 0, expenses: 0, closing: 0, closingCash: 0, closingUpi: 0 }, jagat: activeEntry?.jagat || { opening: 0, sales: 0, cashSales: 0, upiSales: 0, expenses: 0, closing: 0, closingCash: 0, closingUpi: 0 }, cartName: main.name.trim(), additionalCarts, notes: activeEntry?.notes || "" };
      if (editingDate && editingDate !== date) await moveDailyEntry(user.uid, editingDate, date, data);
      else await saveDailyEntry(user.uid, date, data);
      setEditingDate(null);
      setMessage(editingDate ? "Revenue entry updated." : "Revenue saved for all carts.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save revenue."); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-4xl space-y-6 text-slate-900">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Revenue</h1><p className="mt-1 text-slate-600">Enter each cart name and its sales by channel.</p></header>
    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in to save and view revenue.</p>}{error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <form onSubmit={submit} className="space-y-4">
      {editingDate && <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><span>Editing revenue saved for {editingDate}. You can correct its date and details.</span><Button type="button" size="sm" variant="outline" onClick={() => setEditingDate(null)}><X className="h-4 w-4" />Cancel edit</Button></div>}
      <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="grid gap-4 p-5 sm:grid-cols-2"><div className="space-y-2 sm:col-span-2"><Label htmlFor="revenue-date">Date</Label><Input id="revenue-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div></CardContent></Card>
      {carts.map((cart, index) => <Card key={index} className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center justify-between gap-3"><span>Cart {index + 1}</span>{index > 0 && <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${cart.name || `cart ${index + 1}`}`} onClick={() => setCarts((current) => current.filter((_, position) => position !== index))}><Trash2 className="h-4 w-4 text-rose-700" /></Button>}</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2"><Label htmlFor={`cart-name-${index}`}>Cart name</Label><Input id={`cart-name-${index}`} placeholder="e.g. Main Cart or Market Cart" value={cart.name} onChange={(event) => updateCart(index, "name", event.target.value)} /></div>
        {channels.map(([key, label]) => <div className="space-y-2" key={key}><Label htmlFor={`${key}-${index}`}>{label} (₹)</Label><Input id={`${key}-${index}`} type="number" min="0" step="0.01" placeholder="0" value={cart[key]} onChange={(event) => updateCart(index, key, event.target.value)} /></div>)}
        <div className="rounded-lg bg-teal-50 p-4 sm:col-span-2"><p className="text-sm text-slate-600">{cart.name || `Cart ${index + 1}`} total</p><p className="text-xl font-bold text-teal-900">{currency(sumCart(cart))}</p></div>
      </CardContent></Card>)}
      <Button type="button" variant="outline" className="h-12 w-full bg-white" onClick={addCart}><Plus className="h-4 w-4" />Add another cart</Button>
      <Card className="border-teal-200 bg-teal-50"><CardContent className="p-5"><p className="text-sm text-slate-600">Total revenue · all carts</p><p className="text-2xl font-bold text-teal-900">{currency(total)}</p></CardContent></Card>
      <Button type="submit" disabled={saving} className="h-12 w-full"><Save className="h-4 w-4" />{saving ? "Saving…" : editingDate ? "Save changes" : "Save revenue"}</Button>
    </form>{message && <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm">{message}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Saved revenue entries</CardTitle></CardHeader><CardContent className="max-h-96 space-y-2 overflow-y-auto">{entries.map((record) => { const recordTotal = record.existing.cashSales + record.existing.upiSales + record.existing.ownlySales + record.existing.zomatoSales + record.existing.swiggySales + record.gniot.sales + record.jagat.sales + (record.additionalCarts || []).reduce((sum, cart) => sum + sumCart({ ...cart, cashSales: String(cart.cashSales), upiSales: String(cart.upiSales), ownlySales: String(cart.ownlySales), zomatoSales: String(cart.zomatoSales), swiggySales: String(cart.swiggySales) }), 0); return <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 p-3"><div><p className="font-medium">{record.cartName || "Main Cart"}{(record.additionalCarts || []).length ? ` + ${record.additionalCarts!.length} more` : ""}</p><p className="text-xs text-slate-500">{record.date}</p></div><div className="flex items-center gap-3"><b>{currency(recordTotal)}</b><Button type="button" size="sm" variant="outline" onClick={() => startEditing(record)}><Pencil className="h-4 w-4" />Edit</Button></div></div>; })}{entries.length === 0 && <p className="py-2 text-sm text-slate-500">No saved revenue entries yet.</p>}</CardContent></Card>
  </div>;
}
