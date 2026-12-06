"use client";
import { useState, useMemo, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  Check,
  Activity,
} from "lucide-react";
import { db } from "@/lib/db";
import { type Backup, addDays, daysBetween, todayIn } from "@/lib/domain";

import "./check-in.css";

type Day = NonNullable<Backup["checkins"]>[number];
const scores = [1, 2, 3, 4, 5];
const first = (d: string) => d.slice(0, 8) + "01";
const format = (
  d: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "full" },
) => new Date(d).toLocaleDateString("en", { ...options, timeZone: "UTC" });
const scales = [
  { key: "mood", name: "Day", low: "Bad", high: "Great" },
  { key: "composure", name: "Composure", low: "Overwhelmed", high: "Composed" },
] as const;
type Scale = (typeof scales)[number];
function describe(value: number | null | undefined, scale: Scale) {
  return value == null
    ? "Unrated"
    : value === 0
      ? "Hard to tell"
      : value === 1
        ? "1 · " + scale.low
        : value === 5
          ? "5 · " + scale.high
          : String(value);
}

function Plot({
  scale,
  days,
  records,
  index,
  max,
  select,
}: {
  scale: Scale;
  days: string[];
  records: Map<string, Day>;
  index: number;
  max: number;
  select: (i: number) => void;
}) {
  const x = (i: number) => (100 * (i + 0.5)) / days.length + "%";
  const y = (n: number) => 9 + (5 - n) * 14;
  const values = days.map((d, i) =>
    i <= max ? records.get(d)?.[scale.key] : null,
  );
  const value = describe(values[index], scale);
  function point(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    select(
      Math.max(
        0,
        Math.min(
          max,
          Math.floor(((e.clientX - rect.left) * days.length) / rect.width),
        ),
      ),
    );
  }
  return (
    <div className={"month-plot " + scale.key}>
      <div className="plot-title">
        <strong>{scale.name}</strong>
        <span>{value}</span>
      </div>
      <div className="plot-row">
        <svg width="18" height="108" aria-hidden="true">
          {[5, 3, 1].map((n) => (
            <text key={n} x="1" y={y(n) + 4}>
              {n}
            </text>
          ))}
          <text x="1" y="84">
            ?
          </text>
        </svg>
        <svg
          className="plot"
          width="100%"
          height="108"
          role="slider"
          tabIndex={0}
          aria-label={scale.name + " chart date"}
          aria-valuemin={1}
          aria-valuemax={max + 1}
          aria-valuenow={index + 1}
          aria-valuetext={format(days[index]) + ", " + value}
          onKeyDown={(e) => {
            const target = (
              {
                ArrowLeft: index - 1,
                ArrowDown: index - 1,
                ArrowRight: index + 1,
                ArrowUp: index + 1,
                Home: 0,
                End: max,
              } as Record<string, number>
            )[e.key];
            if (target != null) {
              e.preventDefault();
              select(Math.max(0, Math.min(max, target)));
            }
          }}
          onPointerDown={(e) => {
            if (e.isPrimary && e.button === 0) {
              e.currentTarget.setPointerCapture(e.pointerId);
              point(e);
            }
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
          }}
        >
          {scores.map((n) => (
            <line
              key={n}
              x1="0"
              x2="100%"
              y1={y(n)}
              y2={y(n)}
              stroke="var(--line)"
            />
          ))}
          {max < days.length - 1 && (
            <rect
              x={(100 * (max + 1)) / days.length + "%"}
              width="100%"
              height="88"
              fill="var(--subtle)"
              opacity=".7"
            />
          )}
          <line
            x1={x(index)}
            x2={x(index)}
            y1="1"
            y2="87"
            stroke="currentColor"
            strokeDasharray="2 3"
          />
          {values.map((n, i) => {
            const prev = values[i - 1];
            return n && prev ? (
              <line
                className="trend"
                key={i}
                x1={x(i - 1)}
                x2={x(i)}
                y1={y(prev)}
                y2={y(n)}
                stroke="currentColor"
                strokeWidth="1.6"
              />
            ) : null;
          })}
          {values.map((n, i) =>
            n == null ? null : (
              <circle
                key={i}
                cx={x(i)}
                cy={n ? y(n) : 80}
                r={i === index ? 3.6 : 2.5}
                fill={n ? "currentColor" : "var(--surface)"}
                stroke="currentColor"
              />
            ),
          )}
          {[0, 7, 14, 21, days.length - 1].map((i) => (
            <text
              key={i}
              x={x(i)}
              y="102"
              textAnchor={i === days.length - 1 ? "end" : "middle"}
            >
              {i + 1}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
export default function CheckIn({
  data,
  today,
}: {
  data: Backup;
  today: string;
}) {
  const [selected, setDate] = useState<string>();
  const date = selected && selected < today ? selected : today;
  const start = first(date),
    next = first(addDays(start, 31));
  const days = daysBetween(start, addDays(next, -1));
  const index = days.indexOf(date),
    max = next > today ? days.indexOf(today) : days.length - 1;
  const records = useMemo(
    () => new Map(data.checkins?.map((c) => [c.id, c])),
    [data.checkins],
  );
  function month(d: string) {
    const end = addDays(first(addDays(d, 31)), -1);
    const target = addDays(d, index);
    setDate([target, end, today].sort()[0]);
  }
  return (
    <div className="ci journal">
      <section className="month-panel" aria-label="Monthly ratings">
        <div className="ci-bar">
          <button
            aria-label="Previous month"
            onClick={() => month(first(addDays(start, -1)))}
          >
            <ChevronLeft size={18} />
          </button>
          <strong>{format(date, { month: "long", year: "numeric" })}</strong>
          <button
            aria-label="Next month"
            disabled={next > today}
            onClick={() => month(next)}
          >
            <ChevronRight size={18} />
          </button>
          <button onClick={() => setDate(undefined)}>Today</button>
        </div>
        {scales.map((scale) => (
          <Plot
            key={scale.key}
            {...{ scale, days, records, index, max }}
            select={(i) => setDate(days[i])}
          />
        ))}
      </section>
      <section className="day-panel" aria-label="Daily recap">
        <div className="ci-bar">
          <button
            aria-label="Previous day"
            onClick={() => setDate(addDays(date, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <strong aria-live="polite">
            {format(date, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </strong>
          <button
            aria-label="Next day"
            disabled={date === today}
            onClick={() => setDate(addDays(date, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <Recap
          data={data}
          record={records.get(date) ?? { id: date, mood: null, lines: [] }}
        />
      </section>
    </div>
  );
}

type Draft = { text?: string; editing?: string };
export function CalendarRecap({
  data,
  day,
  today,
}: {
  data: Backup;
  day: string;
  today: string;
}) {
  const record = data.checkins?.find((c) => c.id === day) ?? {
    id: day,
    mood: null,
    lines: [],
  };
  return (
    <section
      hidden={day > today}
      className="ci calendar-recap"
      aria-label="Daily recap"
    >
      <Recap data={data} record={record} compact />
    </section>
  );
}

function Recap({
  data,
  record,
  compact = false,
}: {
  data: Backup;
  record: Day;
  compact?: boolean;
}) {
  const { id, lines } = record;
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}),
    [error, fail] = useState(false),
    [busy, pending] = useState(false);
  const { text: draft = "", editing } = drafts[id] ?? {};
  const update = (v: Draft) =>
    setDrafts((old) => ({ ...old, [id]: { ...old[id], ...v } }));
  const text = (value: string) => update({ text: value });
  const edit = (editing?: string) => update({ editing });
  async function save(change: (d: Day) => void) {
    fail(false);
    try {
      await db.transaction("rw", db.checkins, async () => {
        const day: Day = (await db.checkins.get(id)) ?? {
          id,
          mood: null,
          lines: [],
        };
        change(day);
        if (day.mood === null && day.composure == null && !day.lines.length)
          await db.checkins.delete(id);
        else await db.checkins.put(day);
      });
      return true;
    } catch {
      fail(true);
      return false;
    }
  }
  const reset = () => {
    edit(undefined);
    text("");
  };
  const discard = () =>
    !draft.trim() || window.confirm("Discard this unsaved line?");
  return (
    <div className="reflection">
      {scales.map((scale) => {
        const value = record[scale.key];
        const rate = (n: number | null) =>
          save((d) => {
            d[scale.key] = n;
          });
        if (compact)
          return (
            <RatingSlider
              key={id + scale.key}
              scale={scale}
              value={value}
              rate={rate}
            />
          );
        return (
          <div
            className={"rating " + scale.key}
            key={scale.key}
            role="group"
            aria-label={scale.name}
          >
            <div className="rating-title">
              <strong>{scale.name}</strong>
              <button aria-pressed={value === 0} onClick={() => rate(0)}>
                Hard to tell
              </button>
              <button disabled={value == null} onClick={() => rate(null)}>
                Clear
              </button>
            </div>
            <div className="choices">
              {scores.map((n) => (
                <button
                  key={n}
                  aria-pressed={value === n}
                  aria-label={describe(n, scale)}
                  onClick={() => rate(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="endpoints">
              <span>{scale.low}</span>
              <span>{scale.high}</span>
            </div>
          </div>
        );
      })}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const value = draft.trim();
          if (!value || busy) return;
          pending(true);
          if (
            await save((d) => {
              const line = d.lines.find((l) => l.id === editing);
              if (line) line.text = value;
              else d.lines.push({ id: crypto.randomUUID(), text: value });
            })
          )
            reset();
          pending(false);
        }}
      >
        <label htmlFor="ci-line">What did you do or work on?</label>
        <div className="ci-bar">
          <input
            id="ci-line"
            maxLength={500}
            readOnly={busy}
            value={draft}
            onChange={(e) => text(e.target.value)}
          />
          <button disabled={busy || !draft.trim()}>
            {editing ? "Save" : "Add"}
          </button>
        </div>
        {editing && (
          <button type="button" onClick={reset}>
            Cancel edit
          </button>
        )}
      </form>
      {error && <p role="alert">Couldn’t save. Please try again.</p>}
      {lines.map((l) => (
        <div className="ci-bar" key={l.id}>
          <span className="bullet">{l.text}</span>
          <button
            disabled={busy}
            aria-label={"Edit " + l.text}
            onClick={() => {
              if (discard()) {
                edit(l.id);
                text(l.text);
                document.getElementById("ci-line")?.focus();
              }
            }}
          >
            <Pencil size={16} />
          </button>
          <button
            disabled={busy || editing === l.id}
            aria-label={"Delete " + l.text}
            onClick={() => {
              if (confirm("Delete this line?"))
                void save((d) => {
                  d.lines = d.lines.filter((x) => x.id !== l.id);
                });
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {!compact && data.settings.showCheckInActivity !== false && (
        <AppActivity data={data} id={id} />
      )}
    </div>
  );
}

function AppActivity({ data, id }: { data: Backup; id: string }) {
  const tasksByDay = useMemo(() => {
    const groups = new Map<string, Backup["tasks"]>();
    for (const t of data.tasks)
      if (t.done && t.completedAt) {
        const day = todayIn(data.settings.timezone, new Date(t.completedAt));
        const list = groups.get(day) ?? [];
        list.push(t);
        groups.set(day, list);
      }
    return groups;
  }, [data.tasks, data.settings.timezone]);
  const tasks = tasksByDay.get(id) ?? [];
  const logs = data.entries.filter((e) => e.date === id);
  return (
    <div>
      <h3>Activity from the app</h3>
      {!tasks.length && !logs.length ? (
        <p>No tasks or habits recorded.</p>
      ) : (
        <>
          <p>Updates when tasks or habit logs change.</p>
          {tasks.map((t) => (
            <div className="activity-line" key={t.id}>
              <Check size={16} aria-label="Completed task" />
              {t.title}
            </div>
          ))}
          {logs.map((e) => {
            const h = data.habits.find((h) => h.id === e.habitId);
            return (
              <div className="activity-line" key={e.id}>
                <Activity size={16} aria-label="Habit" />
                {h?.title} · {e.value} {h?.unit}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

function RatingSlider({
  scale,
  value,
  rate,
}: {
  scale: Scale;
  value: number | null | undefined;
  rate: (n: number | null) => Promise<boolean>;
}) {
  const [position, preview] = useState<number>();
  const [snap, setSnap] = useState<number>();
  useEffect(() => {
    if (value === snap) setSnap(undefined);
  }, [value, snap]);
  const shown = position ?? snap ?? value;
  const nearest = shown ? Math.round(shown) : shown;
  const width = shown ? (shown - 1) * 25 + "%" : "0%";
  function point(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.firstElementChild!.getBoundingClientRect();
    const raw =
      1 + 4 * Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    // Slow the thumb near integers without changing the midpoint between stops.
    return raw - 0.1 * Math.sin(2 * Math.PI * raw);
  }
  return (
    <div className={"rating " + scale.key} role="group" aria-label={scale.name}>
      <div className="compact-scale">
        <strong>
          {scale.name} {nearest || (nearest === 0 ? "?" : "")}
        </strong>
        <span>
          {scale.low} → {scale.high}
        </span>
      </div>
      <div className="slider-row">
        <div
          className="rating-slider"
          role="slider"
          tabIndex={0}
          aria-label={scale.name}
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={nearest || 1}
          aria-valuetext={describe(nearest, scale)}
          data-dragging={position != null}
          onKeyDown={(e) => {
            const n = nearest || 0;
            const target = (
              {
                ArrowRight: n + 1,
                ArrowUp: n + 1,
                ArrowLeft: n - 1,
                ArrowDown: n - 1,
                Home: 1,
                End: 5,
              } as Record<string, number>
            )[e.key];
            if (target != null) {
              e.preventDefault();
              setSnap(undefined);
              void rate(Math.max(1, Math.min(5, target)));
            }
          }}
          onPointerDown={(e) => {
            if (e.isPrimary && e.button === 0) {
              e.currentTarget.setPointerCapture(e.pointerId);
              preview(point(e));
            }
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              preview(point(e));
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const n = Math.round(point(e));
              setSnap(n);
              void rate(n).then((ok) => {
                if (!ok) setSnap(undefined);
              });
              preview(undefined);
            }
          }}
          onLostPointerCapture={() => preview(undefined)}
        >
          <div className="rating-rail" aria-hidden="true">
            <div className="rating-fill" style={{ width }} />
            {scores.map((n) => (
              <i key={n} style={{ left: (n - 1) * 25 + "%" }} />
            ))}
            {!!shown && (
              <div className="rating-thumb" style={{ left: width }} />
            )}
          </div>
        </div>
        <button
          aria-label="Hard to tell"
          title="Hard to tell"
          aria-pressed={value === 0}
          onClick={() => {
            setSnap(undefined);
            void rate(value === 0 ? null : 0);
          }}
        >
          ?
        </button>
        <button
          aria-label="Clear rating"
          title="Clear rating"
          disabled={value == null}
          onClick={() => {
            setSnap(undefined);
            void rate(null);
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}
