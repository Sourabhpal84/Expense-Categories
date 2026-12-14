import { collection, doc, onSnapshot, query, serverTimestamp, where, writeBatch, runTransaction, type DocumentSnapshot } from "firebase/firestore";
import { db } from "@/firebase/config";
import type { Expense, FinanceAccount } from "@/types";
import { rawMaterialById, toBaseQuantity, type BankAccount, type BankId, type BankTransaction, type CartId, type DailyEntry, type RawMaterialId, type StockItem, type StockLocation, type StockMovement } from "@/types/magneetoz";

function database() { if (!db) throw new Error("Firebase is not configured. Sign in after adding Firebase credentials."); return db; }
function databaseRefOrThrow() { return database(); }
const stamp = () => new Date().toISOString();
export const dailyEntryId = (userId: string, date: string) => `${userId}_${date}`;

export function subscribeDailyEntries(userId: string, callback: (items: DailyEntry[]) => void, onError?: (error: Error) => void) {
  return onSnapshot(query(collection(database(), "dailyEntries"), where("userId", "==", userId)), (snapshot) => callback(snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }) as DailyEntry).sort((a, b) => b.date.localeCompare(a.date))), onError);
}
export function subscribeBankAccounts(userId: string, callback: (items: BankAccount[]) => void, onError?: (error: Error) => void) {
  return onSnapshot(query(collection(database(), "bankAccounts"), where("userId", "==", userId)), (snapshot) => callback(snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }) as BankAccount)), onError);
}
export function subscribeBankTransactions(userId: string, callback: (items: BankTransaction[]) => void, onError?: (error: Error) => void) {
  return onSnapshot(query(collection(database(), "bankTransactions"), where("userId", "==", userId)), (snapshot) => callback(snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }) as BankTransaction).sort((a, b) => b.date.localeCompare(a.date))), onError);
}
export function subscribeStockItems(userId: string, callback: (items: StockItem[]) => void, onError?: (error: Error) => void) {
  return onSnapshot(query(collection(database(), "stockItems"), where("userId", "==", userId)), (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as StockItem)), onError);
}
export function subscribeStockMovements(userId: string, callback: (items: StockMovement[]) => void, onError?: (error: Error) => void) {
  return onSnapshot(query(collection(database(), "stockMovements"), where("userId", "==", userId)), (snapshot) => callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as StockMovement).sort((a,b)=>b.date.localeCompare(a.date))), onError);
}

