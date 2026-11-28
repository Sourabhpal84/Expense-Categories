import type { Expense } from "@/types";

export const cartIds = ["existing", "gniot", "jagat"] as const;
export type CartId = (typeof cartIds)[number];
export const cartLabels: Record<CartId, string> = {
  existing: "Existing Cart",
  gniot: "GNIOT College Cart",
  jagat: "Jagat Market Cart"
};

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
export type StockItem = { id: string; userId: string; name: string; location: StockLocation; quantity: number; unit: string; lowStockAt: number; unitCost: number; updatedAt: string };
export type StockMovement = { id: string; userId: string; date: string; itemName: string; type: "purchase" | "transfer" | "consumption" | "wastage"; from?: StockLocation; to?: StockLocation; quantity: number; unitCost: number; description: string; allocations?: Partial<Record<CartId,number>>; createdAt: string };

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
export function cartExpensesForDate(entry: DailyEntry | undefined, expenses: Expense[], date: string, cart: CartId) {
  const itemized=expenses.filter(item=>item.date===date&&item.cart===cart);
  const centralAllocations=expenses.filter(item=>item.date===date&&item.cart==="central"&&item.allocations);
  const detailTotal=itemized.reduce((sum,item)=>sum+item.amount,0)+centralAllocations.reduce((sum,item)=>sum+item.amount*(item.allocations?.[cart]||0)/100,0);
  const dailyTotal=entry?(cart==="existing"?entry.existing.expenses:entry[cart].expenses):0;
  return itemized.length||centralAllocations.length?Math.max(detailTotal,dailyTotal):dailyTotal;
}
export function expensesForPeriod(entries: DailyEntry[], expenses: Expense[], predicate: (date:string)=>boolean, cart?:CartId) {
  const entryByDate=new Map(entries.map(entry=>[entry.date,entry]));
  const dates=new Set([...entries.map(entry=>entry.date),...expenses.map(item=>item.date)].filter(predicate));
  return Array.from(dates).reduce((total,date)=>{
    const entry=entryByDate.get(date);
    if(cart)return total+cartExpensesForDate(entry,expenses,date,cart);
    const cartTotal=cartIds.reduce((sum,id)=>sum+cartExpensesForDate(entry,expenses,date,id),0);
    const central=expenses.filter(item=>item.date===date&&(!item.cart||item.cart==="central")&&!item.allocations).reduce((sum,item)=>sum+item.amount,0);
    return total+cartTotal+central;
  },0);
}
