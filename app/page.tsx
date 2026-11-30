"use client";

import { useEffect, useMemo, useState } from "react";
import { agentCatalog } from "@/lib/agents";
import LiveWorkflows from "@/components/LiveWorkflows";
import TaskManager from "@/components/TaskManager";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";
import {
  Activity, ArrowUpLeft, AudioLines, Bot, CalendarClock, ChevronLeft,
  CircleDollarSign, FileText, Globe2, Headphones, Lightbulb, MessageCircle,
  Mic, Newspaper, Play, Search, Send, Settings2, ShieldCheck, Share2,
  Sparkles, TrendingUp, UserRound, Video, Volume2, Wallet, Workflow, Crown, X, Zap
} from "lucide-react";

type Agent = { id: string; name: string; role: string; icon: typeof Bot; color: string; status: string; enabled: boolean };

type Conversation = { id: string; title: string; agent_id: string; updated_at: string; created_at: string };
type ChatMessage = { id?: string; role: "user" | "assistant"; content: string; agent_id: string; created_at?: string };

const initialAgents: Agent[] = [
  { id: "news", name: "هەواڵنامە", role: "هەواڵی کوردستان و جیهان", icon: Newspaper, color: "violet", status: "Google Search", enabled: true },
  { id: "gold", name: "شارەزای زێڕ و دراو", role: "نرخ و شیکردنەوەی بازاڕ", icon: CircleDollarSign, color: "gold", status: "Dinarlive", enabled: true },
  { id: "voice", name: "یاریدەدەری دەنگی", role: "قسەکردن بە سۆرانی", icon: AudioLines, color: "cyan", status: "دەنگی ناوخۆی مۆبایل", enabled: true },
  { id: "strategy", name: "ستراتیژی بازرگانی", role: "پلانی گەشە و داهات", icon: TrendingUp, color: "green", status: "ئامادە", enabled: true },
  { id: "marketing", name: "مارکێتینگ", role: "ناوەڕۆک و ڕیکلام", icon: Sparkles, color: "pink", status: "ئامادە", enabled: true },
  { id: "video", name: "وەرگێڕی ڤیدیۆ", role: "ژێرنووسی کوردی", icon: Video, color: "blue", status: "Gemini Video", enabled: true },
  { id: "ceo", name: "بەڕێوەبەری CEO", role: "ڕێکخستنی ئەرک و بڕیاردان", icon: Crown, color: "violet", status: "یاریدەدەری AI چالاک", enabled: true },
  { id: "research", name: "توێژەری زیرەک", role: "توێژینەوە و بەراوردی زانیاری", icon: Search, color: "blue", status: "یاریدەدەری AI چالاک", enabled: true },
  { id: "social", name: "بەڕێوەبەری سۆشیال", role: "پلانی پۆست و ناوەڕۆک", icon: Share2, color: "pink", status: "Telegram Bot API · خۆڕایی", enabled: true },
  { id: "automation", name: "ئۆتۆماتیککردنی ئەرک", role: "خشتە و بیرخستنەوە", icon: Workflow, color: "green", status: "یاریدەدەری AI چالاک", enabled: true },
  { id: "documents", name: "ستۆدیۆی بەڵگەنامە", role: "ڕاپۆرت و فایل و PDF", icon: FileText, color: "gold", status: "یاریدەدەری AI چالاک", enabled: true },
  { id: "personal", name: "یاریدەدەری کەسی", role: "یارمەتی و ڕێکخستنی کارەکان", icon: UserRound, color: "cyan", status: "یاریدەدەری AI چالاک", enabled: true }
];

const quickPrompts = ["پوختەیەک لە هەواڵە گرنگەکانی ئەمڕۆ بدە", "چۆن بزنسێکی بچووک دەست پێ بکەم؟", "پلانی مارکێتینگ بۆ پەیجێکی نوێ دابنێ"];