export async function saveDailyEntry(userId: string, date: string, entry: Omit<DailyEntry, "id" | "userId" | "date" | "createdAt" | "updatedAt">) {
  const databaseRef = database();
  const id = dailyEntryId(userId, date);
  const ref = doc(databaseRef, "dailyEntries", id);
  const now=stamp();const auditRef=doc(collection(databaseRef,"auditLogs"));
  await runTransaction(databaseRef,async transaction=>{const existing=await transaction.get(ref);transaction.set(ref,{...entry,id,userId,date,updatedAt:now,createdAt:existing.exists()?String(existing.data().createdAt||now):now,serverUpdatedAt:serverTimestamp()},{merge:true});transaction.set(auditRef,{action:existing.exists()?"update_daily_entry":"create_daily_entry",collectionName:"dailyEntries",recordId:id,userId,date,createdAt:now,createdServerAt:serverTimestamp()});});
}
export async function moveDailyEntry(userId: string, fromDate: string, toDate: string, entry: Omit<DailyEntry, "id" | "userId" | "date" | "createdAt" | "updatedAt">) {
  if (fromDate === toDate) return;
  const databaseRef = database();
  const sourceId = dailyEntryId(userId, fromDate);
  const targetId = dailyEntryId(userId, toDate);
  const sourceRef = doc(databaseRef, "dailyEntries", sourceId);
  const targetRef = doc(databaseRef, "dailyEntries", targetId);
  const auditRef = doc(collection(databaseRef, "auditLogs"));
  const now = stamp();
  await runTransaction(databaseRef, async transaction => {
    const source = await transaction.get(sourceRef);
    const target = await transaction.get(targetRef);
    if (!source.exists() || source.data().userId !== userId) throw new Error("This revenue entry was not found.");
    if (target.exists()) throw new Error("A revenue entry already exists on the new date. Edit that date first, then try again.");
    transaction.set(targetRef, { ...source.data(), ...entry, id: targetId, userId, date: toDate, updatedAt: now, serverUpdatedAt: serverTimestamp() });
    transaction.delete(sourceRef);
    transaction.set(auditRef, { action: "move_daily_entry", collectionName: "dailyEntries", recordId: targetId, userId, fromDate, toDate, recordSnapshot: source.data(), createdAt: now, createdServerAt: serverTimestamp() });
  });
}
export async function deleteDailyEntry(userId: string, date: string) {
  const databaseRef = database(); const id = dailyEntryId(userId, date); const ref = doc(databaseRef, "dailyEntries", id);
  const auditRef = doc(collection(databaseRef, "auditLogs")); const now = stamp();
  await runTransaction(databaseRef, async transaction => {
    const existing = await transaction.get(ref);
    if (!existing.exists() || existing.data().userId !== userId) throw new Error("This daily entry was not found or is not yours to delete.");
    transaction.delete(ref);
    transaction.set(auditRef, { action: "delete_daily_entry", collectionName: "dailyEntries", recordId: id, userId, date, recordSnapshot: existing.data(), createdAt: now, createdServerAt: serverTimestamp() });
  });
}
export async function saveBankOpening(userId: string, bankId: BankId, openingBalance: number) {
  const databaseRef = database();
  const id = `${userId}_${bankId}`;
  const now=stamp();const batch=writeBatch(databaseRef);batch.set(doc(databaseRef,"bankAccounts",id),{id,userId,bankId,openingBalance,updatedAt:now,serverUpdatedAt:serverTimestamp()},{merge:true});batch.set(doc(collection(databaseRef,"auditLogs")),{action:"set_bank_opening_balance",collectionName:"bankAccounts",recordId:id,userId,bankId,openingBalance,createdAt:now,createdServerAt:serverTimestamp()});await batch.commit();
}
export async function recordBankMovement(userId: string, bankId: BankId, date: string, type: "deposit" | "withdrawal" | "transfer", amount: number, description: string, otherBank?: BankId) {
  const databaseRef = databaseRefOrThrow();
  const batch = writeBatch(databaseRef);
  const outRef = doc(collection(databaseRef, "bankTransactions"));
  const base = { userId, date, amount, description: description.trim(), createdAt: stamp(), serverCreatedAt: serverTimestamp() };
  if (type === "transfer") {
    if (!otherBank || otherBank === bankId) throw new Error("Choose a different destination bank.");
    const inRef = doc(collection(databaseRef, "bankTransactions"));
    batch.set(outRef, { ...base, bankId, type: "transfer_out" });
    batch.set(inRef, { ...base, bankId: otherBank, type: "transfer_in" });
  } else batch.set(outRef, { ...base, bankId, type });
  batch.set(doc(collection(databaseRef,"auditLogs")),{action:`bank_${type}`,collectionName:"bankTransactions",recordId:outRef.id,userId,bankId,amount,date,createdAt:stamp(),createdServerAt:serverTimestamp()});
  await batch.commit();
}
const slug=(value:string)=>value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
export const rawMaterialStockId=(userId:string,itemId:RawMaterialId,location:StockLocation)=>`${userId}_${slug(rawMaterialById[itemId].name)}_${location}`;
function normalizedLegacyStock(stock:StockItem,itemId:RawMaterialId){
  const item=rawMaterialById[itemId];const unit=item.units.find(candidate=>candidate.label===stock.unit);
  if(!unit)throw new Error(`${item.name} has old stock recorded in ${stock.unit}. Reconcile that balance before using ${item.baseUnit}.`);
  return {quantity:stock.quantity*unit.factor,unitCost:unit.factor?stock.unitCost/unit.factor:0};
}
export type RawMaterialDailyRow={itemId:RawMaterialId;unit:string;openingQuantity?:number;purchaseQuantity?:number;purchaseUnitPrice?:number;consumptionQuantity?:number;supplier?:string;notes?:string};

