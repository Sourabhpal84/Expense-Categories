"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { subscribeUserCollection } from "@/services/data-service";
import { subscribeBankAccounts, subscribeBankTransactions, subscribeDailyEntries, subscribeStockItems, subscribeStockMovements } from "@/services/magneetoz-service";
import type { BankAccount, BankTransaction, DailyEntry, StockItem, StockMovement } from "@/types/magneetoz";
import type { EmiPayment, Expense, PersonalExpense } from "@/types";

export function useMagneetozData() {
  const { user, configured } = useAuth();
  const [entries, setEntries] = useState<DailyEntry[]>([]);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [personalExpenses, setPersonalExpenses] = useState<PersonalExpense[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    setEntries([]); setAccounts([]); setBankTransactions([]); setStockItems([]); setStockMovements([]); setExpenses([]); setPersonalExpenses([]); setEmiPayments([]); setError("");
    if (!user || !configured) return;
    const onError = (reason: Error) => setError(reason.message || "Could not load business records.");
    const subscriptions = [subscribeDailyEntries(user.uid, setEntries, onError), subscribeBankAccounts(user.uid, setAccounts, onError), subscribeBankTransactions(user.uid, setBankTransactions, onError), subscribeStockItems(user.uid, setStockItems, onError), subscribeStockMovements(user.uid, setStockMovements, onError), subscribeUserCollection<Expense>(user.uid,"expenses",setExpenses,"date",onError), subscribeUserCollection<PersonalExpense>(user.uid,"personalExpenses",setPersonalExpenses,"date",onError), subscribeUserCollection<EmiPayment>(user.uid,"emiPayments",setEmiPayments,"date",onError)];
    return () => subscriptions.forEach((unsubscribe) => unsubscribe());
  }, [configured, user]);
  return { entries, accounts, bankTransactions, stockItems, stockMovements, expenses, personalExpenses, emiPayments, error, loading: Boolean(user && configured && entries.length === 0), configured: Boolean(user && configured) };
}
