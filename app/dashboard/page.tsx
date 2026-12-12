"use client";

import Link from "next/link";
import { ArrowRight, Calculator, FileText, Plus, ReceiptText, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { currency } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
export default function DashboardPage() {
  const { entries, expenses, configured, error } = useMagneetozData();
  const date = today();
  const dailyEntry = entries.find((entry) => entry.date === date);
  const row = dailyEntry?.existing;
  const revenue = row ? row.cashSales + row.upiSales + row.ownlySales + row.zomatoSales + row.swiggySales + (dailyEntry?.additionalCarts || []).reduce((total, cart) => total + cart.cashSales + cart.upiSales + cart.ownlySales + cart.zomatoSales + cart.swiggySales, 0) : 0;
  const cost = expenses.filter((expense) => expense.date === date).reduce((sum, expense) => sum + expense.amount, 0);
  const monthStart = new Date();
  monthStart.setDate(monthStart.getDate() - 29);
  const monthFrom = monthStart.toLocaleDateString("en-CA");
  const monthEntries = entries.filter((entry) => entry.date >= monthFrom && entry.date <= date);
  const monthExpenses = expenses.filter((expense) => expense.date >= monthFrom && expense.date <= date);
  const monthRevenue = monthEntries.reduce((sum, entry) => sum + [entry.existing, ...(entry.additionalCarts || [])].reduce((cartSum, cart) => cartSum + cart.cashSales + cart.upiSales + cart.ownlySales + cart.zomatoSales + cart.swiggySales, 0), 0);
  const monthCost = monthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const monthByDate = new Map<string, number>();
  monthEntries.forEach((entry) => monthByDate.set(entry.date, [entry.existing, ...(entry.additionalCarts || [])].reduce((sum, cart) => sum + cart.cashSales + cart.upiSales + cart.ownlySales + cart.zomatoSales + cart.swiggySales, 0)));
  const monthDaily = Array.from(monthByDate.entries()).sort(([a], [b]) => b.localeCompare(a));
  const links = [{ href: "/dashboard/hisaab", title: "Daily Hisaab", detail: "See expected Cash and UPI after expenses.", icon: Calculator }, { href: "/dashboard/expenses", title: "Add expense", detail: "Record items like milk, buns, or packaging.", icon: ReceiptText }, { href: "/dashboard/revenue", title: "Add revenue", detail: "Enter Cash, UPI, Ownly, Zomato, and Swiggy.", icon: TrendingUp }, { href: "/dashboard/reports", title: "View reports", detail: "Pick a day or date range and download PDF.", icon: FileText }];
  return <div className="mx-auto max-w-5xl space-y-7 text-slate-900"><header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Business summary</h1><p className="mt-1 text-slate-600">Simple daily revenue and expense tracking.</p></header>
    {!configured && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Sign in to save and see your business records.</p>}{error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}
    <section className="grid gap-4 sm:grid-cols-2"><Card className="border-slate-200 bg-white"><CardContent className="p-5"><p className="text-sm text-slate-500">Today&apos;s revenue</p><p className="mt-2 text-3xl font-bold">{currency(revenue)}</p></CardContent></Card><Card className="border-slate-200 bg-white"><CardContent className="p-5"><p className="text-sm text-slate-500">Today&apos;s expenses</p><p className="mt-2 text-3xl font-bold">{currency(cost)}</p></CardContent></Card></section>
    <section className="space-y-4"><div><h2 className="text-xl font-bold">Last 30 days</h2><p className="text-sm text-slate-500">{monthFrom} to {date}</p></div><div className="grid gap-4 sm:grid-cols-3"><Card className="border-teal-100 bg-teal-50"><CardContent className="p-5"><p className="text-sm text-teal-800">Revenue</p><p className="mt-2 text-2xl font-bold text-teal-950">{currency(monthRevenue)}</p></CardContent></Card><Card className="border-amber-100 bg-amber-50"><CardContent className="p-5"><p className="text-sm text-amber-800">Expenses</p><p className="mt-2 text-2xl font-bold text-amber-950">{currency(monthCost)}</p></CardContent></Card><Card className="border-slate-200 bg-white"><CardContent className="p-5"><p className="text-sm text-slate-500">Revenue minus expenses</p><p className="mt-2 text-2xl font-bold">{currency(monthRevenue - monthCost)}</p></CardContent></Card></div><Card className="border-slate-200 bg-white"><CardContent className="p-5"><h3 className="font-semibold">Revenue by date</h3><div className="mt-3 grid gap-x-8 sm:grid-cols-2">{monthDaily.map(([day, amount]) => <div key={day} className="flex justify-between border-b border-slate-100 py-2 text-sm"><span>{day}</span><b>{currency(amount)}</b></div>)}{monthDaily.length === 0 && <p className="py-2 text-sm text-slate-500">No revenue recorded in this period.</p>}</div></CardContent></Card></section>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{links.map(({ href, title, detail, icon: Icon }) => <Link key={href} href={href}><Card className="h-full border-slate-200 bg-white transition hover:border-teal-300 hover:shadow-md"><CardContent className="flex h-full flex-col p-5"><Icon className="h-6 w-6 text-teal-700"/><h2 className="mt-4 text-lg font-semibold">{title}</h2><p className="mt-1 flex-1 text-sm text-slate-600">{detail}</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-teal-800">Open <ArrowRight className="h-4 w-4"/></span></CardContent></Card></Link>)}</section>
    <Link href="/dashboard/revenue"><Button><Plus className="h-4 w-4"/>Add today&apos;s revenue</Button></Link>
  </div>;
}
