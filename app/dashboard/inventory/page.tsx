"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Boxes, PackagePlus, Repeat2, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { moveRawMaterial, recordRawMaterialDay, type RawMaterialDailyRow } from "@/services/magneetoz-service";
import { cartIds, cartLabels, rawMaterialById, rawMaterialClosingStock, rawMaterialGroups, rawMaterialNameToId, rawMaterials, toBaseQuantity, type CartId, type RawMaterialId, type StockLocation } from "@/types/magneetoz";
import { currency } from "@/lib/utils";
import type { FinanceAccount } from "@/types";

type ItemDraft = { openingQty: string; purchaseQty: string; purchaseRate: string; consumptionQty: string; unit: string; supplier: string; notes: string };
type DailyDraft = { date: string; purchaseLocation: StockLocation; consumptionCart: CartId; paidFrom: FinanceAccount; rows: Record<RawMaterialId, ItemDraft> };
type LocationFilter = "all" | StockLocation;

const locations: { id: StockLocation; label: string }[] = [
  { id: "central", label: "Central stock" },
  ...cartIds.map((id) => ({ id, label: cartLabels[id] }))
];
const paymentModes: { id: FinanceAccount; label: string }[] = [
  { id: "shop_cash", label: "Shop cash" },
  { id: "business_bank_upi", label: "Business bank / UPI" },
  { id: "owner_personal_upi", label: "Owner personal UPI" },
  { id: "unknown", label: "Not recorded" }
];
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const today = () => new Date().toLocaleDateString("en-CA");
const blankRows = (): Record<RawMaterialId, ItemDraft> => Object.fromEntries(rawMaterials.map((item) => [item.id, {
  openingQty: "", purchaseQty: "", purchaseRate: "", consumptionQty: "", unit: item.units[0].label, supplier: "", notes: ""
}])) as Record<RawMaterialId, ItemDraft>;
const newDailyDraft = (date = today()): DailyDraft => ({ date, purchaseLocation: "existing", consumptionCart: "existing", paidFrom: "unknown", rows: blankRows() });
const draftKey = (userId: string, date: string) => `magneetoz-raw-material-${userId}-${date}`;
const unitPrice = (value: string) => Number(value || 0);
const quantityValue = (value: string) => Number(value || 0);
const money = (value: number) => currency(value);

function movementItemId(item: { itemId?: RawMaterialId; itemName: string }): RawMaterialId | undefined {
  return item.itemId || rawMaterialNameToId[item.itemName];
}
function movementBaseQuantity(itemId: RawMaterialId, quantity: number, unit?: string) {
  try { return toBaseQuantity(itemId, quantity, unit || rawMaterialById[itemId].baseUnit); }
  catch { return quantity; }
}

