"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { CalendarClock, Check, Circle, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Task = {
  id: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "done" | "cancelled";
  due_at: string | null;
  created_at: string;
};

const statusLabels: Record<Task["status"], string> = {
  todo: "چاوەڕێ",
  in_progress: "لە ئەنجامداندا",
  done: "تەواوبوو",
  cancelled: "هەڵوەشێنراوە"
};

export default function TaskManager() {
  const [user, setUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [filter, setFilter] = useState<"all" | Task["status"]>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadTasks = useCallback(async () => {
    if (!supabase || !user) {
      setTasks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("tasks")
      .select("id,title,description,status,due_at,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (queryError) setError("هێنانی ئەرکەکان سەرکەوتوو نەبوو: " + queryError.message);
    else setTasks((data ?? []) as Task[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user || !title.trim() || saving) return;
    setSaving(true);
    setError("");
    const { data, error: insertError } = await supabase
      .from("tasks")
      .insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim(),
        due_at: dueAt ? new Date(dueAt).toISOString() : null
      })
      .select("id,title,description,status,due_at,created_at")
      .single();
    if (insertError) setError("زیادکردنی ئەرک سەرکەوتوو نەبوو: " + insertError.message);
    else {
      setTasks(current => [data as Task, ...current]);
      setTitle("");
      setDescription("");
      setDueAt("");
    }
    setSaving(false);
  }

  async function updateStatus(task: Task) {
    if (!supabase) return;
    const nextStatus: Task["status"] = task.status === "done" ? "todo" : "done";
    const { error: updateError } = await supabase
      .from("tasks")
      .update({ status: nextStatus })
      .eq("id", task.id)
      .eq("user_id", user?.id ?? "");
    if (updateError) setError("گۆڕینی دۆخی ئەرک سەرکەوتوو نەبوو: " + updateError.message);
    else setTasks(current => current.map(item => item.id === task.id ? { ...item, status: nextStatus } : item));
  }

  async function deleteTask(task: Task) {
    if (!supabase || !user || !window.confirm("ئەم ئەرکە بسڕمەوە؟")) return;
    const { error: deleteError } = await supabase
      .from("tasks").delete().eq("id", task.id).eq("user_id", user.id);
    if (deleteError) setError("سڕینەوەی ئەرک سەرکەوتوو نەبوو: " + deleteError.message);
    else setTasks(current => current.filter(item => item.id !== task.id));
  }

  const visibleTasks = filter === "all" ? tasks : tasks.filter(task => task.status === filter);
  const doneCount = tasks.filter(task => task.status === "done").length;

  return (
    <section id="tasks" className="content-section task-section">
      <div className="section-heading">
        <div><span className="eyebrow">PERSONAL PRODUCTIVITY</span><h3>بەڕێوەبەری ئەرکەکان</h3></div>
        <span className="count-pill">{doneCount} / {tasks.length} تەواوبوو</span>
      </div>
      {!user ? (
        <div className="task-empty"><CalendarClock size={25}/><b>بۆ بەڕێوەبردنی ئەرکەکان بچۆ ژوورەوە</b><p>ئەرکەکانت بە تایبەتی لە هەژماری Supabase ـەکەتدا پاشەکەوت دەکرێن.</p></div>
      ) : (
        <div className="task-panel">
          <form className="task-form" onSubmit={addTask}>
            <input value={title} onChange={event => setTitle(event.target.value)} placeholder="ناونیشانی ئەرک..." maxLength={240} required />
            <input value={description} onChange={event => setDescription(event.target.value)} placeholder="وردەکاری (ئارەزوومەندانە)" />
            <input aria-label="بەرواری تەواوکردن" type="datetime-local" value={dueAt} onChange={event => setDueAt(event.target.value)} />
            <button type="submit" disabled={saving || !title.trim()}>{saving ? <Loader2 size={16} className="task-spin"/> : <Plus size={16}/>} زیادکردن</button>
          </form>
          <div className="task-toolbar">
            <div className="task-filters">
              {(["all", "todo", "in_progress", "done", "cancelled"] as const).map(value => (
                <button key={value} type="button" className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>
                  {value === "all" ? "هەموو" : statusLabels[value]}
                </button>
              ))}
            </div>
            <button type="button" className="task-refresh" onClick={() => void loadTasks()} aria-label="نوێکردنەوە"><RefreshCw size={15}/></button>
          </div>
          {error && <p className="task-error" role="alert">{error}</p>}
          {loading ? <div className="task-empty"><Loader2 size={20} className="task-spin"/> چاوەڕێبە...</div> :
            visibleTasks.length === 0 ? <div className="task-empty"><CalendarClock size={24}/><b>هێشتا ئەرکێک نییە</b><p>یەکەم ئەرک زیاد بکە بۆ دەستپێکردن.</p></div> :
            <div className="task-list">{visibleTasks.map(task => (
              <article className={"task-item " + (task.status === "done" ? "is-done" : "")} key={task.id}>
                <button type="button" className="task-check" onClick={() => void updateStatus(task)} aria-label="گۆڕینی دۆخ">
                  {task.status === "done" ? <Check size={17}/> : <Circle size={17}/>}
                </button>
                <div className="task-copy"><b>{task.title}</b>{task.description && <p>{task.description}</p>}
                  <small>{task.due_at ? "کاتی دیاریکراو: " + new Date(task.due_at).toLocaleString("ku-IQ") : "بەرواری دیارینەکراو"} · {statusLabels[task.status]}</small>
                </div>
                <button type="button" className="task-delete" onClick={() => void deleteTask(task)} aria-label="سڕینەوە"><Trash2 size={16}/></button>
              </article>
            ))}</div>
          }
        </div>
      )}
    </section>
  );
}
