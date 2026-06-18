import { cn } from "@/lib/utils";
import { LayoutDashboard, Settings, Boxes, CircleDot } from "lucide-react";

const NAV = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "settings", label: "Settings", Icon: Settings },
];

export default function Sidebar({ current, onNavigate, keySet }) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r bg-white">
      {/* Brand */}
      <div className="flex h-16 items-center gap-2.5 border-b px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Boxes className="h-5 w-5" />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-foreground">AMnova</div>
          <div className="text-xs text-muted-foreground">Commerce OS</div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 p-3">
        <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Workspace
        </p>
        {NAV.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              current === id
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </nav>

      {/* Engine status footer */}
      <div className="border-t p-4">
        <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
          <CircleDot className={cn("h-3.5 w-3.5", keySet ? "text-success" : "text-muted-foreground")} />
          <span className="text-muted-foreground">
            {keySet ? "Live AI: connected" : "Demo mode (no key)"}
          </span>
        </div>
      </div>
    </aside>
  );
}
