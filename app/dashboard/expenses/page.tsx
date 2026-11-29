"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, ReceiptText, ShoppingBasket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/components/providers/auth-provider";
import { subscribeUserCollection, addExpense } from "@/services/data-service";
import { recordRawMaterialDay } from "@/services/magneetoz-service";
import { uploadReceipt } from "@/services/storage-service";
import type { Expense, ExpenseCategory, FinanceAccount } from "@/types";
import { rawMaterialById, rawMaterials, type RawMaterialId, type StockLocation } from "@/types/magneetoz";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const categories: ExpenseCategory[] = ["Vegetables", "Cheese & Dairy", "Chicken", "Packaging", "LPG", "Salary", "Rent", "Electricity", "Transportation", "Maintenance", "Marketing", "Miscellaneous"];
const carts: [string, string][] = [["existing", "Existing Cart"], ["gniot", "GNIOT College Cart"], ["jagat", "Jagat Market Cart"], ["central", "Central"]];
const locations: [StockLocation, string][] = [["central", "Central stock"], ["existing", "Existing Cart"], ["gniot", "GNIOT College Cart"], ["jagat", "Jagat Market Cart"]];
const paymentModes: { id: FinanceAccount; label: string }[] = [{ id: "shop_cash", label: "Cash" }, { id: "business_bank_upi", label: "UPI / Bank" }, { id: "owner_personal_upi", label: "Owner personal UPI" }, { id: "unknown", label: "Not recorded" }];