export async function recordRawMaterialDay(userId:string,input:{date:string;purchaseLocation:StockLocation;consumptionCart:CartId;paidFrom:FinanceAccount;rows:RawMaterialDailyRow[]}){
  const databaseRef=database();
  const operations=input.rows.flatMap(row=>{
    const item=rawMaterialById[row.itemId];const opening=row.openingQuantity||0;const purchase=row.purchaseQuantity||0;const consumption=row.consumptionQuantity||0;const rate=row.purchaseUnitPrice||0;
    if([opening,purchase,consumption,rate].some(value=>!Number.isFinite(value)||value<0))throw new Error(`Enter zero or a positive value for ${item.name}.`);
    if(item.baseUnit==="pieces"&&[opening,purchase,consumption].some(value=>!Number.isInteger(value)))throw new Error(`${item.name} quantities must be whole pieces.`);
    if(purchase>0&&rate<0)throw new Error(`Purchase price for ${item.name} cannot be negative.`);
    const factor=item.units.find(unit=>unit.label===row.unit)?.factor;if(factor===undefined)throw new Error(`Choose a supported unit for ${item.name}.`);
    const totalCost=purchase*rate;const purchaseBase=toBaseQuantity(row.itemId,purchase,row.unit);const purchaseCostPerBase=purchaseBase?totalCost/purchaseBase:0;
    return [
      ...(opening>0?[{kind:"opening" as const,itemId:row.itemId,location:input.purchaseLocation,enteredQuantity:opening,enteredUnit:row.unit,quantity:toBaseQuantity(row.itemId,opening,row.unit),totalCost:0,supplier:undefined,notes:row.notes||""}]:[]),
      ...(purchase>0?[{kind:"purchase" as const,itemId:row.itemId,location:input.purchaseLocation,enteredQuantity:purchase,enteredUnit:row.unit,quantity:purchaseBase,totalCost,supplier:row.supplier?.trim()||"",notes:row.notes||"",unitCost:purchaseCostPerBase}]:[]),
      ...(consumption>0?[{kind:"consumption" as const,itemId:row.itemId,location:input.consumptionCart,enteredQuantity:consumption,enteredUnit:row.unit,quantity:toBaseQuantity(row.itemId,consumption,row.unit),totalCost:0,supplier:undefined,notes:row.notes||""}]:[])
    ];
  });
  if(!operations.length)throw new Error("Enter at least one opening quantity, purchase, or consumption amount. Blank and zero fields are skipped.");

  type Balance={ref:ReturnType<typeof doc>;itemId:RawMaterialId;location:StockLocation;opening:number;received:number;consumed:number;purchaseCost:number;hasOpening:boolean};
  const balances=new Map<string,Balance>();
  for(const op of operations){const id=rawMaterialStockId(userId,op.itemId,op.location);const key=id;const current=balances.get(key)||{ref:doc(databaseRef,"stockItems",id),itemId:op.itemId,location:op.location,opening:0,received:0,consumed:0,purchaseCost:0,hasOpening:false};if(op.kind==="opening"){current.opening+=op.quantity;current.hasOpening=true;}if(op.kind==="purchase"){current.received+=op.quantity;current.purchaseCost+=op.totalCost;}if(op.kind==="consumption")current.consumed+=op.quantity;balances.set(key,current);}

  const movementRefs=operations.map(()=>doc(collection(databaseRef,"stockMovements")));
  const expenseRefs=operations.map(()=>doc(collection(databaseRef,"expenses")));
  const auditRef=doc(collection(databaseRef,"auditLogs"));const now=stamp();
  await runTransaction(databaseRef,async tx=>{
    const snapshots=new Map<string,DocumentSnapshot>();
    for(const [id,balance] of Array.from(balances.entries()))snapshots.set(id,await tx.get(balance.ref));
    const costs=new Map<string,number>();
    for(const [id,balance] of Array.from(balances.entries())){
      const snap=snapshots.get(id)!;const existing=snap.exists()?snap.data() as StockItem:undefined;
      if(balance.hasOpening&&existing)throw new Error(`${rawMaterialById[balance.itemId].name} already has a stock record at this location; opening stock can only be entered once at setup.`);
      const old=existing?normalizedLegacyStock(existing,balance.itemId):{quantity:0,unitCost:0};
      const available=old.quantity+balance.opening+balance.received;const closing=available-balance.consumed;
      if(closing < -0.0000001)throw new Error(`Not enough ${rawMaterialById[balance.itemId].name} stock at ${balance.location}. Available ${Math.max(0,old.quantity+balance.opening+balance.received).toFixed(3)} ${rawMaterialById[balance.itemId].baseUnit}.`);
      const averageCost=available>0?(old.quantity*old.unitCost+balance.purchaseCost)/available:old.unitCost;
      costs.set(id,averageCost);
      tx.set(balance.ref,{id:balance.ref.id,userId,itemId:balance.itemId,name:rawMaterialById[balance.itemId].name,location:balance.location,quantity:Math.max(0,closing),unit:rawMaterialById[balance.itemId].baseUnit,lowStockAt:existing?.lowStockAt||0,unitCost:averageCost,updatedAt:now});
    }
    operations.forEach((op,index)=>{
      const item=rawMaterialById[op.itemId];const stockId=rawMaterialStockId(userId,op.itemId,op.location);const base={userId,date:input.date,itemId:op.itemId,itemName:item.name,type:op.kind,quantity:op.quantity,unit:item.baseUnit,enteredQuantity:op.enteredQuantity,enteredUnit:op.enteredUnit,unitCost:op.kind==="purchase"?op.unitCost:costs.get(stockId)||0,description:op.notes,createdAt:now,createdServerAt:serverTimestamp(),...(op.kind==="purchase"?{to:op.location,totalCost:op.totalCost,...(op.supplier?{supplier:op.supplier}:{}),...(op.totalCost>0?{expenseId:expenseRefs[index].id}:{})}:op.kind==="opening"?{to:op.location}:{from:op.location})};
      tx.set(movementRefs[index],base);
      if(op.kind==="purchase"&&op.totalCost>0){
        const expense:Omit<Expense,"id">={userId,vendor:op.supplier||`${item.name} purchase`,cart:op.location,amount:op.totalCost,category:"Raw Materials",date:input.date,paidFrom:input.paidFrom, ...(op.supplier?{supplier:op.supplier}:{}),notes:`${item.name}: ${op.enteredQuantity} ${op.enteredUnit}${op.notes?` · ${op.notes}`:""}`,createdAt:now,updatedAt:now,sourceType:"stock_purchase",stockMovementId:movementRefs[index].id};
        tx.set(expenseRefs[index],expense);
      }
    });
    tx.set(auditRef,{action:"record_raw_material_day",collectionName:"stockMovements",userId,date:input.date,recordCount:operations.length,createdAt:now,createdServerAt:serverTimestamp()});
  });
}