export default function Home() {
  const [agents, setAgents] = useState(initialAgents);
  const [user, setUser] = useState<User | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState("personal");
  const [agentsLoaded, setAgentsLoaded] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session) setConversationId(null);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let active = true;
    if (!supabase || !user) {
      setConversations([]);
      setConversationId(null);
      setChatMessages([]);
      return () => { active = false; };
    }
    setHistoryLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select("id,title,agent_id,updated_at,created_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(100);
      if (!active) return;
      if (!error) {
        const items = (data ?? []) as Conversation[];
        setConversations(items);
        if (items.length) {
          const latest = items[0];
          setConversationId(latest.id);
          const { data: messages } = await supabase
            .from("messages")
            .select("id,role,content,agent_id,created_at")
            .eq("conversation_id", latest.id)
            .eq("user_id", user.id)
            .order("created_at", { ascending: true })
            .limit(100);
          if (!active) return;
          const rows = (messages ?? []) as ChatMessage[];
          setChatMessages(rows);
          const lastAssistant = [...rows].reverse().find(item => item.role === "assistant");
          setAnswer(lastAssistant?.content ?? "");
          setSelectedAgent(latest.agent_id || "personal");
        } else {
          setConversationId(null);
          setChatMessages([]);
          setAnswer("");
        }
      }
      if (active) setHistoryLoading(false);
    })();
    return () => { active = false; };
  }, [user]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("kai-ultra-agents-v2");
      if (saved) {
        const parsed = JSON.parse(saved) as { id: string; enabled: boolean }[];
        setAgents(current => current.map(agent => ({ ...agent, enabled: parsed.find(item => item.id === agent.id)?.enabled ?? agent.enabled })));
      }
    } catch { /* Ignore invalid local preferences and keep defaults. */ }
    setAgentsLoaded(true);
  }, []);
  useEffect(() => {
    if (agentsLoaded) localStorage.setItem("kai-ultra-agents-v2", JSON.stringify(agents.map(({ id, enabled }) => ({ id, enabled }))));
  }, [agents, agentsLoaded]);
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [answerAgentName, setAnswerAgentName] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState("");
  const [serviceStatus, setServiceStatus] = useState<Record<string, boolean> | null>(null);
  const enabledCount = useMemo(() => agents.filter(a => a.enabled).length, [agents]);
  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("health check failed")))
      .then(data => { if (active) setServiceStatus(data.services ?? null); })
      .catch(() => { if (active) setServiceStatus(null); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!agentsLoaded) return;
    if (!agents.some(agent => agent.id === selectedAgent && agent.enabled)) {
      const fallback = agents.find(agent => agent.enabled);
      if (fallback) setSelectedAgent(fallback.id);
    }
  }, [agents, agentsLoaded, selectedAgent]);

  const activeAgent = agentCatalog.find(agent => agent.id === selectedAgent) ?? agentCatalog[11];

  async function handleAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || authBusy) return;
    setAuthBusy(true); setAuthNotice("");
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(), password: authPassword,
          options: { emailRedirectTo: window.location.origin }
        });
        if (error) throw error;
        if (data.session) setAuthNotice("هەژمارەکەت بە سەرکەوتوویی دروستکرا.");
        else setAuthNotice("هەژمارەکەت دروستکرا؛ تکایە ئیمەیڵەکەت بپشکنە بۆ پشتڕاستکردنەوە.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(), password: authPassword
        });
        if (error) throw error;
        setAuthNotice("بە سەرکەوتوویی چوویتە ژوورەوە.");
      }
    } catch (error) {
      setAuthNotice(error instanceof Error ? error.message : "چوونەژوورەوە سەرکەوتوو نەبوو.");
    } finally { setAuthBusy(false); }
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    setAuthNotice(error ? "چوونەدەرەوە سەرکەوتوو نەبوو." : "چوویتە دەرەوە.");
  }

  async function openConversation(item: Conversation) {
    if (!supabase || !user || historyLoading) return;
    setHistoryLoading(true);
    setNotice("");
    const { data, error } = await supabase
      .from("messages")
      .select("id,role,content,agent_id,created_at")
      .eq("conversation_id", item.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error) {
      setNotice("کردنەوەی گفتوگۆ سەرکەوتوو نەبوو: " + error.message);
    } else {
      const rows = (data ?? []) as ChatMessage[];
      setConversationId(item.id);
      setChatMessages(rows);
      setSelectedAgent(item.agent_id || "personal");
      setAnswer([...rows].reverse().find(row => row.role === "assistant")?.content ?? "");
      setAnswerAgentName(agentCatalog.find(agent => agent.id === item.agent_id)?.name ?? "");
      setMessage("");
    }
    setHistoryLoading(false);
  }

  function startNewConversation() {
    setConversationId(null);
    setChatMessages([]);
    setAnswer("");
    setAnswerAgentName("");
    setMessage("");
    setNotice("");
  }

  async function askAI(text = message) {
    if (!text.trim() || busy) return;
    setBusy(true); setAnswer(""); setAnswerAgentName(""); setNotice("");
    try {
      if (!supabase) throw new Error("پەیوەندی هەژمار ڕێکنەخراوە.");
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("بۆ بەکارهێنانی AI تکایە بچۆ ژوورەوە.");
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ message: text, agentId: selectedAgent })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "هەڵەیەک ڕوویدا");
      setAnswer(data.answer);
      setAnswerAgentName(data.agentName || "یاریدەدەری کەسی");
      if (supabase && user) {
        try {
          let activeId = conversationId;
          if (!activeId) {
            const { data: conversation, error: conversationError } = await supabase
              .from("conversations")
              .insert({ user_id: user.id, title: text.slice(0, 80), agent_id: selectedAgent })
              .select("id").single();
            if (conversationError) throw conversationError;
            activeId = conversation.id;
            setConversationId(activeId);
          }
          const { error: saveError } = await supabase.from("messages").insert([
            { conversation_id: activeId, user_id: user.id, role: "user", agent_id: selectedAgent, content: text },
            { conversation_id: activeId, user_id: user.id, role: "assistant", agent_id: selectedAgent, content: data.answer }
          ]);
          if (saveError) throw saveError;
          const now = new Date().toISOString();
          await supabase.from("conversations").update({ updated_at: now }).eq("id", activeId).eq("user_id", user.id);
          setChatMessages(current => [
            ...current,
            { role: "user", content: text, agent_id: selectedAgent, created_at: now },
            { role: "assistant", content: data.answer, agent_id: selectedAgent, created_at: now }
          ]);
          setConversations(current => {
            const existing = current.find(item => item.id === activeId);
            const next: Conversation = existing
              ? { ...existing, updated_at: now }
              : { id: activeId!, title: text.slice(0, 80), agent_id: selectedAgent, created_at: now, updated_at: now };
            return [next, ...current.filter(item => item.id !== activeId)];
          });
        } catch {
          setNotice("وەڵامی AI وەرگیرا، بەڵام پاشەکەوتکردنی مێژووی گفتوگۆ سەرکەوتوو نەبوو.");
        }
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "پەیوەندی سەرکەوتوو نەبوو");
    } finally { setBusy(false); }
  }

  async function speak(text: string) {
    if (!text.trim() || speaking) return;
    setSpeaking(true); setNotice("");
    let nativeError: Error | null = null;
    try {
      // Free device/browser speech is always attempted first.
      if ("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined") {
        try {
          await new Promise<void>((resolve, reject) => {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text.slice(0, 500));
            const voices = window.speechSynthesis.getVoices();
            const preferred = voices.find(voice => voice.lang.toLowerCase().startsWith("ku"))
              || voices.find(voice => voice.lang.toLowerCase() === "ar-iq")
              || voices.find(voice => voice.lang.toLowerCase().startsWith("fa"));
            if (preferred) utterance.voice = preferred;
            utterance.lang = preferred?.lang || "ku-IQ";
            utterance.onend = () => resolve();
            utterance.onerror = () => reject(new Error("دەنگی ناوخۆی مۆبایل نەیتوانی دەقەکە بخوێنێتەوە."));
            window.speechSynthesis.speak(utterance);
          });
          return;
        } catch (error) {
          nativeError = error instanceof Error ? error : new Error("دەنگی ناوخۆی بەردەست نییە.");
        }
      }

      // Optional hosted TTS is used only when configured and native speech is unavailable.
      if (serviceStatus?.kurdishTts && supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error("تکایە بچۆ ژوورەوە.");
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ text: text.slice(0, 500) })
        });
        if (!response.ok) throw new Error("خزمەتگوزاریی دەنگ بەردەست نییە.");
        const audioUrl = URL.createObjectURL(await response.blob());
        try {
          const audio = new Audio(audioUrl);
          await new Promise<void>((resolve, reject) => {
            audio.onended = () => resolve();
            audio.onerror = () => reject(new Error("فایلی دەنگ نەخوێندرایەوە."));
            audio.play().catch(reject);
          });
        } finally {
          URL.revokeObjectURL(audioUrl);
        }
        return;
      }

      throw nativeError || new Error("ئەم وێبگەڕە پشتگیریی خوێندنەوەی دەنگ ناکات. Chrome یان وێبگەڕێکی نوێتر تاقی بکەرەوە.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "هەڵەی دەنگ.");
    } finally {
      setSpeaking(false);
    }
  }

  function toggleAgent(id: string) {
    const target = agents.find(agent => agent.id === id);
    if (!target) return;
    const willDisable = target.enabled;
    if (willDisable && selectedAgent === id) {
      const fallback = agents.find(agent => agent.id !== id && agent.enabled);
      if (fallback) setSelectedAgent(fallback.id);
    }
    setAgents(current => current.map(agent => agent.id === id ? { ...agent, enabled: !agent.enabled } : agent));
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Sparkles size={21}/></div><div><b>KAI <span>ULTRA</span></b><small>ئۆفیسی زیرەکی دەستکرد</small></div></div>
        <div className="side-label">سەرەکی</div>
        <a className="nav-item active"><Activity size={18}/> داشبۆرد</a>
        <a className="nav-item" href="#agents"><Bot size={18}/> ئەجێنتەکان</a>
        <a className="nav-item" href="#assistant"><MessageCircle size={18}/> گفتوگۆی AI</a>
        <a className="nav-item" href="#voice"><Headphones size={18}/> دەنگی کوردی</a>
        <div className="side-label">ئامرازەکان</div>
        <a className="nav-item" href="#market"><Wallet size={18}/> زێڕ و دراو</a>
        <a className="nav-item" href="#ideas"><Lightbulb size={18}/> بیرۆکە و ستراتیژی</a>
        <a className="nav-item" href="#video"><Video size={18}/> وەرگێڕی ڤیدیۆ</a>
        <div className="sidebar-bottom"><div className="secure"><ShieldCheck size={17}/><span>پاراستنی کلیلەکان<br/><small>تەنها لە سێرڤەر</small></span></div><div className="version">نسخەی پەرەپێدان · 0.2.0</div></div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div><span className="eyebrow">KURDISH AI WORKSPACE</span><h1>بەخێربێیت بۆ ئۆفیسی زیرەک</h1><p>هەموو ئەرکەکانت لە یەک شوێنەوە بەڕێوەببە.</p></div><div className="top-actions"><span className="live-pill"><i/> {serviceStatus ? (serviceStatus.gemini ? "کلیلی Gemini دانراوە" : "پێویستی بە ڕێکخستن") : "پشکنین..."}</span><button className="icon-button" aria-label="ڕێکخستن"><Settings2 size={19}/></button><div className="avatar">K</div></div></header>

        <section className="account-panel">
          <div className="account-heading">
            <div><span className="eyebrow">SECURE ACCOUNT</span><b>هەژماری تایبەتی ئۆفیس</b><small>{user ? user.email : "بچۆ ژوورەوە بۆ پاشەکەوتکردنی گفتوگۆ و بەکارهێنان لە ئامێرە جیاوازەکان."}</small></div>
            {user ? <button type="button" className="account-action" onClick={signOut}>چوونەدەرەوە</button> : null}
          </div>
          {!user && isSupabaseConfigured && <form className="account-form" onSubmit={handleAuth}>
            <input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="ئیمەیڵ" autoComplete="email" required />
            <input type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="وشەی نهێنی (لانیکەم ٦ پیت)" minLength={6} autoComplete={authMode === "signup" ? "new-password" : "current-password"} required />
            <button type="submit" disabled={authBusy}>{authBusy ? "چاوەڕێبە..." : authMode === "signup" ? "دروستکردنی هەژمار" : "چوونەژوورەوە"}</button>
            <button type="button" className="account-mode" onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthNotice(""); }}>{authMode === "signin" ? "هەژمارت نییە؟ دروستی بکە" : "هەژمارت هەیە؟ بچۆ ژوورەوە"}</button>
          </form>}
          {!isSupabaseConfigured && <small>پەیوەندی Supabase هێشتا ڕێکنەخراوە.</small>}
          {authNotice && <p className="account-notice" role="status">{authNotice}</p>}
          {user && <p className="account-notice">گفتوگۆکانت بە شێوەی پارێزراو لە هەژمارەکەت پاشەکەوت دەکرێن.</p>}
        </section>

        <section className="hero">
          <div className="hero-copy"><div className="hero-tag"><Zap size={14}/> YOUR AI TEAM, IN SORANI</div><h2>کارەکانت زیرەکتر<br/><em>بەڕێوەببە.</em></h2><p>یاریدەدەری تایبەت بۆ هەواڵ، بازرگانی، دەنگ و داهێنان — بە زمانی خۆت.</p><a href="#assistant" className="primary-link">دەستپێکردنی گفتوگۆ <ArrowUpLeft size={17}/></a></div>
          <div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="core"><Sparkles size={42}/></div><div className="float-chip chip-a"><Newspaper size={16}/> هەواڵ</div><div className="float-chip chip-b"><AudioLines size={16}/> دەنگی سۆرانی</div><div className="float-chip chip-c"><TrendingUp size={16}/> ستراتیژی</div></div>
        </section>

        <div className="section-heading"><div><span className="eyebrow">OVERVIEW</span><h3>بارودۆخی ئۆفیس</h3></div><span className="muted">هەژمارکردنی ئەجێنتەکان لەسەر ئەم ئامێرە پارێزراوە</span></div>
        <div className="stats-grid">
          <div className="stat-card"><div className="stat-icon purple"><Bot size={19}/></div><span>ئەجێنتی چالاک</span><strong>{enabledCount}<small> / {agents.length}</small></strong><div className="stat-foot">کۆنترۆڵی لە بەشی ئەجێنتەکان</div></div>
          <div className="stat-card"><div className="stat-icon teal"><AudioLines size={19}/></div><span>یاریدەدەری دەنگ</span><strong className="word-stat">KurdishTTS</strong><div className="stat-foot">ئامادەیە بۆ خوێندنەوەی وەڵامەکان</div></div>
          <div className="stat-card"><div className="stat-icon amber"><Globe2 size={19}/></div><span>سەرچاوەی هەواڵ</span><strong className="word-stat">Google Search</strong><div className="stat-foot">هەواڵی سەرچاوەدار</div></div>
          <div className="stat-card"><div className="stat-icon green"><CalendarClock size={19}/></div><span>خشتەی کار</span><strong className="word-stat">پلانی داهاتوو</strong><div className="stat-foot">پاش زیادکردنی داتابەیس</div></div>
        </div>

        <section className="integration-strip" aria-label="بارودۆخی پەیوەندییەکان">
          <div className="integration-heading"><span className="eyebrow">INTEGRATION STATUS</span><b>بارودۆخی پەیوەندییەکان</b></div>
          <div className="integration-items">
            {[{ key: "gemini", label: "Gemini AI" }, { key: "kurdishTts", label: "KurdishTTS" }, { key: "supabase", label: "Supabase" }, { key: "newsFeed", label: "هەواڵ" }, { key: "marketFeed", label: "بازاڕ" }, { key: "socialOAuth", label: "سۆشیال" }, { key: "videoTranscription", label: "ڤیدیۆ" }].map(item => {
              const ready = serviceStatus?.[item.key] === true;
              return <div className={`connection-pill ${ready ? "ready" : ""}`} key={item.key}><i /> <span>{item.label}</span><small>{serviceStatus ? (ready ? "ئامادە" : "پەیوەست نییە") : "پشکنین..."}</small></div>;
            })}
          </div>
        </section>

        <section id="agents" className="content-section"><div className="section-heading"><div><span className="eyebrow">SPECIALIZED AI TEAM</span><h3>ئەجێنتە زیرەکەکان</h3></div><span className="count-pill">{enabledCount} چالاک</span></div><div className="agents-grid">{agents.map(agent => { const Icon = agent.icon; return <article className={`agent-card ${selectedAgent === agent.id ? "selected" : ""}`} key={agent.id}><div className="agent-top"><div className={`agent-icon ${agent.color}`}><Icon size={21}/></div><button className={`switch ${agent.enabled ? "on" : ""}`} onClick={event => { event.stopPropagation(); toggleAgent(agent.id); }} aria-label={agent.enabled ? "ناچالاککردن" : "چالاککردن"}><i/></button></div><h4>{agent.name}</h4><p>{agent.role}</p><div className="agent-bottom"><span className={agent.enabled ? "status-ready" : "status-off"}><i/>{agent.status}</span><button type="button" className="agent-select" onClick={() => setSelectedAgent(agent.id)}>{selectedAgent === agent.id ? "ئێستا هەڵبژێردراوە" : "هەڵبژێرە"}<ChevronLeft size={14}/></button></div></article>; })}</div></section>

        <section id="assistant" className="content-section assistant-section">
          <div className="section-heading">
            <div><span className="eyebrow">ASK YOUR OFFICE</span><h3>گفتوگۆ لەگەڵ ئۆفیس</h3></div>
            <span className="ai-chip"><Sparkles size={13}/> Gemini API</span>
          </div>
          <div className="chat-panel">
            <div className="history-layout">
              {user ? (
                <aside className="history-sidebar">
                  <div className="history-title">
                    <b>مێژووی گفتوگۆ</b>
                    <button type="button" onClick={startNewConversation}>+ گفتوگۆی نوێ</button>
                  </div>
                  {historyLoading ? <small className="history-empty">چاوەڕێبە...</small> : null}
                  {!historyLoading && conversations.length === 0 ? <small className="history-empty">هێشتا گفتوگۆیەک نییە.</small> : null}
                  {!historyLoading && conversations.length > 0 ? (
                    <div className="history-list">
                      {conversations.map(item => (
                        <button type="button" key={item.id} className={conversationId === item.id ? "history-item active" : "history-item"} onClick={() => void openConversation(item)}>
                          <b>{item.title || "گفتوگۆی نوێ"}</b>
                          <small>{new Date(item.updated_at).toLocaleString("ku-IQ", { dateStyle: "short", timeStyle: "short" })}</small>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </aside>
              ) : (
                <aside className="history-sidebar"><small className="history-empty">بۆ مێژووی تایبەت بچۆ ژوورەوە.</small></aside>
              )}
              <div className="chat-workspace">
                <div className="chat-welcome">
                  <div className="chat-orb"><Bot size={25}/></div>
                  <div><b>سڵاو! چ دەتوانم بۆت بکەم؟</b><p>پرسیارەکەت بنووسە؛ ئەجێنتی ئێستا: {activeAgent.name}.</p></div>
                </div>
                {chatMessages.length > 0 ? (
                  <div className="chat-transcript">
                    {chatMessages.map((item, index) => (
                      <article key={item.id || index} className={`chat-bubble ${item.role}`}>
                        <small>{item.role === "user" ? "تۆ" : (agentCatalog.find(agent => agent.id === item.agent_id)?.name || "AI")}</small>
                        <p>{item.content}</p>
                      </article>
                    ))}
                  </div>
                ) : null}
                <div className="prompt-row">
                  {quickPrompts.map(prompt => <button key={prompt} onClick={() => { setMessage(prompt); askAI(prompt); }}>{prompt}<ArrowUpLeft size={13}/></button>)}
                </div>
                <form className="chat-input" onSubmit={e => { e.preventDefault(); askAI(); }}>
                  <input value={message} onChange={e => setMessage(e.target.value)} placeholder="پرسیارەکەت لێرە بنووسە..." aria-label="پرسیار"/>
                  <button disabled={busy || !message.trim()} aria-label="ناردن">{busy ? <span className="spinner"/> : <Send size={18}/>}</button>
                </form>
                {notice ? <div className="notice"><X size={15}/>{notice}</div> : null}
                {answer ? (
                  <div className="answer-box">
                    <div className="answer-head">
                      <span><Sparkles size={15}/> وەڵامی {answerAgentName || activeAgent.name}</span>
                      <button onClick={() => speak(answer)} disabled={speaking}><Volume2 size={16}/>{speaking ? "دەنگ دروست دەکرێت..." : "بیخوێنەوە"}</button>
                    </div>
                    <p>{answer}</p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <div className="two-column"><section id="voice" className="feature-card voice-card"><div className="feature-icon"><Mic size={20}/></div><span className="eyebrow">KURDISH VOICE</span><h3>بە دەنگ قسە بکە</h3><p>وەڵامەکانی ئۆفیس بە دەنگی ناوخۆی مۆبایل گوێ لێ بگرە؛ بەردەستبوونی دەنگی سۆرانی بە ئامێرەکەتەوە پەیوەستە.</p><button className="outline-button" onClick={() => speak("سڵاو، بەخێربێیت بۆ ئۆفیسی زیرەکی کوردی. چ خزمەتێکت پێشکەش بکەم؟")}><Play size={15}/> تاقیکردنەوەی دەنگ</button></section>
          <section className="feature-card market-card"><div className="feature-icon gold-icon"><TrendingUp size={20}/></div><span className="eyebrow">MARKET INTELLIGENCE</span><h3>زێڕ، دۆلار و دراو</h3><p>نرخە ڕاستەوخۆکان لە بەشی ئامرازە زیندووەکان ببینە.</p><a className="coming-label" href="#market">کردنەوەی بازاڕ <ArrowUpLeft size={13}/></a></section></div>

        <TaskManager />
        <LiveWorkflows />
        <section id="ideas" className="content-section idea-strip"><div className="idea-icon"><Lightbulb size={22}/></div><div><span className="eyebrow">NEXT STEP</span><h3>بیرۆکەیەک لە بیرت نەچێت</h3><p>ئەجێنتی بازرگانی دەتوانێت پلانی هەفتانە و بیرۆکەی نوێ بۆ پڕۆژەکانت ئامادە بکات.</p></div><a href="#assistant"><ArrowUpLeft size={18}/></a></section>
        
        <footer>© 2026 Kurdish AI Office ULTRA <span>دروستکراوە بە خۆشەویستی بۆ زمانی کوردی</span></footer>
        <nav className="mobile-nav" aria-label="ناوەڕۆکی سەرەکی">
          <a href="#" aria-label="سەرەتا"><Activity size={19}/><span>سەرەتا</span></a>
          <a href="#agents" aria-label="ئەجێنتەکان"><Bot size={19}/><span>ئەجێنت</span></a>
          <a href="#assistant" aria-label="گفتوگۆ"><MessageCircle size={19}/><span>گفتوگۆ</span></a>
          <a href="#market" aria-label="بازاڕ"><Wallet size={19}/><span>بازاڕ</span></a>
          <a href="#video" aria-label="ئامرازەکان"><Workflow size={19}/><span>ئامراز</span></a>
        </nav>
      </section>
    </main>
  );
}
