"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Banknote, BarChart3, Calculator, FileText, LayoutDashboard, LogOut, ReceiptText, TrendingUp, Wallet, X } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const nav = [{ href: "/dashboard", label: "Home", icon: LayoutDashboard }, { href: "/dashboard/hisaab", label: "Daily Hisaab", icon: Calculator }, { href: "/dashboard/expenses", label: "Expenses", icon: ReceiptText }, { href: "/dashboard/personal-expenses", label: "Personal expenses", icon: Wallet }, { href: "/dashboard/emi", label: "Loan EMI", icon: Banknote }, { href: "/dashboard/revenue", label: "Revenue", icon: TrendingUp }, { href: "/dashboard/reports", label: "Reports", icon: FileText }];

export function Sidebar({ mobileOpen = false, onMobileClose }: { mobileOpen?: boolean; onMobileClose?: () => void }) {
  const pathname = usePathname(); const router = useRouter(); const { logout } = useAuth();
  const content = <><Link href="/dashboard" onClick={onMobileClose} className="mb-7 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-lg bg-teal-700 text-white"><BarChart3 className="h-5 w-5"/></div><div><p className="font-bold text-slate-900">MAGNEETOZ</p><p className="text-xs text-slate-500">Taste of Attraction</p></div></Link><nav className="flex flex-1 flex-col gap-1">{nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={onMobileClose} className={cn("flex items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-600 transition hover:bg-teal-50 hover:text-teal-900", pathname === href && "bg-teal-50 font-semibold text-teal-900")}><Icon className="h-4 w-4"/>{label}</Link>)}</nav><Button variant="ghost" className="justify-start text-slate-600" onClick={async () => { await logout(); onMobileClose?.(); router.push("/login"); }}><LogOut className="h-4 w-4"/>Sign out</Button></>;
  return <><aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white p-4 lg:flex">{content}</aside>{mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-slate-900/30" aria-label="Close menu" onClick={onMobileClose}/><aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-white p-4 shadow-2xl"><Button className="absolute right-3 top-3" size="icon" variant="ghost" aria-label="Close menu" onClick={onMobileClose}><X className="h-5 w-5"/></Button>{content}</aside></div>}</>;
}
