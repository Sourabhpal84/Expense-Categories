"use client";

import Link from "next/link";
import { Menu, Plus } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";

type TopbarProps = {
  onMenuClick?: () => void;
};

export function Topbar({ onMenuClick }: TopbarProps) {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-xl lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button className="lg:hidden" size="icon" variant="ghost" aria-label="Open menu" onClick={onMenuClick}>
            <Menu className="h-5 w-5" />
          </Button>
          <div>
            <p className="text-sm text-slate-500">Business management</p>
            <h1 className="text-lg font-semibold text-slate-900">MAGNEETOZ · Taste of Attraction</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="hidden bg-white sm:inline-flex">
            <Link href="/dashboard/daily-entry">
              <Plus className="h-4 w-4" />
              Daily entry
            </Link>
          </Button>
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-900">{user?.displayName || "Business owner"}</p>
            <p className="text-xs text-slate-500">{user?.email || "Not signed in"}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
// gvhjbjk
