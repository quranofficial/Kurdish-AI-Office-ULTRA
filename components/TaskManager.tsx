"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, Circle, Loader2, Plus, RefreshCw, Trash2, History, Send, Clock3, AlertCircle } from "lucide-react";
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

type AutomationJob = {
  id: string;
  title: string;
  content: string;
  status: string;
  publish_mode: "auto" | "approval";
  scheduled_at: string;
  sent_at: string | null;
  last_error: string | null;
};

const statusLabels: Record<Task["status"], string> = {
  todo: "چاوەڕێ",
  in_progress: "لە ئەنجامداندا",
  done: "تەواوبوو",
  cancelled: "هەڵوەشێنراوە"
};

const jobStatusLabels: Record<string, string> = {
  awaiting_approval: "چاوەڕوانی پەسەندکردن",
  scheduled: "خشتەکراو",
  processing: "لە جێبەجێکردندایە",
  sent: "نێردرا",
  failed: "شکستی هێنا",
  cancelled: "هەڵوەشێنراوە"
};

const dateLabel = (value: string | null) =>
  value ? new Date(value).toLocaleString("ku-IQ", { dateStyle: "medium", timeStyle: "short" }) : "کات دیاری نەکراوە";

export default function TaskManager() {
  const [user, setUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [filter, setFilter] = useState<"all" | Task["status"]>("all");
  const [jobFilter, setJobFilter] = useState<"all" | "active" | "sent" | "failed">("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [jobError, setJobError] = useState("");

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
      setJobs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setJobError("");

    const { data, error: queryError } = await supabase
      .from("tasks")
      .select("id,title,description,status,due_at,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (queryError) setError("هێنانی ئەرکەکان سەرکەوتوو نەبوو: " + queryError.message);
    else setTasks((data ?? []) as Task[]);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("تکایە دووبارە بچۆ ژوورەوە.");
      const response = await fetch("/api/automation/jobs", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "هێنانی مێژووی فەرمانەکان سەرکەوتوو نەبوو.");
      setJobs(Array.isArray(result.jobs) ? result.jobs as AutomationJob[] : []);
    } catch (jobLoadError) {
      setJobError(jobLoadError instanceof Error ? jobLoadError.message : "هێنانی مێژووی فەرمانەکان سەرکەوتوو نەبوو.");
    }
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
    if (!supabase || !user) return;
    const nextStatus: Task["status"] = task.status === "done" ? "todo" : "done";
    const { error: updateError } = await supabase
      .from("tasks")
      .update({ status: nextStatus })
      .eq("id", task.id)
      .eq("user_id", user.id);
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
  const visibleJobs = useMemo(() => jobs.filter(job => {
    if (jobFilter === "active") return ["awaiting_approval", "scheduled", "processing"].includes(job.status);
    if (jobFilter === "sent") return job.status === "sent";
    if (jobFilter === "failed") return job.status === "failed";
    return true;
  }), [jobs, jobFilter]);

  const doneCount = tasks.filter(task => task.status === "done").length + jobs.filter(job => job.status === "sent").length;
  const remainingCount = tasks.filter(task => ["todo", "in_progress"].includes(task.status)).length
    + jobs.filter(job => ["awaiting_approval", "scheduled", "processing"].includes(job.status)).length;
  const totalCount = tasks.length + jobs.length;
  const failedCount = jobs.filter(job => job.status === "failed").length;
  const completion = totalCount ? Math.round(doneCount / totalCount * 100) : 0;

  return (
    <section id="tasks" className="content-section task-section">
      <div className="section-heading">
        <div><span className="eyebrow">AI TASK CENTER</span><h3>ناوەندی بەڕێوەبردنی ئەرکەکان</h3></div>
        <span className="count-pill">{doneCount} / {totalCount} تەواوبوو</span>
      </div>
      {!user ? (
        <div className="task-empty"><CalendarClock size={25}/><b>بۆ بەڕێوەبردنی ئەرکەکان بچۆ ژوورەوە</b><p>فەرمانەکانی AI و ئەرکە کەسییەکانت لە هەژماری Supabase ـەکەتدا پاشەکەوت دەکرێن.</p></div>
      ) : (
        <div className="task-panel">
          <div className="task-center-stats">
            <div><span>کۆی ئەرکەکان</span><b>{totalCount}</b></div>
            <div><span>تەواوبوو</span><b className="task-stat-done">{doneCount}</b></div>
            <div><span>ماوە</span><b className="task-stat-pending">{remainingCount}</b></div>
            <div><span>شکستخواردوو</span><b className="task-stat-failed">{failedCount}</b></div>
          </div>
          <div className="task-progress-track"><div style={{ width: `${completion}%` }}/></div>
          <div className="task-progress-label"><span>ڕێژەی تەواوبوون</span><b>{completion}%</b></div>

          <div className="task-subheading"><div><CalendarClock size={17}/><b>ئەرکە کەسییەکان</b></div><small>ئەرک زیاد بکە و دۆخیان بگۆڕە</small></div>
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
            visibleTasks.length === 0 ? <div className="task-empty"><CalendarClock size={24}/><b>هێشتا ئەرکێکی کەسی نییە</b><p>یەکەم ئەرک زیاد بکە بۆ دەستپێکردن.</p></div> :
            <div className="task-list">{visibleTasks.map(task => (
              <article className={"task-item " + (task.status === "done" ? "is-done" : "")} key={task.id}>
                <button type="button" className="task-check" onClick={() => void updateStatus(task)} aria-label="گۆڕینی دۆخ">
                  {task.status === "done" ? <Check size={17}/> : <Circle size={17}/>}
                </button>
                <div className="task-copy"><b>{task.title}</b>{task.description && <p>{task.description}</p>}
                  <small>{task.due_at ? "کاتی دیاریکراو: " + dateLabel(task.due_at) : "بەرواری دیارینەکراو"} · {statusLabels[task.status]}</small>
                </div>
                <button type="button" className="task-delete" onClick={() => void deleteTask(task)} aria-label="سڕینەوە"><Trash2 size={16}/></button>
              </article>
            ))}</div>
          }

          <div className="task-subheading automation-history-heading"><div><History size={17}/><b>مێژووی فەرمانەکانی AI</b></div><small>فەرمانەکانی تێلەگرام و خشتەکراوەکان</small></div>
          <div className="task-toolbar">
            <div className="task-filters">
              {([{ value: "all", label: "هەموو" }, { value: "active", label: "چالاک و ماوە" }, { value: "sent", label: "نێردراوەکان" }, { value: "failed", label: "شکستخواردووەکان" }] as const).map(item => (
                <button key={item.value} type="button" className={jobFilter === item.value ? "active" : ""} onClick={() => setJobFilter(item.value)}>{item.label}</button>
              ))}
            </div>
          </div>
          {jobError && <p className="task-error" role="alert">{jobError}</p>}
          {loading ? <div className="task-empty"><Loader2 size={20} className="task-spin"/> مێژوو بار دەکرێت...</div> :
            visibleJobs.length === 0 ? <div className="task-empty"><History size={23}/><b>هیچ فەرمانێکی تۆمارکراو نییە</b><p>کاتێک فەرمانێک بە AI بدەیت، لێرەدا دەرکەوێت.</p></div> :
            <div className="task-list">{visibleJobs.map(job => {
              const isSent = job.status === "sent";
              const isFailed = job.status === "failed";
              const isActive = ["awaiting_approval", "scheduled", "processing"].includes(job.status);
              return <article className={"task-item automation-job " + (isSent ? "is-done" : "")} key={job.id}>
                <div className={"automation-job-icon " + (isSent ? "sent" : isFailed ? "failed" : "pending")}>
                  {isSent ? <Check size={17}/> : isFailed ? <AlertCircle size={17}/> : isActive ? <Clock3 size={17}/> : <Send size={17}/>}
                </div>
                <div className="task-copy">
                  <b>{job.title || "فەرمانی AI"}</b>
                  {job.content && <p>{job.content.length > 220 ? job.content.slice(0, 220) + "…" : job.content}</p>}
                  <small>کاتی خشتە: {dateLabel(job.scheduled_at)}{job.sent_at ? " · نێردرا: " + dateLabel(job.sent_at) : ""}</small>
                  {job.last_error && <small className="automation-job-error">هۆکاری هەڵە: {job.last_error}</small>}
                </div>
                <span className={"automation-job-status " + (isSent ? "sent" : isFailed ? "failed" : "pending")}>{jobStatusLabels[job.status] || job.status}</span>
              </article>;
            })}</div>
          }
          <p className="task-history-note">ئەرکەکان و مێژووی فەرمانەکان بە هەژماری تایبەتی تۆ پاشەکەوت دەکرێن؛ تا ١٠٠ تۆماری نوێترین فەرمان پیشان دەدرێت.</p>
        </div>
      )}
    </section>
  );
}
