import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LayoutDashboard, CalendarClock, CalendarDays, CalendarRange, Route, Calendar, Undo2, History, Workflow } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { useActiveProject } from "../../hooks/useActiveProject";
import { useRole, ROLES } from "../../context/RoleContext";
import { CalendarView } from "./components/CalendarView";
import { useScheduleHistory } from "./context/ScheduleHistoryContext";
import { SprintPlanner } from "./components/SprintPlanner";

const SUB_NAV = [
  { to: "overview", label: "Overview", icon: LayoutDashboard },
  { to: "day", label: "Day", icon: CalendarClock },
  { to: "week", label: "Week", icon: CalendarDays },
  { to: "sprint", label: "Sprint", icon: CalendarRange },
  { to: "project-timeline", label: "Project", icon: Route },
];

export function ScheduleLayout() {
  return <ScheduleLayoutInner />;
}

function ScheduleLayoutInner() {
  const { activeProject } = useActiveProject();
  const { role } = useRole();
  const isPM = role === ROLES.PM;
  const { pathname } = useLocation();
  const { undo, canUndo, lastLabel, refreshToken, activeVersion, toggleVersionView } = useScheduleHistory();
  const [calendarView, setCalendarView] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);

  // Insights and Calendar view should not persist across a tab switch.
  // Switching tabs shows that tab's content, just as leaving Calendar
  // view shows whichever tab is active underneath.
  useEffect(() => {
    setInsightsOpen(false);
    setCalendarView(false);
    setPlannerOpen(false);
  }, [pathname]);

  const openInsights = () => {
    setInsightsOpen(true);
  };

  return (
    <div className="schedule-theme flex h-full flex-col gap-5">
      <div className="mb-0 rounded-xl border border-border bg-card px-4 py-4 shadow-sm sm:px-5 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">Schedule</h2>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isPM && (
              <Button variant="outline" size="sm" className="border-border/80 bg-background shadow-sm" onClick={undo} disabled={!canUndo} title={lastLabel ? `Undo: ${lastLabel}` : undefined}>
                <Undo2 className="h-4 w-4" />
                Undo
              </Button>
            )}
            {isPM && (
              <div className="relative">
                <Button variant={plannerOpen ? "default" : "outline"} size="sm" className={!plannerOpen ? "border-border/80 bg-background shadow-sm" : "shadow-sm"} onClick={() => setPlannerOpen((open) => !open)} aria-expanded={plannerOpen} disabled={Boolean(activeVersion)} title={activeVersion ? "Return to the live schedule to edit planning settings" : undefined}>
                  <CalendarRange className="h-4 w-4" />
                  Sprint Planner
                </Button>
                {plannerOpen && <SprintPlanner projectId={activeProject?.id} projectStart={activeProject?.activeSprint?.startDate ?? activeProject?.startDate} firstSprintNumber={activeProject?.activeSprint?.number > 0 ? activeProject.activeSprint.number : 1} activeSprint={activeProject?.activeSprint} onClose={() => setPlannerOpen(false)} />}
              </div>
            )}
            {isPM && activeProject?.id && <Button asChild variant="outline" size="sm" className="border-border/80 bg-background shadow-sm"><Link to={`/projects/${activeProject.id}/schedule/task-engineering`}><Workflow className="h-4 w-4" />Task Engine</Link></Button>}
            <Button
              variant={calendarView ? "default" : "outline"}
              size="sm"
              className={!calendarView ? "border-border/80 bg-background shadow-sm" : "shadow-sm"}
              onClick={() => setCalendarView((v) => !v)}
            >
              <Calendar className="h-4 w-4" />
              Calendar
            </Button>
          </div>
        </div>

      {activeVersion && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-950">
        <div className="flex min-w-0 items-center gap-2 text-sm"><History className="h-4 w-4 shrink-0" /><span className="font-semibold">Viewing saved version:</span><span className="truncate">{activeVersion.label}</span></div>
        <Button variant="outline" size="sm" onClick={() => toggleVersionView(activeVersion.id)}>Back to live schedule</Button>
      </div>}

        <div className="mt-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border/80 scrollbar-thin">
          {SUB_NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "-mb-px flex items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "border-primary bg-primary/[0.055] text-primary"
                    : "border-transparent text-muted-foreground hover:border-border/80 hover:bg-muted/40 hover:text-foreground"
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-0 lg:flex-row">
        <div className="min-w-0 flex-1">
          {calendarView ? (
            <CalendarView projectId={activeProject?.id} project={activeProject} onOpenDay={() => setCalendarView(false)} />
          ) : (
            // Outlet context does not auto-forward through nested layouts,
            // pass the active project and the Insights drawer's open/close
            // along explicitly so Day/Week/Sprint/Project Timeline pages
            // can read them via useScheduleView(). Insights' content is
            // page-specific (Week/Sprint each render their own), but its
            // open/close state lives here so it can stay mutually
            // available across tabs. Keying on refreshToken forces a
            // fresh read of the underlying (possibly just-undone) data
            // even when Undo is pressed from a different tab than the one
            // that made the mutation.
            <Outlet
              key={refreshToken}
              context={{ project: activeProject, insightsOpen, openInsights, closeInsights: () => setInsightsOpen(false) }}
            />
          )}
        </div>

      </div>
    </div>
  );
}
