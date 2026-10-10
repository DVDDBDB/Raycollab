import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, AlertTriangle } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { api, fmtDate } from "@/lib/api";
import { EmptyState, Loader, PageHeader, StatusBadge, Tone } from "@/components/common";

const TYPE_TONE = { milestone: "blue", deadline: "red", campaign: "cyan" };
const toDate = (s) => new Date(`${s}T00:00:00`);
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const EVENT_DAY = "relative font-semibold text-cyan-200 after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:rounded-full after:bg-cyan-400";

function EventRow({ e, overdue }) {
  return (
    <Link to={e.link} className="surface surface-hover p-4 flex flex-col sm:flex-row sm:items-center gap-3" data-testid={`calendar-event-${e.date}-${e.type}`}>
      <div className="w-24 shrink-0 font-mono text-sm">{fmtDate(e.date)}</div>
      <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{e.title}</p></div>
      <div className="flex items-center gap-2">
        {overdue && <Tone tone="red"><AlertTriangle className="h-3 w-3" />Overdue</Tone>}
        <Tone tone={TYPE_TONE[e.type]}>{e.type}</Tone>
        <StatusBadge status={e.status} />
      </div>
    </Link>
  );
}

export default function CalendarPage() {
  const [events, setEvents] = useState(null);
  const [day, setDay] = useState(undefined);
  useEffect(() => { api.get("/calendar").then((r) => setEvents(r.data)); }, []);
  const dates = useMemo(() => (events || []).map((e) => toDate(e.date)), [events]);
  if (!events) return <Loader />;
  const today = dayKey(new Date());
  const shown = day ? events.filter((e) => e.date === dayKey(day)) : events;
  return (
    <div data-testid="calendar-page">
      <PageHeader title="Calendar" subtitle="Milestone due dates, final deadlines and campaign end dates in one place." />
      <div className="grid lg:grid-cols-[auto_1fr] gap-6 items-start">
        <div className="surface p-2 w-fit mx-auto lg:mx-0" data-testid="calendar-widget">
          <Calendar mode="single" selected={day} onSelect={setDay} modifiers={{ event: dates }} modifiersClassNames={{ event: EVENT_DAY }} />
        </div>
        <div className="space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <p className="eyebrow">{day ? `Events on ${fmtDate(dayKey(day))}` : "All upcoming & open items"}</p>
            {day && <Button size="sm" variant="ghost" onClick={() => setDay(undefined)} data-testid="calendar-show-all">Show all</Button>}
          </div>
          {shown.length === 0 ? <EmptyState icon={CalendarDays} title="Nothing scheduled" text="Deadlines from active collaborations and campaigns appear here." testid="calendar-empty" />
            : shown.map((e, i) => <EventRow key={`${e.link}-${e.title}-${i}`} e={e} overdue={e.date < today} />)}
        </div>
      </div>
    </div>
  );
}