export default function InventoryPage() {
  const { user, configured } = useAuth();
  const { stockItems, stockMovements, error } = useMagneetozData();
  const [daily, setDaily] = useState<DailyDraft>(() => newDailyDraft());
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error" | "info">("info");
  const [reportMonth, setReportMonth] = useState(String(new Date().getMonth() + 1).padStart(2, "0"));
  const [reportYear, setReportYear] = useState(String(new Date().getFullYear()));
  const [reportCart, setReportCart] = useState<LocationFilter>("all");
  const [reportItem, setReportItem] = useState<RawMaterialId | "all">("all");
  const [move, setMove] = useState({ type: "transfer" as "transfer" | "wastage", itemId: rawMaterials[0].id, from: "central" as StockLocation, to: "existing" as StockLocation, quantity: "", unit: rawMaterials[0].units[0].label, date: today(), notes: "" });

  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(draftKey(user.uid, daily.date));
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DailyDraft>;
        setDaily((current) => ({ ...current, ...parsed, date: daily.date, rows: { ...blankRows(), ...(parsed.rows || {}) } }));
      }
    } catch { /* Keep the blank draft if local data is invalid. */ }
    setReady(true);
  // Load once per signed-in account; date changes use loadDateDraft below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  useEffect(() => {
    if (ready && user) localStorage.setItem(draftKey(user.uid, daily.date), JSON.stringify(daily));
  }, [daily, ready, user]);

  const monthKey = `${reportYear}-${reportMonth}`;
  const monthEnd = `${monthKey}-31`;
  const reportRows = useMemo(() => rawMaterials
    .filter((item) => reportItem === "all" || item.id === reportItem)
    .map((item) => {
      const itemMoves = stockMovements.filter((movement) => movementItemId(movement) === item.id);
      const selectedLocation = (movement: typeof itemMoves[number]) => reportCart === "all" || movement.from === reportCart || movement.to === reportCart;
      const periodMoves = itemMoves.filter((movement) => movement.date.startsWith(monthKey) && selectedLocation(movement));
      const purchased = periodMoves.filter((movement) => movement.type === "purchase" && (reportCart === "all" || movement.to === reportCart));
      const consumed = periodMoves.filter((movement) => movement.type === "consumption" && (reportCart === "all" || movement.from === reportCart));
      const wasted = periodMoves.filter((movement) => movement.type === "wastage" && (reportCart === "all" || movement.from === reportCart));
      const purchasedQty = purchased.reduce((sum, movement) => sum + movementBaseQuantity(item.id, movement.quantity, movement.unit), 0);
      const consumedQty = consumed.reduce((sum, movement) => sum + movementBaseQuantity(item.id, movement.quantity, movement.unit), 0);
      const wastedQty = wasted.reduce((sum, movement) => sum + movementBaseQuantity(item.id, movement.quantity, movement.unit), 0);
      const purchaseCost = purchased.reduce((sum, movement) => sum + (movement.totalCost ?? movement.quantity * movement.unitCost), 0);
      const locationsToSum: StockLocation[] = reportCart === "all" ? ["central", ...cartIds] : [reportCart];
      const closing = rawMaterialClosingStock(stockMovements, item.id, locationsToSum, monthEnd);
      return { item, purchasedQty, consumedQty, wastedQty, closing, purchaseCost };
    }), [monthEnd, monthKey, reportCart, reportItem, stockMovements]);

  const saveMessage = (text: string, kind: "success" | "error" | "info") => { setMessage(text); setMessageKind(kind); };
  function updateItem(itemId: RawMaterialId, key: keyof ItemDraft, value: string) {
    setDaily((current) => ({ ...current, rows: { ...current.rows, [itemId]: { ...current.rows[itemId], [key]: value } } }));
  }
  function loadDateDraft(date: string) {
    let next = newDailyDraft(date);
    if (user) {
      try {
        const raw = localStorage.getItem(draftKey(user.uid, date));
        if (raw) { const parsed = JSON.parse(raw) as Partial<DailyDraft>; next = { ...next, ...parsed, date, rows: { ...blankRows(), ...(parsed.rows || {}) } }; }
      } catch { /* Start a fresh date draft. */ }
    }
    setDaily(next);
  }

  async function saveDaily(e: FormEvent) {
    e.preventDefault();
    if (!user || !configured) return saveMessage("Sign in and connect Firebase to save stock records.", "error");
    const payload: RawMaterialDailyRow[] = rawMaterials.map((item) => {
      const row = daily.rows[item.id];
      return { itemId: item.id, unit: row.unit, openingQuantity: quantityValue(row.openingQty), purchaseQuantity: quantityValue(row.purchaseQty), purchaseUnitPrice: unitPrice(row.purchaseRate), consumptionQuantity: quantityValue(row.consumptionQty), supplier: row.supplier, notes: row.notes };
    });
    const hasWork = payload.some((row) => (row.openingQuantity || 0) > 0 || (row.purchaseQuantity || 0) > 0 || (row.consumptionQuantity || 0) > 0);
    if (!hasWork) return saveMessage("No stock movement to save. Blank and zero fields are okay.", "info");
    setSaving(true);
    try {
      await recordRawMaterialDay(user.uid, { date: daily.date, purchaseLocation: daily.purchaseLocation, consumptionCart: daily.consumptionCart, paidFrom: daily.paidFrom, rows: payload });
      localStorage.removeItem(draftKey(user.uid, daily.date));
      setDaily((current) => ({ ...newDailyDraft(current.date), purchaseLocation: current.purchaseLocation, consumptionCart: current.consumptionCart, paidFrom: current.paidFrom }));
      saveMessage("Daily stock records saved. Purchases, consumption, and any linked expense are recorded separately.", "success");
    } catch (reason) { saveMessage(reason instanceof Error ? reason.message : "Could not save stock records.", "error"); }
    finally { setSaving(false); }
  }

  async function saveTransferOrWastage(e: FormEvent) {
    e.preventDefault();
    if (!user || !configured) return saveMessage("Sign in and connect Firebase to save stock movements.", "error");
    try {
      await moveRawMaterial(user.uid, { ...move, quantity: Number(move.quantity), itemId: move.itemId as RawMaterialId, date: move.date, notes: move.notes });
      setMove((current) => ({ ...current, quantity: "", notes: "" }));
      saveMessage(move.type === "transfer" ? "Stock transfer saved. It did not create a purchase or expense." : "Wastage saved and removed from stock.", "success");
    } catch (reason) { saveMessage(reason instanceof Error ? reason.message : "Could not save stock movement.", "error"); }
  }

  function changeMoveItem(itemId: RawMaterialId) {
    setMove((current) => ({ ...current, itemId, unit: rawMaterialById[itemId].units[0].label }));
  }

  const bannerClass = messageKind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : messageKind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-sky-200 bg-sky-50 text-sky-900";
  const itemStock = (itemId: RawMaterialId, location: StockLocation) => stockItems.find((stock) => (stock.itemId === itemId || (!stock.itemId && stock.name === rawMaterialById[itemId].name)) && stock.location === location);
  const numberInputClass = "bg-white text-slate-900";

  return <div className="mx-auto max-w-7xl space-y-6 text-slate-900">
    <header>
      <p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ · Raw materials</p>
      <h1 className="mt-2 text-3xl font-bold">Raw Material & Daily Consumption</h1>
      <p className="mt-1 text-slate-600">Only the 17 MAGNEETOZ ingredients are listed. Purchases, consumption, stock, and cart transfers are recorded separately.</p>
    </header>
    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in with Firebase to save and load stock records.</p>}
    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">{error}</p>}

    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><PackagePlus className="h-5 w-5 text-teal-700"/>Daily purchases & consumption</CardTitle>
        <p className="text-sm text-slate-600">Every item stays visible. Blank and zero values are ignored. If no price is known, a purchase is still accepted and its cost is recorded as ₹0 until entered.</p>
      </CardHeader>
      <CardContent>
        <form onSubmit={saveDaily} className="space-y-5">
          <div className="grid gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2"><Label htmlFor="raw-date">Date</Label><Input id="raw-date" type="date" value={daily.date} onChange={(event) => loadDateDraft(event.target.value)} className={numberInputClass}/></div>
            <div className="space-y-2"><Label htmlFor="purchase-location">Purchase stock location</Label><select id="purchase-location" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={daily.purchaseLocation} onChange={(event) => setDaily((current) => ({ ...current, purchaseLocation: event.target.value as StockLocation }))}>{locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="consumption-cart">Consumption cart</Label><select id="consumption-cart" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={daily.consumptionCart} onChange={(event) => setDaily((current) => ({ ...current, consumptionCart: event.target.value as CartId }))}>{cartIds.map((cart) => <option key={cart} value={cart}>{cartLabels[cart]}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="purchase-payment">Purchase paid from</Label><select id="purchase-payment" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={daily.paidFrom} onChange={(event) => setDaily((current) => ({ ...current, paidFrom: event.target.value as FinanceAccount }))}>{paymentModes.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}</option>)}</select></div>
          </div>

          {rawMaterialGroups.map((group) => <details key={group.id} open className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <summary className="cursor-pointer bg-slate-50 px-4 py-3 text-lg font-semibold">{group.label} <span className="ml-2 text-sm font-normal text-slate-500">{group.items.length} items · expand/collapse</span></summary>
            <div className="space-y-3 p-3 sm:p-4">
              {group.items.map((item) => {
                const draft = daily.rows[item.id];
                const total = quantityValue(draft.purchaseQty) * unitPrice(draft.purchaseRate);
                return <section key={item.id} className="rounded-lg border border-slate-200 p-3 sm:p-4">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">{item.name}</h3><span className="text-xs text-slate-500">Stock unit: {item.baseUnit}</span></div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1"><Label htmlFor={`${item.id}-opening`}>Opening stock (one-time)</Label><Input id={`${item.id}-opening`} type="number" min="0" step={item.baseUnit === "pieces" ? "1" : "0.001"} inputMode="decimal" placeholder="Optional" value={draft.openingQty} onChange={(event) => updateItem(item.id, "openingQty", event.target.value)} className={numberInputClass}/></div>
                    <div className="space-y-1"><Label htmlFor={`${item.id}-purchase`}>Purchase quantity</Label><Input id={`${item.id}-purchase`} type="number" min="0" step={item.baseUnit === "pieces" ? "1" : "0.001"} inputMode="decimal" placeholder="Optional" value={draft.purchaseQty} onChange={(event) => updateItem(item.id, "purchaseQty", event.target.value)} className={numberInputClass}/></div>
                    <div className="space-y-1"><Label htmlFor={`${item.id}-unit`}>Unit</Label><select id={`${item.id}-unit`} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={draft.unit} onChange={(event) => updateItem(item.id, "unit", event.target.value)}>{item.units.map((unit) => <option key={unit.label} value={unit.label}>{unit.label}</option>)}</select></div>
                    <div className="space-y-1"><Label htmlFor={`${item.id}-rate`}>Purchase price per {draft.unit} (₹)</Label><Input id={`${item.id}-rate`} type="number" min="0" step="0.01" inputMode="decimal" placeholder="Optional" value={draft.purchaseRate} onChange={(event) => updateItem(item.id, "purchaseRate", event.target.value)} className={numberInputClass}/><p className="text-xs text-slate-500">Purchase total: {money(total)}</p></div>
                    <div className="space-y-1"><Label htmlFor={`${item.id}-consumed`}>Consumed quantity</Label><Input id={`${item.id}-consumed`} type="number" min="0" step={item.baseUnit === "pieces" ? "1" : "0.001"} inputMode="decimal" placeholder="Optional" value={draft.consumptionQty} onChange={(event) => updateItem(item.id, "consumptionQty", event.target.value)} className={numberInputClass}/></div>
                    <div className="space-y-1"><Label htmlFor={`${item.id}-supplier`}>Supplier (optional)</Label><Input id={`${item.id}-supplier`} value={draft.supplier} onChange={(event) => updateItem(item.id, "supplier", event.target.value)} className={numberInputClass}/></div>
                    <div className="space-y-1 sm:col-span-2"><Label htmlFor={`${item.id}-notes`}>Notes (optional)</Label><Input id={`${item.id}-notes`} value={draft.notes} onChange={(event) => updateItem(item.id, "notes", event.target.value)} className={numberInputClass}/></div>
                  </div>
                </section>;
              })}
            </div>
          </details>)}

          <div className="flex flex-wrap gap-3"><Button type="submit" disabled={saving} className="h-11"><Save className="h-4 w-4"/>{saving ? "Saving…" : "Save daily stock entry"}</Button><Button type="button" variant="outline" className="h-11 bg-white" onClick={() => { if (!window.confirm("Clear this unsaved daily stock draft?")) return; const next = newDailyDraft(daily.date); setDaily(next); if (user) localStorage.removeItem(draftKey(user.uid, daily.date)); saveMessage("Draft cleared.", "success"); }}><Trash2 className="h-4 w-4"/>Clear draft</Button></div>
        </form>
      </CardContent>
    </Card>

    {message && <p role={messageKind === "error" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm font-medium ${bannerClass}`}>{message}</p>}

    <section>
      <h2 className="mb-3 text-xl font-semibold">Current stock by location</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {locations.map((location) => <Card key={location.id} className="border-slate-200 bg-white shadow-sm">
          <CardHeader><CardTitle className="text-base">{location.label}</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {rawMaterials.map((item) => {
              const stock = itemStock(item.id, location.id);
              const quantity = stock ? movementBaseQuantity(item.id, stock.quantity, stock.unit) : 0;
              return <div key={item.id} className="flex items-center justify-between gap-3 rounded-md border border-slate-100 px-3 py-2 text-sm">
                <span>{item.name}</span><span className={stock && stock.lowStockAt > 0 && quantity <= stock.lowStockAt ? "font-semibold text-rose-700" : "font-medium text-slate-700"}>{quantity.toLocaleString("en-IN", { maximumFractionDigits: 3 })} {item.baseUnit}</span>
              </div>;
            })}
          </CardContent>
        </Card>)}
      </div>
    </section>

    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><Repeat2 className="h-5 w-5 text-teal-700"/>Stock transfer & wastage</CardTitle><p className="text-sm text-slate-600">Transfers move stock between locations without creating a new purchase or expense.</p></CardHeader>
      <CardContent><form onSubmit={saveTransferOrWastage} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2"><Label htmlFor="movement-type">Movement</Label><select id="movement-type" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={move.type} onChange={(event) => setMove((current) => ({ ...current, type: event.target.value as "transfer" | "wastage" }))}><option value="transfer">Transfer</option><option value="wastage">Wastage</option></select></div>
        <div className="space-y-2"><Label htmlFor="movement-item">Item</Label><select id="movement-item" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={move.itemId} onChange={(event) => changeMoveItem(event.target.value as RawMaterialId)}>{rawMaterials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="movement-from">From location</Label><select id="movement-from" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={move.from} onChange={(event) => setMove((current) => ({ ...current, from: event.target.value as StockLocation }))}>{locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}</select></div>
        {move.type === "transfer" && <div className="space-y-2"><Label htmlFor="movement-to">To location</Label><select id="movement-to" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={move.to} onChange={(event) => setMove((current) => ({ ...current, to: event.target.value as StockLocation }))}>{locations.filter((location) => location.id !== move.from).map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}</select></div>}
        <div className="space-y-2"><Label htmlFor="movement-qty">Quantity</Label><Input id="movement-qty" type="number" min={rawMaterialById[move.itemId].baseUnit === "pieces" ? "1" : "0.001"} step={rawMaterialById[move.itemId].baseUnit === "pieces" ? "1" : "0.001"} value={move.quantity} onChange={(event) => setMove((current) => ({ ...current, quantity: event.target.value }))} className={numberInputClass}/></div>
        <div className="space-y-2"><Label htmlFor="movement-unit">Unit</Label><select id="movement-unit" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={move.unit} onChange={(event) => setMove((current) => ({ ...current, unit: event.target.value }))}>{rawMaterialById[move.itemId].units.map((unit) => <option key={unit.label} value={unit.label}>{unit.label}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="movement-date">Date</Label><Input id="movement-date" type="date" value={move.date} onChange={(event) => setMove((current) => ({ ...current, date: event.target.value }))} className={numberInputClass}/></div>
        <div className="space-y-2"><Label htmlFor="movement-notes">Notes (optional)</Label><Input id="movement-notes" value={move.notes} onChange={(event) => setMove((current) => ({ ...current, notes: event.target.value }))} className={numberInputClass}/></div>
        <Button className="sm:col-span-2 lg:col-span-4"><Boxes className="h-4 w-4"/>Save {move.type}</Button>
      </form></CardContent>
    </Card>

    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader><CardTitle>Monthly item-wise purchase & consumption</CardTitle><p className="text-sm text-slate-600">Closing stock is reconstructed from the movement history through the selected month end.</p></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1"><Label htmlFor="report-month">Month</Label><select id="report-month" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={reportMonth} onChange={(event) => setReportMonth(event.target.value)}>{months.map((month, index) => <option key={month} value={String(index + 1).padStart(2, "0")}>{month}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor="report-year">Year</Label><Input id="report-year" type="number" min="2000" max="9999" value={reportYear} onChange={(event) => setReportYear(event.target.value)} className={numberInputClass}/></div>
          <div className="space-y-1"><Label htmlFor="report-cart">Cart / location</Label><select id="report-cart" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={reportCart} onChange={(event) => setReportCart(event.target.value as LocationFilter)}><option value="all">All MAGNEETOZ locations</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor="report-item">Item</Label><select id="report-item" className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm" value={reportItem} onChange={(event) => setReportItem(event.target.value as RawMaterialId | "all")}><option value="all">All 17 items</option>{rawMaterials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="p-3">Item</th><th>Purchased qty</th><th>Consumed qty</th><th>Wastage</th><th>Closing stock</th><th className="text-right">Purchase cost</th></tr></thead><tbody>{reportRows.map((row) => <tr key={row.item.id} className="border-t border-slate-100"><td className="p-3 font-medium">{row.item.name}</td><td>{row.purchasedQty.toLocaleString("en-IN", { maximumFractionDigits: 3 })} {row.item.baseUnit}</td><td>{row.consumedQty.toLocaleString("en-IN", { maximumFractionDigits: 3 })} {row.item.baseUnit}</td><td>{row.wastedQty.toLocaleString("en-IN", { maximumFractionDigits: 3 })} {row.item.baseUnit}</td><td>{row.closing.toLocaleString("en-IN", { maximumFractionDigits: 3 })} {row.item.baseUnit}</td><td className="p-3 text-right">{money(row.purchaseCost)}</td></tr>)}</tbody></table></div>
        {reportRows.length === 0 && <p className="text-sm text-slate-500">No items match the selected report filter.</p>}
      </CardContent>
    </Card>

    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader><CardTitle>Recent movement history</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="p-3">Date</th><th>Item</th><th>Movement</th><th>Location</th><th>Quantity</th><th>Supplier</th><th>Cost</th><th>Notes</th></tr></thead><tbody>{stockMovements.slice(0, 60).map((movement) => <tr key={movement.id} className="border-t border-slate-100"><td className="p-3">{movement.date}</td><td>{movement.itemName}</td><td className="capitalize">{movement.type}</td><td>{movement.from ? locations.find((location) => location.id === movement.from)?.label : movement.to ? locations.find((location) => location.id === movement.to)?.label : "—"}</td><td>{(movement.enteredQuantity ?? movement.quantity).toLocaleString("en-IN", { maximumFractionDigits: 3 })} {movement.enteredUnit || movement.unit || ""}</td><td>{movement.supplier || "—"}</td><td>{movement.type === "purchase" ? money(movement.totalCost ?? movement.quantity * movement.unitCost) : "—"}</td><td>{movement.description || "—"}</td></tr>)}</tbody></table>{stockMovements.length === 0 && <p className="p-3 text-slate-500">No raw-material movements saved yet.</p>}</CardContent>
    </Card>
  </div>;
}
