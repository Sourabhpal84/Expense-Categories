import type { Expense } from "@/types";

export const cartIds = ["existing", "gniot", "jagat"] as const;
export type CartId = (typeof cartIds)[number];
export const cartLabels: Record<CartId, string> = {
  existing: "Existing Cart",
  gniot: "GNIOT College Cart",
  jagat: "Jagat Market Cart"
};

export type RawMaterialId = "fries" | "burger-bun" | "cheese-slice" | "onion" | "peri-peri-powder" | "herb-chilli" | "white-cheese-dressing" | "magneetoz-mayo" | "oil" | "food-paper" | "packaging-bag" | "milk" | "ice" | "frappe" | "sugar" | "glass" | "straw";
export type RawMaterial = { id: RawMaterialId; name: string; baseUnit: string; units: { label: string; factor: number }[] };
type RawMaterialGroup = { id: "burger-fries" | "cold-coffee"; label: string; items: RawMaterial[] };

export type DailyEntry = {
  id: string;
  userId: string;
  date: string;
  existing: {
    openingCash: number; openingUpi: number; cashSales: number; upiSales: number;
    ownlySales: number; swiggySales: number; zomatoSales: number; expenses: number; cashExpenses: number; upiExpenses: number;
    closingCash: number; closingUpi: number;
  };
  gniot: { opening: number; sales: number; cashSales: number; upiSales: number; expenses: number; closing: number; closingCash: number; closingUpi: number };
  jagat: { opening: number; sales: number; cashSales: number; upiSales: number; expenses: number; closing: number; closingCash: number; closingUpi: number };
  cartName?: string;
  additionalCarts?: Array<{ name: string; cashSales: number; upiSales: number; ownlySales: number; zomatoSales: number; swiggySales: number }>;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export type BankId = "kotak" | "indian" | "sbi";
export const bankLabels: Record<BankId, string> = { kotak: "Kotak Bank", indian: "Indian Bank", sbi: "State Bank of India (SBI)" };
export type BankAccount = { id: string; userId: string; bankId: BankId; openingBalance: number; updatedAt: string };
export type BankTransaction = {
  id: string; userId: string; bankId: BankId; date: string; type: "deposit" | "withdrawal" | "transfer_in" | "transfer_out";
  amount: number; description: string; createdAt: string;
};

export type StockLocation = "central" | CartId;
export const rawMaterialGroups: RawMaterialGroup[] = [
  {
    id: "burger-fries",
    label: "Burger & Fries",
    items: [
      { id: "fries", name: "Fries", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "burger-bun", name: "Burger Bun", baseUnit: "pieces", units: [{ label: "pieces", factor: 1 }] },
      { id: "cheese-slice", name: "Cheese Slice", baseUnit: "pieces", units: [{ label: "pieces", factor: 1 }] },
      { id: "onion", name: "Onion", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "peri-peri-powder", name: "Peri Peri Powder", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "herb-chilli", name: "Herb Chilli", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "white-cheese-dressing", name: "White Cheese Dressing", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "magneetoz-mayo", name: "MAGNEETOZ Mayo", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "oil", name: "Oil", baseUnit: "litres", units: [{ label: "litres", factor: 1 }, { label: "ml", factor: 0.001 }] },
      { id: "food-paper", name: "Food Paper", baseUnit: "pieces", units: [{ label: "pieces", factor: 1 }] },
      { id: "packaging-bag", name: "Packaging Bag", baseUnit: "pieces", units: [{ label: "pieces", factor: 1 }] }
    ]
  },
  {
    id: "cold-coffee",
    label: "Cold Coffee",
    items: [
      { id: "milk", name: "Milk", baseUnit: "litres", units: [{ label: "litres", factor: 1 }, { label: "ml", factor: 0.001 }] },
      { id: "ice", name: "Ice", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "frappe", name: "Frappe", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "sugar", name: "Sugar", baseUnit: "kg", units: [{ label: "kg", factor: 1 }, { label: "g", factor: 0.001 }] },
      { id: "glass", name: "Glass", baseUnit: "pieces", units: [{ label: "pieces", factor: 1 }] },
      { id: "straw", name: "Straw", baseUnit: "pieces", units: [{ label: "pieces", factor: 1 }] }
    ]
  }
] ;

export const rawMaterials = rawMaterialGroups.flatMap((group) => group.items);
export const rawMaterialById = Object.fromEntries(rawMaterials.map((item) => [item.id, item])) as Record<RawMaterialId, RawMaterial>;
export const rawMaterialNameToId = Object.fromEntries(rawMaterials.map((item) => [item.name, item.id])) as Record<string, RawMaterialId | undefined>;
export const toBaseQuantity = (itemId: RawMaterialId, quantity: number, unit: string) => {
  const item = rawMaterialById[itemId];
  const selectedUnit = item.units.find((candidate) => candidate.label === unit);
  if (!selectedUnit) throw new Error(`Unsupported unit for ${item.name}.`);
  return quantity * selectedUnit.factor;
};

export function rawMaterialClosingStock(movements: StockMovement[], itemId: RawMaterialId, locations: StockLocation[], throughDate: string) {
  const locationSet = new Set(locations);
  return Math.max(0, movements.filter((movement) => {
    const movementItem = movement.itemId || rawMaterialNameToId[movement.itemName];
    return movementItem === itemId && movement.date <= throughDate;
  }).reduce((balance, movement) => {
    let quantity: number;
    try { quantity = toBaseQuantity(itemId, movement.quantity, movement.unit || rawMaterialById[itemId].baseUnit); }
    catch { quantity = movement.quantity; }
    if ((movement.type === "opening" || movement.type === "purchase") && movement.to && locationSet.has(movement.to)) return balance + quantity;
    if (movement.type === "transfer") return balance + (movement.to && locationSet.has(movement.to) ? quantity : 0) - (movement.from && locationSet.has(movement.from) ? quantity : 0);
    if ((movement.type === "consumption" || movement.type === "wastage") && movement.from && locationSet.has(movement.from)) return balance - quantity;
    return balance;
  }, 0));
}

export type StockItem = { id: string; userId: string; itemId?: RawMaterialId; name: string; location: StockLocation; quantity: number; unit: string; lowStockAt: number; unitCost: number; updatedAt: string };
export type StockMovement = {
  id: string; userId: string; date: string; itemId?: RawMaterialId; itemName: string;
  type: "opening" | "purchase" | "transfer" | "consumption" | "wastage"; from?: StockLocation; to?: StockLocation;
  quantity: number; unit?: string; enteredQuantity?: number; enteredUnit?: string; unitCost: number; totalCost?: number;
  description: string; supplier?: string; expenseId?: string; allocations?: Partial<Record<CartId,number>>; createdAt: string
};

export function entrySales(entry: DailyEntry) {
  const existing = entry.existing.cashSales + entry.existing.upiSales + entry.existing.ownlySales + entry.existing.swiggySales + entry.existing.zomatoSales;
  return existing + entry.gniot.sales + entry.jagat.sales;
}
export function entryCommission(entry: DailyEntry) {
  return entry.existing.swiggySales * 0.35 + entry.existing.zomatoSales * 0.45;
}
export function entryExpenses(entry: DailyEntry) {
  return entry.existing.expenses + entry.gniot.expenses + entry.jagat.expenses;
}
export function cartConsumedCost(movements: StockMovement[], date: string, cart: CartId) {
  return movements.filter(item=>item.date===date&&(item.type==="consumption"||item.type==="wastage")).reduce((sum,item)=>{
    const cost=item.quantity*item.unitCost;
    return sum+(item.from===cart?cost:item.from==="central"?cost*(item.allocations?.[cart]||0)/100:0);
  },0);
}
export function cartExpensesForDate(entry: DailyEntry | undefined, expenses: Expense[], date: string, cart: CartId, includeStockPurchases = false) {
  const itemized=expenses.filter(item=>item.date===date&&item.cart===cart&&(includeStockPurchases||item.sourceType!=="stock_purchase"));
  const centralAllocations=expenses.filter(item=>item.date===date&&item.cart==="central"&&item.allocations&&(includeStockPurchases||item.sourceType!=="stock_purchase"));
  const detailTotal=itemized.reduce((sum,item)=>sum+item.amount,0)+centralAllocations.reduce((sum,item)=>sum+item.amount*(item.allocations?.[cart]||0)/100,0);
  const dailyTotal=entry?(cart==="existing"?entry.existing.expenses:entry[cart].expenses):0;
  return itemized.length||centralAllocations.length?Math.max(detailTotal,dailyTotal):dailyTotal;
}
export function expensesForPeriod(entries: DailyEntry[], expenses: Expense[], predicate: (date:string)=>boolean, cart?:CartId) {
  const entryByDate=new Map(entries.map(entry=>[entry.date,entry]));
  const dates=new Set([...entries.map(entry=>entry.date),...expenses.map(item=>item.date)].filter(predicate));
  return Array.from(dates).reduce((total,date)=>{
    const entry=entryByDate.get(date);
    if(cart)return total+cartExpensesForDate(entry,expenses,date,cart,true);
    const cartTotal=cartIds.reduce((sum,id)=>sum+cartExpensesForDate(entry,expenses,date,id,true),0);
    const central=expenses.filter(item=>item.date===date&&(!item.cart||item.cart==="central")&&!item.allocations).reduce((sum,item)=>sum+item.amount,0);
    return total+cartTotal+central;
  },0);
}

export function operatingExpensesForPeriod(entries: DailyEntry[], expenses: Expense[], predicate: (date:string)=>boolean) {
  return expensesForPeriod(entries, expenses.filter((item) => item.sourceType !== "stock_purchase"), predicate);
}
