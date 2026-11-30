"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import { CalendarDays, Download, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { cartExpensesForDate, cartIds, cartLabels, entryCommission, entrySales, expensesForPeriod, operatingExpensesForPeriod, rawMaterials, rawMaterialNameToId, type CartId, type DailyEntry, type StockMovement } from "@/types/magneetoz";
import { currency } from "@/lib/utils";

type Tab = "Daily Entry" | "Existing Cart" | "GNIOT Cart" | "Jagat Market" | "Expenses & Purchases" | "Profit & Loss" | "Reports & PDF" | "Item-wise Analytics";
type Range = "Today" | "Yesterday" | "Last 7 Days" | "This Month" | "Previous Month" | "Custom";
const tabs: Tab[] = ["Daily Entry", "Existing Cart", "GNIOT Cart", "Jagat Market", "Expenses & Purchases", "Profit & Loss", "Reports & PDF", "Item-wise Analytics"];
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const today = () => localDate(new Date());
const shift = (date: string, amount: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + amount); return localDate(d); };
function sale(e: DailyEntry, cart: CartId) { return cart === "existing" ? e.existing.cashSales + e.existing.upiSales + e.existing.ownlySales + e.existing.swiggySales + e.existing.zomatoSales : e[cart].sales; }
function cash(e: DailyEntry, cart: CartId) { return cart === "existing" ? e.existing.cashSales : e[cart].cashSales; }
function upi(e: DailyEntry, cart: CartId) { return cart === "existing" ? e.existing.upiSales : e[cart].upiSales; }
function opening(e: DailyEntry, cart: CartId) { return cart === "existing" ? e.existing.openingCash + e.existing.openingUpi : e[cart].opening; }
function closing(e: DailyEntry, cart: CartId) { return cart === "existing" ? e.existing.closingCash + e.existing.closingUpi : e[cart].closing; }
function movementCost(movement: StockMovement) { return movement.type === "purchase" ? movement.totalCost ?? movement.quantity * movement.unitCost : movement.quantity * movement.unitCost; }

