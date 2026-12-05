"use client";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  NotebookPen,
  Check,
  Activity,
} from "lucide-react";
import { db } from "@/lib/db";
import { type Backup, addDays, daysBetween, todayIn } from "@/lib/domain";
import Dialog from "./dialog";
import "./check-in.css";

type Day = NonNullable<Backup["checkins"]>[number];
const labels = ["Hard to tell", "Very rough", "Rough", "Okay", "Good", "Great"];
const scores = [1, 2, 3, 4, 5];
const first = (d: string) => d.slice(0, 8) + "01";
const format = (
  d: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "full" },
) => new Date(d).toLocaleDateString("en", { ...options, timeZone: "UTC" });
function Face({ score }: { score: number }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="10" />
      <path
        d={
          "M8.5 9v.5 M15.5 9v.5 M7.5 " +
          (18 - score) +
          " Q12 " +
          (6 + 3 * score) +
          " 16.5 " +
          (18 - score)
        }
      />
    </svg>
  );
}
export default function CheckIn({
  data,
  today,
  chart,
}: {
  data: Backup;
  today: string;
  chart: boolean;
}) {
  const [date, open] = useState<string>(),
    [selected, month] = useState<string>();
  const start = selected ?? first(today),
    next = first(addDays(start, 31));
  const records = new Map(data.checkins?.map((c) => [c.id, c]));
  const mood = records.get(today)?.mood;
  return (
    <>
      {!chart ? (
        <button className="ci quick" onClick={() => open(today)}>
          {mood ? <Face score={mood} /> : <NotebookPen size={19} />}
          <strong>Check-in</strong>
          <span>{mood == null ? "Mood & progress" : labels[mood]}</span>
          <ChevronRight size={16} />
        </button>
      ) : (
        <section className="ci journal">
          <div className="journal-top">
            <div className="ci-bar">
              <button
                aria-label="Previous month"
                onClick={() => month(first(addDays(start, -1)))}
              >
                <ChevronLeft />
              </button>
              <strong aria-live="polite">
                {format(start, { month: "long", year: "numeric" })}
              </strong>
              <button
                aria-label="Next month"
                disabled={next > today}
                onClick={() => month(next)}
              >
                <ChevronRight />
              </button>
              <button
                onClick={() => {
                  month(undefined);
                  requestAnimationFrame(() =>
                    document
                      .querySelector(".journal [aria-current]")
                      ?.scrollIntoView({ block: "center" }),
                  );
                }}
              >
                Today
              </button>
            </div>
            <div className="journal-grid">
              <span>Day</span>
              {scores.map((i) => (
                <span key={i}>
                  <Face score={i} />
                  {labels[i]}
                </span>
              ))}
            </div>
          </div>
          {daysBetween(start, addDays(next, -1)).map((d) => {
            const r = records.get(d),
              m = r?.mood,
              n =
                d < today && addDays(d, 1) < next
                  ? records.get(addDays(d, 1))?.mood
                  : null;
            return (
              <button
                key={d}
                className="journal-day"
                disabled={d > today}
                aria-current={d === today ? "date" : undefined}
                aria-label={
                  format(d) +
                  ", " +
                  (m == null ? "Unrated" : labels[m]) +
                  (r?.lines.length ? ", notes" : "")
                }
                onClick={() => open(d)}
              >
                <span>
                  {format(d, { weekday: "short" })} <b>{Number(d.slice(-2))}</b>
                  {!!r?.lines.length && <Pencil size={11} />}
                </span>
                <span className="track">
                  {m === 0 ? (
                    <small>Hard to tell</small>
                  ) : m ? (
                    <>
                      {!!n && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                        >
                          <line
                            x1={20 * m - 10}
                            y1="0"
                            x2={20 * n - 10}
                            y2="100"
                            stroke="currentColor"
                            strokeWidth="2"
                            vectorEffect="non-scaling-stroke"
                          />
                        </svg>
                      )}
                      <i style={{ left: 20 * m - 10 + "%" }} />
                    </>
                  ) : null}
                </span>
              </button>
            );
          })}
        </section>
      )}
      {date && (
        <Sheet
          data={data}
          record={records.get(date) ?? { id: date, mood: null, lines: [] }}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}

function Sheet({
  data,
  record,
  close,
}: {
  data: Backup;
  record: Day;
  close: () => void;
}) {
  const [draft, text] = useState(""),
    [editing, edit] = useState<string>(),
    [error, fail] = useState(false),
    [busy, pending] = useState(false);
  const { id, mood, lines } = record;
  async function save(change: (d: Day) => void) {
    fail(false);
    try {
      await db.transaction("rw", db.checkins, async () => {
        const day = (await db.checkins.get(id)) ?? {
          id,
          mood: null,
          lines: [],
        };
        change(day);
        if (day.mood === null && !day.lines.length)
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
  const finish = () => {
    if (!busy && discard()) close();
  };
  const tasks = data.tasks.filter(
    (t) =>
      t.done &&
      t.completedAt &&
      todayIn(data.settings.timezone, new Date(t.completedAt)) === id,
  );
  const logs = data.entries.filter((e) => e.date === id);
  return (
    <Dialog
      title={format(id, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })}
      onClose={finish}
      footer={
        <button className="primary" onClick={finish}>
          Done
        </button>
      }
    >
      <div className="ci reflection">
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
              placeholder="Even a small start"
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
            <span>{l.text}</span>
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
        <h3>Mood</h3>
        <div className="choices">
          {[...scores, 0].map((i) => (
            <button
              key={i}
              aria-pressed={mood === i}
              onClick={() =>
                save((d) => {
                  d.mood = i;
                })
              }
            >
              {i > 0 && <Face score={i} />}
              {labels[i]}
            </button>
          ))}
          <button
            disabled={mood == null}
            onClick={() =>
              save((d) => {
                d.mood = null;
              })
            }
          >
            Clear mood
          </button>
        </div>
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
    </Dialog>
  );
}
