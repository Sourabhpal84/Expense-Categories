import { collection, doc, onSnapshot, query, serverTimestamp, where, writeBatch, runTransaction } from "firebase/firestore";
import { db } from "@/firebase/config";
import type { BankAccount, BankId, BankTransaction, DailyEntry, StockItem, StockLocation, StockMovement } from "@/types/magneetoz";

function database() { if (!db) throw new Error("Firebase is not configured. Sign in after adding Firebase credentials."); return db; }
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
export async function addStockPurchase(userId:string,input:{name:string;location:StockLocation;quantity:number;unit:string;unitCost:number;lowStockAt:number;date:string;description:string}){
  if(input.quantity<=0||input.unitCost<0)throw new Error("Enter a positive quantity and valid cost.");const databaseRef=database();const id=`${userId}_${slug(input.name)}_${input.location}`;const itemRef=doc(databaseRef,"stockItems",id);const movementRef=doc(collection(databaseRef,"stockMovements"));
  await runTransaction(databaseRef,async tx=>{const snap=await tx.get(itemRef);const existing=snap.exists()?snap.data() as StockItem:undefined;if(existing&&existing.unit!==input.unit)throw new Error(`This item uses ${existing.unit}; keep the same unit.`);const nextQty=(existing?.quantity||0)+input.quantity;const averageCost=nextQty?(((existing?.quantity||0)*(existing?.unitCost||0)+input.quantity*input.unitCost)/nextQty):input.unitCost;tx.set(itemRef,{id,userId,name:input.name.trim(),location:input.location,quantity:nextQty,unit:input.unit,lowStockAt:input.lowStockAt,unitCost:averageCost,updatedAt:stamp()});tx.set(movementRef,{userId,date:input.date,itemName:input.name.trim(),type:"purchase",to:input.location,quantity:input.quantity,unitCost:input.unitCost,description:input.description,createdAt:stamp(),serverCreatedAt:serverTimestamp()});});
}
export async function moveStock(userId:string,input:{name:string;from:StockLocation;to:StockLocation;quantity:number;unit:string;lowStockAt:number;type:"transfer"|"consumption"|"wastage";date:string;description:string;allocations?:Partial<Record<"existing"|"gniot"|"jagat",number>>}){
  if(input.quantity<=0)throw new Error("Quantity must be positive.");if(input.type==="transfer"&&input.from===input.to)throw new Error("Choose a different destination.");if((input.type==="consumption"||input.type==="wastage")&&input.from==="central"&&input.allocations&&Object.values(input.allocations).reduce((a,b)=>a+(b||0),0)!==100)throw new Error("Central stock cost allocations must add up to 100%.");const dbRef=database();const fromRef=doc(dbRef,"stockItems",`${userId}_${slug(input.name)}_${input.from}`);const toRef=doc(dbRef,"stockItems",`${userId}_${slug(input.name)}_${input.to}`);const movementRef=doc(collection(dbRef,"stockMovements"));
  await runTransaction(dbRef,async tx=>{const source=await tx.get(fromRef);if(!source.exists())throw new Error("Source stock item was not found.");const item=source.data() as StockItem;if(item.quantity<input.quantity)throw new Error("Not enough stock at the selected location.");if(input.type==="transfer"){const dest=await tx.get(toRef);const destItem=dest.exists()?dest.data() as StockItem:undefined;if(destItem&&destItem.unit!==item.unit)throw new Error(`Destination item uses ${destItem.unit}; keep the same unit.`);const destQuantity=destItem?.quantity||0;const averageCost=((destQuantity*(destItem?.unitCost??item.unitCost)+input.quantity*item.unitCost)/(destQuantity+input.quantity));tx.update(fromRef,{quantity:item.quantity-input.quantity,updatedAt:stamp()});tx.set(toRef,{id:toRef.id,userId,name:item.name,location:input.to,quantity:destQuantity+input.quantity,unit:destItem?.unit||item.unit,lowStockAt:destItem?.lowStockAt??input.lowStockAt,unitCost:averageCost,updatedAt:stamp()});}else tx.update(fromRef,{quantity:item.quantity-input.quantity,updatedAt:stamp()});tx.set(movementRef,{userId,date:input.date,itemName:item.name,type:input.type,from:input.from,...(input.type==="transfer"?{to:input.to}:{}),...(input.allocations?{allocations:input.allocations}:{}),quantity:input.quantity,unitCost:item.unitCost,description:input.description,createdAt:stamp(),serverCreatedAt:serverTimestamp()});});
}
function databaseRefOrThrow() { return database(); }