export default function AccountingPage() {
  const { entries, expenses, stockMovements, error, configured } = useMagneetozData();
  const [tab, setTab] = useState<Tab>("Daily Entry");
  const [range, setRange] = useState<Range>("Today");
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const dates = useMemo(() => {
    const now = new Date(); const current = today();
    if (range === "Today") return [current, current];
    if (range === "Yesterday") { const d = shift(current, -1); return [d, d]; }
    if (range === "Last 7 Days") return [shift(current, -6), current];
    if (range === "This Month") return [`${current.slice(0, 7)}-01`, current];
    if (range === "Previous Month") { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return [`${localDate(d)}`, localDate(new Date(now.getFullYear(), now.getMonth(), 0))]; }
    return from <= to ? [from, to] : [to, from];
  }, [range, from, to]);
  const inRange = (date: string) => date >= dates[0] && date <= dates[1];
  const records = useMemo(() => entries.filter(e => e.date >= dates[0] && e.date <= dates[1]).sort((a, b) => a.date.localeCompare(b.date)), [entries, dates]);
  const movements = useMemo(() => stockMovements.filter(m => m.date >= dates[0] && m.date <= dates[1]), [stockMovements, dates]);
  const purchaseMovements = movements.filter(m => m.type === "purchase");
  const consumedMovements = movements.filter(m => m.type === "consumption" || m.type === "wastage");
  const gross = records.reduce((s, e) => s + entrySales(e), 0);
  const commission = records.reduce((s, e) => s + entryCommission(e), 0);
  const netRevenue = gross - commission;
  const cashTotal = records.reduce((s, e) => s + cartIds.reduce((a, id) => a + cash(e, id), 0), 0);
  const upiTotal = records.reduce((s, e) => s + cartIds.reduce((a, id) => a + upi(e, id), 0), 0);
  const cashExpenses = expensesForPeriod(entries, expenses, inRange);
  const operating = operatingExpensesForPeriod(entries, expenses, inRange);
  const cogs = consumedMovements.reduce((s, m) => s + movementCost(m), 0);
  const estimatedProfit = netRevenue - operating - cogs;

  function downloadPdf() {
    const pdf = new jsPDF({ format: "a4", unit: "mm" }); let y = 18;
    const line = (text: string, bold = false) => { pdf.setFont("helvetica", bold ? "bold" : "normal"); const wrapped = pdf.splitTextToSize(text.replaceAll("₹", "INR "), 178) as string[]; if (y + wrapped.length * 6 > 280) { pdf.addPage(); y = 18; } pdf.text(wrapped, 16, y); y += wrapped.length * 6; };
    const section = (title: string) => { y += 3; line(title, true); };
    pdf.setFontSize(18); line("MAGNEETOZ", true); pdf.setFontSize(10); line("Taste of Attraction · Financial Report"); line(`Period: ${dates[0]} to ${dates[1]}`, true);
    section("Overall Sales Summary"); line(`Gross sales ${currency(gross)} | Platform commissions ${currency(commission)} | Net revenue ${currency(netRevenue)}`); line(`Cash collection ${currency(cashTotal)} | UPI collection ${currency(upiTotal)}`); line(`Ownly sales ${currency(records.reduce((s,e)=>s+e.existing.ownlySales,0))} | Swiggy sales ${currency(records.reduce((s,e)=>s+e.existing.swiggySales,0))} | Zomato sales ${currency(records.reduce((s,e)=>s+e.existing.zomatoSales,0))}`);
    section("Cart-wise Performance");
    for (const cart of cartIds) { const sales = records.reduce((s,e)=>s+sale(e,cart),0); const expensesTotal = records.reduce((s,e)=>s+cartExpensesForDate(e,expenses,e.date,cart),0); const costs = consumedMovements.reduce((s,m)=>s+(m.from===cart?movementCost(m):m.from==="central"?movementCost(m)*(m.allocations?.[cart]||0)/100:0),0); const com = cart === "existing" ? commission : 0; line(`${cartLabels[cart]}: sales ${currency(sales)}, commission ${currency(com)}, operating expenses ${currency(expensesTotal)}, recorded COGS ${currency(costs)}, estimated result ${currency(sales-com-expensesTotal-costs)}`); }
    section("Daily Sales and Balances"); for (const e of records) { line(`${e.date} · Existing ${currency(sale(e,"existing"))} (cash ${currency(e.existing.closingCash)}, UPI ${currency(e.existing.closingUpi)}) · GNIOT ${currency(e.gniot.sales)} (open ${currency(e.gniot.opening)}, close ${currency(e.gniot.closing)}) · Jagat ${currency(e.jagat.sales)} (open ${currency(e.jagat.opening)}, close ${currency(e.jagat.closing)})`); }
    section("Daily Expenses"); for (const x of expenses.filter(e=>inRange(e.date))) line(`${x.date} · ${x.vendor} · ${x.category} · ${x.cart||"central"} · ${currency(x.amount)} · ${x.paidFrom||"payment mode not specified"}`);
    section("Item-wise Purchases"); for (const item of rawMaterials) { const rows=purchaseMovements.filter(m=>(m.itemId||rawMaterialNameToId[m.itemName])===item.id); if (rows.length) line(`${item.name}: ${rows.reduce((s,m)=>s+m.quantity,0)} ${item.baseUnit}; purchase total ${currency(rows.reduce((s,m)=>s+movementCost(m),0))}`); }
    section("Recorded Consumption / Wastage"); for (const item of rawMaterials) { const rows=consumedMovements.filter(m=>(m.itemId||rawMaterialNameToId[m.itemName])===item.id); if (rows.length) line(`${item.name}: ${rows.reduce((s,m)=>s+m.quantity,0)} ${item.baseUnit}; cost ${currency(rows.reduce((s,m)=>s+movementCost(m),0))}`); }
    section("Profit & Loss (Estimated)"); line(`Gross sales ${currency(gross)}`); line(`Less platform commission ${currency(commission)}`); line(`Net revenue ${currency(netRevenue)}`); line(`Less operating expenses ${currency(operating)}`); line(`Less recorded consumed/wasted COGS ${currency(cogs)}`); line(`Estimated result ${currency(estimatedProfit)} · margin ${netRevenue ? (estimatedProfit/netRevenue*100).toFixed(1) : "0.0"}%`); line(`Cash outflow including purchases: ${currency(cashExpenses)}`); line("Purchases are excluded from operating expense above to prevent double-counting; complete consumption records are required for actual profit.");
    const pages = pdf.getNumberOfPages(); for (let p=1;p<=pages;p++){pdf.setPage(p);pdf.setFontSize(8);pdf.text(`MAGNEETOZ · ${dates[0]} to ${dates[1]}`,16,289);pdf.text(`Page ${p} of ${pages}`,194,289,{align:"right"});}
    pdf.save(`magneetoz-accounting-${dates[0]}-to-${dates[1]}.pdf`);
  }

  const selectedCart: CartId | null = tab === "Existing Cart" ? "existing" : tab === "GNIOT Cart" ? "gniot" : tab === "Jagat Market" ? "jagat" : null;
  const itemRows = rawMaterials.map(item => { const rows=purchaseMovements.filter(m=>(m.itemId||rawMaterialNameToId[m.itemName])===item.id); const used=consumedMovements.filter(m=>(m.itemId||rawMaterialNameToId[m.itemName])===item.id); return {item,qty:rows.reduce((s,m)=>s+m.quantity,0),unit:item.baseUnit,cost:rows.reduce((s,m)=>s+(m.totalCost??m.quantity*m.unitCost),0),consumed:used.reduce((s,m)=>s+m.quantity,0)}; });

  return <div className="mx-auto max-w-7xl space-y-6 text-slate-900">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ · Accounting</p><h1 className="mt-2 text-3xl font-bold">Daily Accounting & Profit Management</h1><p className="mt-1 text-slate-600">One view of saved cart entries, operating expenses, purchases, and recorded consumption.</p></div><Link href="/dashboard/daily-entry"><Button><Plus className="h-4 w-4"/>Add daily entry</Button></Link></header>
    {!configured&&<p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">Sign in and connect Firebase to view saved accounting records.</p>}{error&&<p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="flex flex-wrap items-end gap-3 p-4"><div className="min-w-44 space-y-2"><Label>Date range</Label><select className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={range} onChange={e=>setRange(e.target.value as Range)}>{["Today","Yesterday","Last 7 Days","This Month","Previous Month","Custom"].map(x=><option key={x}>{x}</option>)}</select></div>{range==="Custom"&&<><div className="space-y-2"><Label>From</Label><Input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></div><div className="space-y-2"><Label>To</Label><Input type="date" value={to} onChange={e=>setTo(e.target.value)}/></div></>}<p className="flex items-center gap-2 pb-2 text-sm text-slate-600"><CalendarDays className="h-4 w-4"/>{dates[0]} → {dates[1]}</p><Button variant="outline" className="bg-white" onClick={downloadPdf}><Download className="h-4 w-4"/>Download date-range PDF</Button></CardContent></Card>
    <div className="flex gap-2 overflow-x-auto pb-1">{tabs.map(x=><button key={x} onClick={()=>setTab(x)} className={`shrink-0 rounded-lg px-3 py-2 text-sm ${tab===x?"bg-teal-700 font-semibold text-white":"border border-slate-200 bg-white text-slate-700 hover:bg-teal-50"}`}>{x}</button>)}</div>
    {tab==="Daily Entry"&&<div className="grid gap-4 md:grid-cols-3">{cartIds.map(cart=><Card key={cart} className="border-slate-200 bg-white"><CardHeader><CardTitle>{cartLabels[cart]}</CardTitle></CardHeader><CardContent><p className="text-sm text-slate-500">Saved daily entries: {records.length}</p><p className="mt-2 text-2xl font-bold">{currency(records.reduce((s,e)=>s+sale(e,cart),0))}</p><p className="text-sm text-slate-500">Cash {currency(records.reduce((s,e)=>s+cash(e,cart),0))} · UPI {currency(records.reduce((s,e)=>s+upi(e,cart),0))}</p></CardContent></Card>)}<Card className="border-slate-200 bg-white md:col-span-3"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-5"><p className="text-sm text-slate-600">Daily entry is shared with the current reconciliation form. Cart/date duplicates are prevented there; edit saved entries from that page.</p><Link href="/dashboard/daily-entry"><Button>Open daily entry form</Button></Link></CardContent></Card></div>}
    {selectedCart&&<Card className="border-slate-200 bg-white"><CardHeader><CardTitle>{tab} · Daily performance</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Date</th><th>Sales</th><th>Cash</th><th>UPI</th><th>Commission</th><th>Expenses</th><th>Opening</th><th>Closing</th></tr></thead><tbody>{records.map(e=><tr key={e.id} className="border-b border-slate-100"><td className="p-2">{e.date}</td><td>{currency(sale(e,selectedCart))}</td><td>{currency(cash(e,selectedCart))}</td><td>{currency(upi(e,selectedCart))}</td><td>{currency(selectedCart==="existing"?entryCommission(e):0)}</td><td>{currency(cartExpensesForDate(e,expenses,e.date,selectedCart))}</td><td>{currency(opening(e,selectedCart))}</td><td>{currency(closing(e,selectedCart))}</td></tr>)}</tbody></table>{!records.length&&<p className="p-3 text-sm text-slate-500">No saved records in this date range.</p>}</CardContent></Card>}
    {tab==="Expenses & Purchases"&&<div className="grid gap-4 lg:grid-cols-2"><Card className="border-slate-200 bg-white"><CardHeader><CardTitle>Expenses & cash purchases</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{currency(cashExpenses)}</p><p className="mb-3 text-sm text-slate-500">Cash outflow from saved expenses, including raw material purchases.</p>{expenses.filter(e=>inRange(e.date)).map(e=><div key={e.id} className="flex justify-between border-t py-2 text-sm"><span>{e.date} · {e.vendor} · {e.category}</span><b>{currency(e.amount)}</b></div>)}</CardContent></Card><Card className="border-slate-200 bg-white"><CardHeader><CardTitle>Item-wise purchases</CardTitle></CardHeader><CardContent className="space-y-2">{itemRows.map(row=><div key={row.item.id} className="flex justify-between border-t py-2 text-sm"><span>{row.item.name} · {row.qty} {row.unit}</span><b>{currency(row.cost)}</b></div>)}<Link href="/dashboard/inventory" className="inline-block pt-3 text-sm font-medium text-teal-800">Manage item purchases and consumption →</Link></CardContent></Card></div>}
    {tab==="Profit & Loss"&&<><section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[["Gross sales",gross],["Platform commission",commission],["Net revenue",netRevenue],["Operating expenses",operating],["Recorded COGS",cogs],[["Estimated result",estimatedProfit][0],estimatedProfit]].map(([label,value])=><Card key={String(label)} className="border-slate-200 bg-white"><CardContent className="p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-xl font-bold">{currency(Number(value))}</p>{label==="Estimated result"&&<p className="mt-1 text-xs text-slate-500">{netRevenue?(estimatedProfit/netRevenue*100).toFixed(1):"0.0"}% of net revenue</p>}</CardContent></Card>)}</section><p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Estimated result deducts operating expenses and recorded consumption/wastage only. Purchases are held separately to avoid double-counting. Treat this as an estimate until all inventory consumption and costs are entered.</p></>}
    {tab==="Reports & PDF"&&<Card className="border-slate-200 bg-white"><CardHeader><CardTitle>Date-wise financial report</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-slate-600">The PDF includes sales and collections, all three carts, commissions, daily expenses, item purchases and recorded consumption, estimated P&L, opening/closing balances, and a daily summary table.</p><Button onClick={downloadPdf}><Download className="h-4 w-4"/>Generate PDF for {dates[0]} to {dates[1]}</Button></CardContent></Card>}
    {tab==="Item-wise Analytics"&&<Card className="border-slate-200 bg-white"><CardHeader><CardTitle>Item analytics · {dates[0]} to {dates[1]}</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Item</th><th>Purchased</th><th>Purchase cost</th><th>Consumed / wasted</th></tr></thead><tbody>{itemRows.map(row=><tr key={row.item.id} className="border-b border-slate-100"><td className="p-2">{row.item.name}</td><td>{row.qty} {row.unit}</td><td>{currency(row.cost)}</td><td>{row.consumed} {row.unit}</td></tr>)}</tbody></table><p className="mt-3 text-xs text-slate-500">Items with no recorded movement show zero. Consumption totals use saved stock movements; purchases remain separate.</p></CardContent></Card>}
  </div>;
}