export default function ExpensesPage() {
  const { user, configured } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [form, setForm] = useState({ date: today(), cart: "existing", category: "Miscellaneous", amount: "", mode: "cash", description: "", existingShare: "34", gniotShare: "33", jagatShare: "33" });
  const [raw, setRaw] = useState({ date: today(), itemId: "burger-bun" as RawMaterialId, quantity: "", unit: "pieces", unitPrice: "", location: "existing" as StockLocation, supplier: "", paidFrom: "shop_cash" as FinanceAccount });
  const [receipt, setReceipt] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [rawMessage, setRawMessage] = useState("");
  const [savingRaw, setSavingRaw] = useState(false);

  useEffect(() => {
    setExpenses([]);
    if (!user || !configured) return;
    const uid = user.uid;
    return subscribeUserCollection<Expense>(uid, "expenses", setExpenses, "date");
  }, [configured, user]);

  async function submitExpense(event: FormEvent) {
    event.preventDefault();
    if (!user || !configured) { setMessage("Sign in and connect Firebase to save expenses."); return; }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) { setMessage("Enter a positive amount."); return; }
    const allocations = { existing: Number(form.existingShare), gniot: Number(form.gniotShare), jagat: Number(form.jagatShare) };
    if (form.cart === "central" && (Object.values(allocations).some((value) => value < 0 || value > 100) || Object.values(allocations).reduce((a, b) => a + b, 0) !== 100)) { setMessage("Central allocations must be between 0 and 100%, and add up to 100%."); return; }
    try {
      const receiptUrl = receipt ? await uploadReceipt(user.uid, receipt) : undefined;
      await addExpense({ userId: user.uid, vendor: form.description || form.category, category: form.category as ExpenseCategory, cart: form.cart as Expense["cart"], ...(form.cart === "central" ? { allocations } : {}), amount, date: form.date, paidFrom: form.mode === "cash" ? "shop_cash" : "business_bank_upi", notes: form.description, receiptUrl, createdBy: user.email || user.uid });
      setForm((current) => ({ ...current, amount: "", description: "" }));
      setReceipt(null);
      setMessage("Expense record saved.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save expense."); }
  }

  async function submitRawPurchase(event: FormEvent) {
    event.preventDefault();
    if (!user || !configured) { setRawMessage("Sign in and connect Firebase to save a raw-material purchase."); return; }
    const quantity = Number(raw.quantity);
    const unitPrice = raw.unitPrice.trim() === "" ? Number.NaN : Number(raw.unitPrice);
    if (!Number.isFinite(quantity) || quantity <= 0) { setRawMessage("Enter a purchase quantity greater than zero."); return; }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) { setRawMessage("Enter the actual purchase price to create the linked expense. For stock-only entry with unknown price, use Inventory."); return; }
    const item = rawMaterialById[raw.itemId];
    if (item.baseUnit === "pieces" && !Number.isInteger(quantity)) { setRawMessage(`${item.name} quantity must be a whole number of pieces.`); return; }
    setSavingRaw(true);
    try {
      await recordRawMaterialDay(user.uid, { date: raw.date, purchaseLocation: raw.location, consumptionCart: "existing", paidFrom: raw.paidFrom, rows: [{ itemId: raw.itemId, unit: raw.unit, purchaseQuantity: quantity, purchaseUnitPrice: unitPrice, supplier: raw.supplier }] });
      setRaw((current) => ({ ...current, quantity: "", unitPrice: "", supplier: "" }));
      setRawMessage(unitPrice > 0 ? "Purchase saved to stock and linked to Expense Management." : "Stock purchase saved. Add its price later if you need it included in expenses.");
    } catch (reason) { setRawMessage(reason instanceof Error ? reason.message : "Could not save raw-material purchase."); }
    finally { setSavingRaw(false); }
  }

  function changeRawItem(itemId: RawMaterialId) {
    setRaw((current) => ({ ...current, itemId, unit: rawMaterialById[itemId].units[0].label }));
  }

  const recent = expenses.slice(0, 50);
  const rawTotal = Number(raw.quantity || 0) * Number(raw.unitPrice || 0);
  const inputClass = "bg-white text-slate-900";

  return <div className="mx-auto max-w-6xl space-y-6 text-slate-900">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ · Costs</p><h1 className="mt-2 text-3xl font-bold">Expense management</h1><p className="mt-1 text-slate-600">Record itemized costs by cart or centrally. Raw-material purchases also update stock.</p></header>
    {!configured && <p className="rounded bg-amber-50 p-3 text-amber-900">Sign in with Firebase to save and view expenses.</p>}

    <Card className="border-teal-200 bg-white shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><ShoppingBasket className="h-5 w-5 text-teal-700"/>Raw material purchase</CardTitle><p className="text-sm text-slate-600">Choose an item such as Burger Bun or Milk. This records stock and creates one linked expense when a price is entered.</p></CardHeader>
      <CardContent><form onSubmit={submitRawPurchase} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2"><Label htmlFor="raw-purchase-date">Purchase date</Label><Input id="raw-purchase-date" type="date" value={raw.date} onChange={(event) => setRaw((current) => ({ ...current, date: event.target.value }))} className={inputClass}/></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-item">Item</Label><select id="raw-purchase-item" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={raw.itemId} onChange={(event) => changeRawItem(event.target.value as RawMaterialId)}>{rawMaterials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-quantity">Purchase quantity</Label><Input id="raw-purchase-quantity" type="number" min="0.001" step={rawMaterialById[raw.itemId].baseUnit === "pieces" ? "1" : "0.001"} value={raw.quantity} onChange={(event) => setRaw((current) => ({ ...current, quantity: event.target.value }))} className={inputClass}/></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-unit">Unit</Label><select id="raw-purchase-unit" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={raw.unit} onChange={(event) => setRaw((current) => ({ ...current, unit: event.target.value }))}>{rawMaterialById[raw.itemId].units.map((unit) => <option key={unit.label} value={unit.label}>{unit.label}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-rate">Price per {raw.unit} (₹)</Label><Input id="raw-purchase-rate" type="number" min="0.01" step="0.01" required value={raw.unitPrice} onChange={(event) => setRaw((current) => ({ ...current, unitPrice: event.target.value }))} className={inputClass}/><p className="text-xs text-slate-500">Total: {currency(rawTotal)}</p></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-location">Cart / stock location</Label><select id="raw-purchase-location" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={raw.location} onChange={(event) => setRaw((current) => ({ ...current, location: event.target.value as StockLocation }))}>{locations.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-supplier">Supplier (optional)</Label><Input id="raw-purchase-supplier" value={raw.supplier} onChange={(event) => setRaw((current) => ({ ...current, supplier: event.target.value }))} className={inputClass}/></div>
        <div className="space-y-2"><Label htmlFor="raw-purchase-payment">Paid from</Label><select id="raw-purchase-payment" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={raw.paidFrom} onChange={(event) => setRaw((current) => ({ ...current, paidFrom: event.target.value as FinanceAccount }))}>{paymentModes.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}</option>)}</select></div>
        <Button type="submit" disabled={savingRaw} className="lg:col-span-4"><Plus className="h-4 w-4"/>{savingRaw ? "Saving…" : "Save purchase & expense"}</Button>
      </form>{rawMessage && <p role={rawMessage.startsWith("Could not") || rawMessage.startsWith("Enter") || rawMessage.startsWith("Sign in") || rawMessage.includes("must be") ? "alert" : "status"} className={`mt-4 rounded-lg border p-3 text-sm ${rawMessage.includes("saved") || rawMessage.includes("linked") ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{rawMessage}</p>}</CardContent>
    </Card>

    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-slate-900"><ReceiptText className="h-5 w-5 text-teal-700"/>Add other expense</CardTitle><p className="text-sm text-slate-600">For raw materials, use the purchase form above so stock and expense stay connected.</p></CardHeader><CardContent><form onSubmit={submitExpense} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="space-y-2"><Label>Date</Label><Input className={inputClass} type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}/></div>
      <div className="space-y-2"><Label>Cart / location</Label><Select value={form.cart} onValueChange={(cart) => setForm((current) => ({ ...current, cart }))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{carts.map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent></Select></div>
      {form.cart === "central" && <div className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:col-span-2 lg:col-span-3"><p className="text-sm font-medium">Allocate central cost (%) · total must equal 100%</p><div className="grid grid-cols-3 gap-2">{([ ["existingShare", "Existing"], ["gniotShare", "GNIOT"], ["jagatShare", "Jagat"] ] as const).map(([key, label]) => <div className="space-y-1" key={key}><Label>{label}</Label><Input className={inputClass} type="number" min="0" max="100" value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}/></div>)}</div></div>}
      <div className="space-y-2"><Label>Category</Label><Select value={form.category} onValueChange={(category) => setForm((current) => ({ ...current, category }))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label>Amount</Label><Input className={inputClass} type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}/></div>
      <div className="space-y-2"><Label>Payment mode</Label><Select value={form.mode} onValueChange={(mode) => setForm((current) => ({ ...current, mode }))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="cash">Cash</SelectItem><SelectItem value="upi">UPI</SelectItem><SelectItem value="bank">Bank</SelectItem></SelectContent></Select></div>
      <div className="space-y-2"><Label>Description / supplier</Label><Input className={inputClass} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}/></div>
      <div className="space-y-2"><Label>Receipt (optional)</Label><Input className={inputClass} type="file" accept="image/*,application/pdf" onChange={(event) => setReceipt(event.target.files?.[0] || null)}/></div>
      <Button type="submit" className="sm:col-span-2 lg:col-span-3"><Plus className="h-4 w-4"/>Save other expense</Button>
    </form></CardContent></Card>
    {message && <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">{message}</p>}

    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="text-slate-900">Recent expenses · {currency(recent.reduce((sum, item) => sum + item.amount, 0))}</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Date</th><th>Cart</th><th>Category</th><th>Description</th><th>Payment</th><th className="text-right">Amount</th></tr></thead><tbody>{recent.map((item) => <tr key={item.id} className="border-b border-slate-100"><td className="p-2">{item.date}</td><td>{carts.find(([id]) => id === item.cart)?.[1] || "—"}</td><td>{item.category}</td><td>{item.notes || item.vendor}</td><td>{item.paidFrom === "shop_cash" ? "Cash" : item.paidFrom === "owner_personal_upi" ? "Owner personal UPI" : item.paidFrom === "unknown" ? "Not recorded" : "UPI / Bank"}</td><td className="text-right">{currency(item.amount)}</td></tr>)}</tbody></table>{recent.length === 0 && <p className="p-3 text-slate-500">No expenses have been recorded.</p>}</CardContent></Card>
  </div>;
}
