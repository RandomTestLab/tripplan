"use client";

import {
  BarChart3,
  MapPin,
  Receipt,
  Scale,
  Users,
} from "lucide-react";

export type WorkspaceTab =
  | "expenses"
  | "route"
  | "balances"
  | "summary"
  | "group";

interface TabItem {
  id: WorkspaceTab;
  label: string;
  icon: typeof Receipt;
}

const TABS: TabItem[] = [
  { id: "expenses", label: "Expenses", icon: Receipt },
  { id: "route", label: "Route", icon: MapPin },
  { id: "balances", label: "Balances", icon: Scale },
  { id: "summary", label: "Summary", icon: BarChart3 },
  { id: "group", label: "Group", icon: Users },
];

export function WorkspaceNav({
  activeTab,
  onSelectTab,
}: {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
}) {
  return (
    <>
      {/* Desktop segmented top bar */}
      <nav
        aria-label="Trip sections"
        className="no-print mx-auto hidden max-w-[1120px] px-4 pt-4 md:block"
      >
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile fixed bottom bar */}
      <nav
        aria-label="Mobile trip navigation"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden"
      >
        <div className="grid w-full grid-cols-5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-1 px-0 py-1.5 text-[10px] leading-none font-semibold tracking-tight transition-colors sm:text-xs ${
                  active
                    ? "text-indigo-600"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="max-w-full truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