export async function moveRawMaterial(userId:string,input:{itemId:RawMaterialId;from:StockLocation;to?:StockLocation;quantity:number;unit:string;type:"transfer"|"wastage";date:string;notes?:string;allocations?:Partial<Record<CartId,number>>}){
  if(!Number.isFinite(input.quantity)||input.quantity<=0)throw new Error("Enter a positive stock quantity.");
  if(rawMaterialById[input.itemId].baseUnit==="pieces"&&!Number.isInteger(input.quantity))throw new Error(`${rawMaterialById[input.itemId].name} quantity must be a whole number of pieces.`);
  if(input.type==="transfer"&&(!input.to||input.from===input.to))throw new Error("Choose a different destination for the transfer.");
  if(input.type==="wastage"&&input.from==="central"&&input.allocations&&Object.values(input.allocations).reduce((sum,value)=>sum+(value||0),0)!==100)throw new Error("Central wastage allocation must total 100%.");
  const item=rawMaterialById[input.itemId];const quantity=toBaseQuantity(input.itemId,input.quantity,input.unit);const db=database();const sourceRef=doc(db,"stockItems",rawMaterialStockId(userId,input.itemId,input.from));const destinationRef=input.type==="transfer"?doc(db,"stockItems",rawMaterialStockId(userId,input.itemId,input.to!)):undefined;const movementRef=doc(collection(db,"stockMovements"));const auditRef=doc(collection(db,"auditLogs"));const now=stamp();
  await runTransaction(db,async tx=>{
    const sourceSnap=await tx.get(sourceRef);if(!sourceSnap.exists())throw new Error(`No ${item.name} stock exists at the selected location.`);const source=sourceSnap.data() as StockItem;const old=normalizedLegacyStock(source,input.itemId);if(old.quantity+0.0000001<quantity)throw new Error(`Not enough ${item.name} stock. Available ${old.quantity.toFixed(3)} ${item.baseUnit}.`);
    let destination:StockItem|undefined;let destinationQuantity=0;let destinationUnitCost=old.unitCost;
    if(destinationRef){const destinationSnap=await tx.get(destinationRef);if(destinationSnap.exists()){destination=destinationSnap.data() as StockItem;const normalized=normalizedLegacyStock(destination,input.itemId);destinationQuantity=normalized.quantity;destinationUnitCost=normalized.unitCost;}}
    tx.set(sourceRef,{...source,quantity:Math.max(0,old.quantity-quantity),unit:item.baseUnit,unitCost:old.unitCost,updatedAt:now});
    if(destinationRef){const nextQuantity=destinationQuantity+quantity;const nextCost=nextQuantity?((destinationQuantity*destinationUnitCost+quantity*old.unitCost)/nextQuantity):old.unitCost;tx.set(destinationRef,{id:destinationRef.id,userId,itemId:input.itemId,name:item.name,location:input.to,quantity:nextQuantity,unit:item.baseUnit,lowStockAt:destination?.lowStockAt||0,unitCost:nextCost,updatedAt:now});}
    tx.set(movementRef,{userId,date:input.date,itemId:input.itemId,itemName:item.name,type:input.type,from:input.from,...(input.to?{to:input.to}:{}),quantity,unit:item.baseUnit,enteredQuantity:input.quantity,enteredUnit:input.unit,unitCost:old.unitCost,description:input.notes||"",...(input.allocations?{allocations:input.allocations}:{}),createdAt:now,createdServerAt:serverTimestamp()});
    tx.set(auditRef,{action:input.type==="transfer"?"transfer_raw_material":"record_raw_material_wastage",collectionName:"stockMovements",recordId:movementRef.id,itemId:input.itemId,userId,date:input.date,quantity,createdAt:now,createdServerAt:serverTimestamp()});
  });
}
