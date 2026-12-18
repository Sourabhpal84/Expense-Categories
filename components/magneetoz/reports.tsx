"use client";

import { useMemo, useState } from "react";
import jsPDF from "jspdf";
import { Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMagneetozData } from "@/hooks/use-magneetoz-data";
import { currency } from "@/lib/utils";
import type { EmiPayment, Expense } from "@/types";
import type { DailyEntry } from "@/types/magneetoz";

const today = () => new Date().toLocaleDateString("en-CA");
const money = (value: number) => `Rs ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const displayItem = (expense: Expense) => (expense.notes || expense.vendor || "Other").trim();

function entryChannelTotals(entry: DailyEntry) {
  const carts = [entry.existing, ...(entry.additionalCarts || [])];
  const totals = carts.reduce((result, cart) => ({
    cash: result.cash + cart.cashSales,
    upi: result.upi + cart.upiSales,
    ownly: result.ownly + cart.ownlySales,
    zomato: result.zomato + cart.zomatoSales,
    swiggy: result.swiggy + cart.swiggySales
  }), { cash: 0, upi: 0, ownly: 0, zomato: 0, swiggy: 0 });
  return { ...totals, cash: totals.cash + entry.gniot.cashSales + entry.jagat.cashSales, upi: totals.upi + entry.gniot.upiSales + entry.jagat.upiSales };
}

function makePdfReport(from: string, to: string, revenue: number, expenseTotal: number, emiRows: EmiPayment[], items: Array<{ name: string; count: number; total: number }>, dailyRevenue: Array<{ date: string; cash: number; upi: number; ownly: number; zomato: number; swiggy: number; total: number }>, expenseRows: Expense[]) {
  const pdf = new jsPDF({ orientation: "landscape", format: "a4", unit: "mm" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  let y = 0;

  function header(title: string, continued = false) {
    pdf.setFillColor(13, 66, 66);
    pdf.rect(0, 0, pageWidth, 31, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(17);
    pdf.setTextColor(255, 255, 255);
    pdf.text("MAGNEETOZ", margin, 12);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(`${title}${continued ? " · Continued" : ""}`, margin, 19);
    pdf.text(`Report period: ${from} to ${to}`, pageWidth - margin, 19, { align: "right" });
    y = 39;
  }

  function sectionTitle(title: string) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(13, 66, 66);
    pdf.text(title.toUpperCase(), margin, y);
    pdf.setDrawColor(204, 222, 220);
    pdf.line(margin, y + 2, pageWidth - margin, y + 2);
    y += 8;
  }

  function drawTable(title: string, columns: Array<{ title: string; width: number; align?: "left" | "right" }>, rows: string[][]) {
    pdf.addPage("a4", "landscape");
    header(title);
    sectionTitle(title);
    if (!rows.length) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text("No records for this period.", margin, y + 3);
      return;
    }

    const tableWidth = columns.reduce((sum, column) => sum + column.width, 0);
    const tableX = margin;
    const headerHeight = 8;
    const cellPadding = 2;
    const drawTableHeader = () => {
      pdf.setFillColor(226, 241, 239);
      pdf.rect(tableX, y, tableWidth, headerHeight, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(13, 66, 66);
      let x = tableX;
      for (const column of columns) {
        const right = column.align === "right";
        pdf.text(column.title, right ? x + column.width - cellPadding : x + cellPadding, y + 5.3, { align: right ? "right" : "left" });
        x += column.width;
      }
      y += headerHeight;
    };
    drawTableHeader();

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      const wrapped = row.map((text, index) => pdf.splitTextToSize(text, columns[index].width - cellPadding * 2) as string[]);
      const rowHeight = Math.max(7, ...wrapped.map((lines) => lines.length * 3.7 + 2));
      if (y + rowHeight > pageHeight - 13) {
        pdf.addPage("a4", "landscape");
        header(title, true);
        drawTableHeader();
      }
      if (rowIndex % 2 === 1) {
        pdf.setFillColor(248, 251, 250);
        pdf.rect(tableX, y, tableWidth, rowHeight, "F");
      }
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(30, 41, 59);
      let x = tableX;
      for (let colIndex = 0; colIndex < columns.length; colIndex += 1) {
        const column = columns[colIndex];
        const lines = wrapped[colIndex];
        const right = column.align === "right";
        pdf.text(lines, right ? x + column.width - cellPadding : x + cellPadding, y + 4.6, { align: right ? "right" : "left" });
        x += column.width;
      }
      pdf.setDrawColor(232, 238, 237);
      pdf.line(tableX, y + rowHeight, tableX + tableWidth, y + rowHeight);
      y += rowHeight;
    }
  }

  header("Business summary");
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  pdf.text("Clear overview of revenue and purchases", margin, y);
  y += 5;

  const profit = revenue - expenseTotal;
  const emiTotal = emiRows.reduce((sum, row) => sum + row.amount, 0);
  const cardGap = 5;
  const cardWidth = (pageWidth - margin * 2 - cardGap * 3) / 4;
  const cards = [
    { label: "TOTAL REVENUE", amount: money(revenue), color: [13, 66, 66] as const },
    { label: "TOTAL EXPENSES", amount: money(expenseTotal), color: [180, 83, 9] as const },
    { label: "REVENUE MINUS EXPENSES", amount: money(profit), color: [15, 118, 110] as const },
    { label: "LOAN EMI PAID (SEPARATE)", amount: money(emiTotal), color: [3, 105, 161] as const }
  ];
  cards.forEach((card, index) => {
    const x = margin + index * (cardWidth + cardGap);
    pdf.setFillColor(244, 249, 248);
    pdf.setDrawColor(211, 228, 225);
    pdf.roundedRect(x, y, cardWidth, 23, 2, 2, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(card.color[0], card.color[1], card.color[2]);
    pdf.text(card.label, x + 5, y + 7);
    pdf.setFontSize(15);
    pdf.text(card.amount, x + 5, y + 17);
  });
  y += 31;
  sectionTitle("Total purchases by item");
  if (!items.length) {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(100, 116, 139);
    pdf.text("No expenses recorded for this period.", margin, y + 2);
  } else {
    const colX = [margin, margin + 145, margin + 198];
    const widths = [145, 53, pageWidth - margin - (margin + 198)];
    pdf.setFillColor(226, 241, 239); pdf.rect(margin, y, pageWidth - margin * 2, 8, "F");
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(8); pdf.setTextColor(13, 66, 66);
    pdf.text("ITEM", colX[0] + 2, y + 5.3); pdf.text("ENTRIES", colX[1] + widths[1] - 2, y + 5.3, { align: "right" }); pdf.text("TOTAL PURCHASED", colX[2] + widths[2] - 2, y + 5.3, { align: "right" });
    y += 8;
    items.forEach((item, index) => {
      if (y + 7 > pageHeight - 12) { pdf.addPage("a4", "landscape"); header("Total purchases by item", true); y = 39; }
      if (index % 2 === 1) { pdf.setFillColor(248, 251, 250); pdf.rect(margin, y, pageWidth - margin * 2, 7, "F"); }
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(30, 41, 59);
      pdf.text(pdf.splitTextToSize(item.name, widths[0] - 5) as string[], colX[0] + 2, y + 4.7);
      pdf.text(String(item.count), colX[1] + widths[1] - 2, y + 4.7, { align: "right" });
      pdf.text(money(item.total), colX[2] + widths[2] - 2, y + 4.7, { align: "right" });
      y += 7;
    });
  }

  drawTable("Date-wise revenue", [
    { title: "DATE", width: 37 },
    { title: "CASH", width: 36, align: "right" },
    { title: "UPI", width: 36, align: "right" },
    { title: "OWNLY", width: 36, align: "right" },
    { title: "ZOMATO", width: 36, align: "right" },
    { title: "SWIGGY", width: 36, align: "right" },
    { title: "TOTAL REVENUE", width: pageWidth - margin * 2 - 217, align: "right" }
  ], dailyRevenue.map((row) => [row.date, money(row.cash), money(row.upi), money(row.ownly), money(row.zomato), money(row.swiggy), money(row.total)]));

  drawTable("Expense details", [
    { title: "DATE", width: 38 },
    { title: "ITEM", width: 160 },
    { title: "AMOUNT", width: pageWidth - margin * 2 - 198, align: "right" }
  ], expenseRows.map((expense) => [expense.date, displayItem(expense), money(expense.amount)]));

  drawTable("Loan EMI details", [
    { title: "DATE", width: 34 },
    { title: "LOAN / EMI", width: 54 },
    { title: "NOTE", width: 92 },
    { title: "PAID BY", width: 35 },
    { title: "AMOUNT", width: pageWidth - margin * 2 - 215, align: "right" }
  ], emiRows.map((row) => [row.date, row.lender, row.notes || "-", row.paymentMethod, money(row.amount)]));

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(220, 231, 229);
    pdf.line(margin, pageHeight - 9, pageWidth - margin, pageHeight - 9);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(7); pdf.setTextColor(100, 116, 139);
    pdf.text("MAGNEETOZ · Business report", margin, pageHeight - 4);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 4, { align: "right" });
  }
  pdf.save(`magneetoz-report-${from}-to-${to}.pdf`);
}

export function BusinessReports() {
  const { entries, expenses, personalExpenses, emiPayments, error } = useMagneetozData();
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [searchDate, setSearchDate] = useState(today());
  const [searchTerm, setSearchTerm] = useState("");
  const [revenueSearch, setRevenueSearch] = useState("");
  const [message, setMessage] = useState("");
  const revenueRows = useMemo(() => entries.filter((entry) => entry.date >= from && entry.date <= to).sort((a, b) => a.date.localeCompare(b.date)), [entries, from, to]);
  const expenseRows = useMemo(() => expenses.filter((expense) => expense.date >= from && expense.date <= to).sort((a, b) => a.date.localeCompare(b.date)), [expenses, from, to]);
  const emiRows = useMemo(() => emiPayments.filter((payment) => payment.date >= from && payment.date <= to).sort((a, b) => a.date.localeCompare(b.date)), [emiPayments, from, to]);
  const revenue = revenueRows.reduce((sum, entry) => {
    const channels = entryChannelTotals(entry);
    return sum + channels.cash + channels.upi + channels.ownly + channels.zomato + channels.swiggy;
  }, 0);
  const expenseTotal = expenseRows.reduce((sum, expense) => sum + expense.amount, 0);
  const emiTotal = emiRows.reduce((sum, payment) => sum + payment.amount, 0);
  const profit = revenue - expenseTotal;
  const itemTotals = useMemo(() => {
    const byName = new Map<string, { name: string; count: number; total: number }>();
    expenseRows.forEach((expense) => {
      const name = displayItem(expense);
      const key = name.toLocaleLowerCase();
      const existing = byName.get(key);
      if (existing) { existing.count += 1; existing.total += expense.amount; }
      else byName.set(key, { name, count: 1, total: expense.amount });
    });
    return Array.from(byName.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [expenseRows]);
  const dailyRevenue = useMemo(() => revenueRows.map((entry) => {
    const channels = entryChannelTotals(entry);
    return { date: entry.date, ...channels, total: channels.cash + channels.upi + channels.ownly + channels.zomato + channels.swiggy };
  }), [revenueRows]);
  const cashUpiBalance = useMemo(() => {
    const first = revenueRows[0];
    const last = revenueRows[revenueRows.length - 1];
    if (!first || !last) return null;
    const periodExpenses = expenses.filter((expense) => expense.date >= from && expense.date <= to);
    const periodPersonalExpenses = personalExpenses.filter((expense) => expense.date >= from && expense.date <= to);
    const periodEmiPayments = emiPayments.filter((payment) => payment.date >= from && payment.date <= to);
    const sales = revenueRows.reduce((sum, entry) => {
      const channels = entryChannelTotals(entry);
      return { cash: sum.cash + channels.cash, upi: sum.upi + channels.upi };
    }, { cash: 0, upi: 0 });
    const cashExpenses = periodExpenses.filter((expense) => expense.paidFrom === "shop_cash").reduce((sum, expense) => sum + expense.amount, 0);
    const upiExpenses = periodExpenses.filter((expense) => expense.paidFrom === "business_bank_upi").reduce((sum, expense) => sum + expense.amount, 0);
    const cashPersonal = periodPersonalExpenses.filter((expense) => expense.paymentMethod?.toLocaleLowerCase().includes("cash")).reduce((sum, expense) => sum + expense.amount, 0);
    const upiPersonal = periodPersonalExpenses.filter((expense) => expense.paymentMethod?.toLocaleLowerCase().includes("upi")).reduce((sum, expense) => sum + expense.amount, 0);
    const cashEmi = periodEmiPayments.filter((payment) => payment.paymentMethod === "Cash").reduce((sum, payment) => sum + payment.amount, 0);
    const upiEmi = periodEmiPayments.filter((payment) => payment.paymentMethod === "UPI").reduce((sum, payment) => sum + payment.amount, 0);
    return {
      from: first.date,
      to: last.date,
      cashExpected: first.existing.openingCash + sales.cash - cashExpenses - cashPersonal - cashEmi,
      upiExpected: first.existing.openingUpi + sales.upi - upiExpenses - upiPersonal - upiEmi,
      cashActual: last.existing.closingCash,
      upiActual: last.existing.closingUpi,
      unknownExpenses: periodExpenses.filter((expense) => !expense.paidFrom || expense.paidFrom === "unknown").length,
      unknownPersonal: periodPersonalExpenses.filter((expense) => !expense.paymentMethod || (!expense.paymentMethod.toLocaleLowerCase().includes("cash") && !expense.paymentMethod.toLocaleLowerCase().includes("upi"))).length
    };
  }, [emiPayments, expenses, from, personalExpenses, revenueRows, to]);
  const revenueChannel = useMemo(() => {
    const query = revenueSearch.trim().toLocaleLowerCase();
    const channels = ["Cash", "UPI", "Ownly", "Zomato", "Swiggy"] as const;
    return channels.find((channel) => channel.toLocaleLowerCase().includes(query) || query.includes(channel.toLocaleLowerCase())) || null;
  }, [revenueSearch]);
  const channelRows = useMemo(() => {
    if (!revenueChannel) return [];
    const key = revenueChannel.toLocaleLowerCase() as "cash" | "upi" | "ownly" | "zomato" | "swiggy";
    return dailyRevenue.map((row) => ({ date: row.date, amount: row[key] })).filter((row) => row.amount > 0);
  }, [dailyRevenue, revenueChannel]);
  const channelTotal = channelRows.reduce((sum, row) => sum + row.amount, 0);
  const searchResults = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase();
    return expenses.filter((expense) => expense.date === searchDate && (!term || `${expense.notes || ""} ${expense.vendor || ""} ${expense.supplier || ""}`.toLocaleLowerCase().includes(term))).sort((a, b) => a.date.localeCompare(b.date));
  }, [expenses, searchDate, searchTerm]);
  const searchTotal = searchResults.reduce((sum, expense) => sum + expense.amount, 0);

  function downloadPdf() {
    makePdfReport(from, to, revenue, expenseTotal, emiRows, itemTotals, dailyRevenue, expenseRows);
    setMessage("Your clear, multi-page PDF report has been downloaded.");
  }

  function downloadSearchPdf() {
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const margin = 16;
    pdf.setFillColor(13, 66, 66); pdf.rect(0, 0, width, 38, "F");
    pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); pdf.text("MAGNEETOZ", margin, 15);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.text("Expense search report", margin, 23); pdf.text(`Date: ${searchDate}`, width - margin, 23, { align: "right" });
    pdf.setTextColor(35, 55, 55); pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.text(`Search: ${searchTerm.trim() || "All items"}`, margin, 50);
    pdf.setFillColor(239, 247, 245); pdf.roundedRect(margin, 56, width - margin * 2, 20, 2, 2, "F");
    pdf.setFontSize(9); pdf.text(`MATCHING ENTRIES  ${searchResults.length}`, margin + 5, 64); pdf.text(`TOTAL SPENT  ${money(searchTotal)}`, margin + 5, 71);
    let y = 86;
    const drawHeader = () => { pdf.setFillColor(226, 241, 239); pdf.rect(margin, y, width - margin * 2, 9, "F"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(13, 66, 66); pdf.text("ITEM / DETAILS", margin + 3, y + 6); pdf.text("AMOUNT", width - margin - 3, y + 6, { align: "right" }); y += 9; };
    drawHeader();
    searchResults.forEach((expense, index) => {
      const lines = pdf.splitTextToSize(`${displayItem(expense)}${expense.supplier ? ` · ${expense.supplier}` : ""}`, width - margin * 2 - 36) as string[];
      const rowHeight = Math.max(9, lines.length * 4 + 3);
      if (y + rowHeight > height - 17) { pdf.addPage(); y = 18; drawHeader(); }
      if (index % 2) { pdf.setFillColor(248, 251, 250); pdf.rect(margin, y, width - margin * 2, rowHeight, "F"); }
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(35, 45, 55); pdf.text(lines, margin + 3, y + 6); pdf.text(money(expense.amount), width - margin - 3, y + 6, { align: "right" }); y += rowHeight;
    });
    if (!searchResults.length) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.setTextColor(100, 116, 139); pdf.text("No matching expenses for this date.", margin, y + 8); }
    const pageCount = pdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) { pdf.setPage(page); pdf.setFontSize(8); pdf.setTextColor(100, 116, 139); pdf.text(`Magneetoz · Expense search · Page ${page} of ${pageCount}`, margin, height - 8); }
    pdf.save(`magneetoz-expense-search-${searchDate}.pdf`);
    setMessage("Expense search PDF downloaded.");
  }

  function downloadRevenueSearchPdf() {
    if (!revenueChannel) return;
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    const margin = 16;
    pdf.setFillColor(13, 66, 66); pdf.rect(0, 0, width, 38, "F");
    pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); pdf.text("MAGNEETOZ", margin, 15);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.text(`${revenueChannel} revenue report`, margin, 23); pdf.text(`${from} to ${to}`, width - margin, 23, { align: "right" });
    pdf.setTextColor(13, 66, 66); pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.text(`TOTAL ${revenueChannel.toUpperCase()} REVENUE`, margin, 51); pdf.setFontSize(17); pdf.text(money(channelTotal), width - margin, 51, { align: "right" });
    let y = 63;
    const drawHeader = () => { pdf.setFillColor(226, 241, 239); pdf.rect(margin, y, width - margin * 2, 9, "F"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.text("DATE", margin + 3, y + 6); pdf.text(`${revenueChannel.toUpperCase()} REVENUE`, width - margin - 3, y + 6, { align: "right" }); y += 9; };
    drawHeader();
    channelRows.forEach((row, index) => { if (y > height - 18) { pdf.addPage(); y = 18; drawHeader(); } if (index % 2) { pdf.setFillColor(248, 251, 250); pdf.rect(margin, y, width - margin * 2, 9, "F"); } pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(35, 45, 55); pdf.text(row.date, margin + 3, y + 6); pdf.text(money(row.amount), width - margin - 3, y + 6, { align: "right" }); y += 9; });
    if (!channelRows.length) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.setTextColor(100, 116, 139); pdf.text(`No ${revenueChannel} revenue found in this period.`, margin, y + 8); }
    pdf.save(`magneetoz-${revenueChannel.toLocaleLowerCase()}-revenue-${from}-to-${to}.pdf`);
  }

  return <div className="mx-auto max-w-6xl space-y-6 text-slate-900">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-teal-700">MAGNEETOZ</p><h1 className="mt-2 text-3xl font-bold">Reports</h1><p className="mt-1 text-slate-600">Date-wise revenue, item-wise purchases, and loan EMI details for the dates you choose.</p></header>
    {error && <p className="rounded-lg bg-rose-50 p-3 text-rose-700">{error}</p>}

    <Card className="border-slate-200 bg-white shadow-sm"><CardContent className="flex flex-wrap items-end gap-4 p-5">
      <div className="space-y-2"><Label htmlFor="report-from">From</Label><Input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="report-to">To</Label><Input id="report-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div>
      <Button onClick={downloadPdf} disabled={from > to}><Download className="h-4 w-4" />Download clear PDF</Button>
      {from > to && <p className="text-sm text-rose-700">Start date must be before end date.</p>}
    </CardContent></Card>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[["Total revenue", revenue, "text-teal-800"], ["Total expenses", expenseTotal, "text-amber-700"], ["Revenue minus expenses", profit, profit >= 0 ? "text-slate-900" : "text-rose-700"], ["Loan EMI paid · separate", emiTotal, "text-sky-800"]].map(([label, value, color]) => <Card key={String(label)} className="border-slate-200 bg-white shadow-sm"><CardContent className="p-5"><p className="text-sm text-slate-500">{label}</p><p className={`mt-2 text-2xl font-bold ${color}`}>{currency(Number(value))}</p></CardContent></Card>)}
    </section>

    <Card className="border-teal-100 bg-white shadow-sm"><CardHeader><CardTitle>Expected cash and UPI balance</CardTitle><p className="text-sm text-slate-500">For the selected dates, based on Existing Cart opening balance, Cash/UPI sales, and the Cash/UPI expense totals you enter in Daily Entry.</p></CardHeader><CardContent>
      {cashUpiBalance ? <><p className="mb-4 text-sm text-slate-600">{cashUpiBalance.from} to {cashUpiBalance.to} · opening balance se revenue minus Cash/UPI business aur personal expenses.</p><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-teal-50 p-4"><p className="text-sm text-teal-900">Expected cash</p><p className="mt-1 text-2xl font-bold text-teal-950">{currency(cashUpiBalance.cashExpected)}</p><p className="mt-1 text-xs text-slate-600">Closing entered: {currency(cashUpiBalance.cashActual)}</p></div><div className="rounded-lg bg-sky-50 p-4"><p className="text-sm text-sky-900">Expected UPI</p><p className="mt-1 text-2xl font-bold text-sky-950">{currency(cashUpiBalance.upiExpected)}</p><p className="mt-1 text-xs text-slate-600">Closing entered: {currency(cashUpiBalance.upiActual)}</p></div></div><p className="mt-3 text-xs text-slate-500">Ownly, Zomato, and Swiggy collections are excluded because they are not Cash/UPI in-hand entries. Opening and closing balances are entered in Daily Hisaab.</p>{(cashUpiBalance.unknownExpenses + cashUpiBalance.unknownPersonal > 0) && <p className="mt-2 text-xs text-amber-800">Some older expense entries have no payment mode, so they are not subtracted from Cash or UPI.</p>}</> : <p className="text-sm text-slate-500">Is date range mein Daily Entry record nahi mila. Daily Hisaab par opening balance save karein.</p>}
    </CardContent></Card>

    <Card className="border-teal-100 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5 text-teal-700"/>Search revenue by payment channel</CardTitle><p className="text-sm text-slate-500">Cash and UPI are recorded separately on the Revenue form. Uses the From and To dates selected above. Search Ownly, UPI, Cash, Zomato, or Swiggy.</p></CardHeader><CardContent className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><div className="space-y-2"><Label htmlFor="revenue-channel-search">Revenue channel</Label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><Input id="revenue-channel-search" className="pl-9" list="revenue-channel-options" placeholder="Type Ownly, UPI, Cash…" value={revenueSearch} onChange={(event) => setRevenueSearch(event.target.value)} /><datalist id="revenue-channel-options"><option value="Ownly"/><option value="UPI"/><option value="Cash"/><option value="Zomato"/><option value="Swiggy"/></datalist></div></div><Button type="button" variant="outline" onClick={downloadRevenueSearchPdf} disabled={!revenueChannel}><Download className="h-4 w-4"/>Download channel PDF</Button></div>
      {revenueSearch.trim() && !revenueChannel && <p role="status" className="text-sm text-amber-800">Channel nahi mila. Ownly, UPI, Cash, Zomato, ya Swiggy search karein.</p>}
      {revenueChannel && <><div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 px-4 py-3"><p className="text-sm text-teal-950"><b>{revenueChannel}</b> revenue · {from} to {to}</p><p className="text-lg font-bold text-teal-900">Total: {currency(channelTotal)}</p></div><div className="divide-y divide-slate-100">{channelRows.map((row) => <div key={row.date} className="flex items-center justify-between py-3 text-sm"><span>{row.date}</span><b>{currency(row.amount)}</b></div>)}{!channelRows.length && <p className="py-3 text-sm text-slate-500">Is date range mein {revenueChannel} revenue nahi mila.</p>}</div></>}
    </CardContent></Card>

    <Card className="border-teal-100 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5 text-teal-700"/>Find expenses by item</CardTitle><p className="text-sm text-slate-500">Select one date and type an item name or part of its name, like “bun”, “milk”, or “fries”.</p></CardHeader><CardContent className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end"><div className="space-y-2"><Label htmlFor="expense-search-date">Particular date</Label><Input id="expense-search-date" type="date" value={searchDate} onChange={(event) => setSearchDate(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="expense-search-term">Item name / related name</Label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><Input id="expense-search-term" className="pl-9" placeholder="Type bun, milk, chilli…" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} /></div></div><Button type="button" variant="outline" onClick={downloadSearchPdf}><Download className="h-4 w-4"/>Download search PDF</Button></div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 px-4 py-3"><p className="text-sm text-teal-950"><b>{searchResults.length}</b> matching expense{searchResults.length === 1 ? "" : "s"} on {searchDate}</p><p className="font-semibold text-teal-900">Total: {currency(searchTotal)}</p></div>
      <div className="divide-y divide-slate-100">{searchResults.map((expense) => <div key={expense.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-medium">{displayItem(expense)}</p>{expense.supplier && <p className="text-xs text-slate-500">Supplier: {expense.supplier}</p>}</div><b>{currency(expense.amount)}</b></div>)}{!searchResults.length && <p className="py-3 text-sm text-slate-500">No matching expenses for this date. Try another name or date.</p>}</div>
    </CardContent></Card>

    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Purchases by item</CardTitle><p className="text-sm text-slate-500">Total amount spent on each item during {from} to {to}.</p></CardHeader><CardContent className="space-y-1">
        {itemTotals.map((item) => <div key={item.name} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 text-sm"><div><p className="font-medium">{item.name}</p><p className="text-xs text-slate-500">{item.count} purchase{item.count === 1 ? "" : "s"}</p></div><b className="shrink-0">{currency(item.total)}</b></div>)}
        {!itemTotals.length && <p className="py-3 text-sm text-slate-500">No expenses in this period.</p>}
      </CardContent></Card>

      <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Revenue by date</CardTitle><p className="text-sm text-slate-500">Daily totals include every named cart.</p></CardHeader><CardContent className="space-y-1">
        {dailyRevenue.map((row) => <div key={row.date} className="border-b border-slate-100 py-2.5 text-sm"><div className="flex items-center justify-between gap-3"><span className="font-medium">{row.date}</span><b className="text-teal-800">{currency(row.total)}</b></div><p className="mt-1 text-xs leading-relaxed text-slate-500">Cash {currency(row.cash)} · UPI {currency(row.upi)} · Ownly {currency(row.ownly)} · Zomato {currency(row.zomato)} · Swiggy {currency(row.swiggy)}</p></div>)}
        {!dailyRevenue.length && <p className="py-3 text-sm text-slate-500">No revenue in this period.</p>}
      </CardContent></Card>
    </div>

    <Card className="border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle>Expense details</CardTitle></CardHeader><CardContent className="space-y-1">
      {expenseRows.map((expense) => <div key={expense.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 text-sm"><span><b className="mr-2 font-medium text-slate-500">{expense.date}</b>{displayItem(expense)}</span><b className="shrink-0">{currency(expense.amount)}</b></div>)}
      {!expenseRows.length && <p className="text-sm text-slate-500">No expense details in this period.</p>}
    </CardContent></Card>
    <Card className="border-sky-100 bg-white shadow-sm"><CardHeader><CardTitle>Loan EMI details</CardTitle><p className="text-sm text-slate-500">EMI total for {from} to {to}: {currency(emiTotal)}. Kept separate from shop expenses and profit.</p></CardHeader><CardContent className="space-y-1">
      {emiRows.map((payment) => <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-2.5 text-sm"><span><b className="mr-2 font-medium text-slate-500">{payment.date}</b>{payment.lender}{payment.notes ? <span className="text-slate-500"> · {payment.notes}</span> : null}<span className="ml-2 text-xs text-slate-500">{payment.paymentMethod}</span></span><b className="shrink-0">{currency(payment.amount)}</b></div>)}
      {!emiRows.length && <p className="py-2 text-sm text-slate-500">No EMI payments in this period.</p>}
    </CardContent></Card>
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
  </div>;
}
