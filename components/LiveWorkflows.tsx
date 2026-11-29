"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Globe, Coins, Share2, Video, RefreshCw, Send, FileVideo, Copy } from "lucide-react";

type MarketItem = { key: string; label: string; value: number | null; created_at: string | null; ok: boolean };
type MarketData = { provider: string; location: string; currency: string; note: string; checkedAt: string; results: MarketItem[] };

async function authHeaders() {
  if (!supabase) throw new Error("پەیوەندی Supabase ڕێکنەخراوە.");
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error("تکایە بچۆ ژوورەوە.");
  return { Authorization: `Bearer ${data.session.access_token}` };
}

export default function LiveWorkflows() {
  const [market, setMarket] = useState<MarketData | null>(null);
  const [marketBusy, setMarketBusy] = useState(false);
  const [location, setLocation] = useState("erbil");
  const [marketError, setMarketError] = useState("");
  const [news, setNews] = useState("");
  const [newsBusy, setNewsBusy] = useState(false);
  const [post, setPost] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(["telegram"]);
  const [socialBusy, setSocialBusy] = useState(false);
  const [socialResult, setSocialResult] = useState("");
  const [video, setVideo] = useState<File | null>(null);
  const [videoMode, setVideoMode] = useState("translation");
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoOutput, setVideoOutput] = useState("");
  const [videoError, setVideoError] = useState("");

  async function loadMarket() {
    setMarketBusy(true); setMarketError("");
    try {
      const headers = await authHeaders();
      const response = await fetch(`/api/market?location=${location}`, { headers, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "نرخی بازاڕ وەرنەگیرا.");
      setMarket(data);
    } catch (error) { setMarketError(error instanceof Error ? error.message : "هەڵەی بازاڕ."); }
    finally { setMarketBusy(false); }
  }

  async function loadNews() {
    setNewsBusy(true); setNews("");
    try {
      const headers = await authHeaders();
      const response = await fetch("/api/chat", {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: "news", message: "گرنگترین هەواڵەکانی ئەمڕۆ لە هەرێمی کوردستان، عێراق و جیهان بگەڕێ. تەنها هەواڵی نوێی پشتگیری کراو بە سەرچاوە و بەروار ڕاپۆرت بکە. هەر هەواڵێک بە لینکی سەرچاوەکەی بنووسە و ئەگەر سەرچاوەی پشتڕاستکراوە نییە ڕوونی بکەرەوە." })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "گەڕانی هەواڵ سەرکەوتوو نەبوو.");
      setNews(data.answer || "هیچ هەواڵێک نەدۆزرایەوە.");
    } catch (error) { setNews(error instanceof Error ? error.message : "هەڵەی هەواڵ."); }
    finally { setNewsBusy(false); }
  }

  async function publishSocial(event: React.FormEvent) {
    event.preventDefault(); setSocialBusy(true); setSocialResult("");
    try {
      const headers = await authHeaders();
      const response = await fetch("/api/social/publish", {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ text: post, platforms })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "بڵاوکردنەوە سەرکەوتوو نەبوو.");
      setSocialResult("داواکاریی بڵاوکردنەوە نێردرا. دۆخی هەر پلاتفۆرمێک لە وەڵامی خزمەتگوزاریی پەیوەستکراوەوە بپشکنە.");
    } catch (error) { setSocialResult(error instanceof Error ? error.message : "هەڵەی سۆشیال."); }
    finally { setSocialBusy(false); }
  }

  async function transcribeVideo(event: React.FormEvent) {
    event.preventDefault(); if (!video) return;
    setVideoBusy(true); setVideoOutput(""); setVideoError("");
    try {
      const headers = await authHeaders();
      const body = new FormData(); body.set("video", video); body.set("target", videoMode);
      const response = await fetch("/api/video/transcribe", { method: "POST", headers, body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "شیکردنەوەی ڤیدیۆ سەرکەوتوو نەبوو.");
      setVideoOutput(data.output || "");
    } catch (error) { setVideoError(error instanceof Error ? error.message : "هەڵەی ڤیدیۆ."); }
    finally { setVideoBusy(false); }
  }

  const togglePlatform = (value: string) => setPlatforms(current => current.includes(value) ? current.filter(x => x !== value) : [...current, value]);
  function downloadVideoOutput() {
    if (!videoOutput) return;
    const extension = videoMode === "translation" ? "srt" : "txt";
    const blob = new Blob([videoOutput], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "kurdish-video-subtitles." + extension; link.click();
    URL.revokeObjectURL(url);
  }
  const formatPrice = (value: number | null) => value === null ? "بەردەست نییە" : new Intl.NumberFormat("en-US").format(value) + " IQD";

  return (
    <section className="live-workflows content-section" id="market">
      <div className="section-heading"><div><span className="eyebrow">LIVE WORKSPACE</span><h3>ئامرازە زیندووەکان</h3></div><span className="muted">هەواڵ · بازاڕ · سۆشیال · ڤیدیۆ</span></div>
      <div className="live-tool-grid">
        <article className="live-tool-card">
          <div className="live-tool-title"><Globe/><div><b>هەواڵی زیندوو</b><small>گەڕانی وێب بە سەرچاوە</small></div></div>
          <p>هەواڵی نوێ لە هەرێم، عێراق و جیهان بە پشتگیری Google Search Grounding.</p>
          <button className="outline-button" onClick={loadNews} disabled={newsBusy}>{newsBusy ? "لە گەڕاندایە..." : <><RefreshCw size={15}/> نوێکردنەوەی هەواڵ</>}</button>
          {news && <div className="live-result">{news}</div>}
        </article>
        <article className="live-tool-card">
          <div className="live-tool-title"><Coins/><div><b>بازاڕ و زێڕ</b><small>Dinarlive · دیناری عێراقی</small></div></div>
          <div className="live-controls"><select value={location} onChange={e => setLocation(e.target.value)}><option value="erbil">هەولێر</option><option value="duhok">دهۆک</option><option value="sulaymaniah">سلێمانی</option><option value="kirkuk">کەرکووک</option><option value="baghdad">بەغدا</option></select><button className="outline-button" onClick={loadMarket} disabled={marketBusy}>{marketBusy ? "..." : "نرخەکان بهێنە"}</button></div>
          {marketError && <p className="tool-error">{marketError}</p>}
          {market && <><div className="market-results">{market.results.map(item => <div key={item.key}><span>{item.label}</span><b>{item.ok ? formatPrice(item.value) : "بەردەست نییە"}</b><small>{item.created_at || "کاتی سەرچاوە نییە"}</small></div>)}</div><small className="tool-foot">{market.note} · سەرچاوە: {market.provider}</small></>}
        </article>
        <article className="live-tool-card">
          <div className="live-tool-title"><Share2/><div><b>بەڕێوەبردنی سۆشیال</b><small>Telegram Bot API · Upload-Post</small></div></div>
          <form onSubmit={publishSocial}>
            <textarea value={post} onChange={e => setPost(e.target.value)} maxLength={4096} rows={4} placeholder="دەقی پۆستەکەت بنووسە..." required/>
            <div className="platform-list">{["telegram"].map(p => <label key={p}><input type="checkbox" checked={platforms.includes(p)} onChange={() => togglePlatform(p)}/>{p}</label>)}</div>
            <button className="outline-button" disabled={socialBusy || !post.trim() || platforms.length === 0}>{socialBusy ? "دەنێردرێت..." : <><Send size={15}/> بڵاوکردنەوە</>}</button>
          </form>
          {socialResult && <p className="tool-foot">{socialResult}</p>}
          <small className="tool-foot">بۆ ڕێگای خۆڕایی TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID پێویستە؛ Upload-Post هەروەها وەک ڕێگای جێگرەوە کار دەکات.</small>
        </article>
        <article className="live-tool-card" id="video">
          <div className="live-tool-title"><Video/><div><b>شیکردنەوەی ڤیدیۆ</b><small>Gemini Video Understanding</small></div></div>
          <form onSubmit={transcribeVideo}>
            <label className="video-picker"><FileVideo size={18}/><span>{video ? video.name : "ڤیدیۆ هەڵبژێرە (تا ٤MB)"}</span><input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,video/mpeg,video/3gpp" onChange={e => { const selected = e.target.files?.[0] || null; if (selected && selected.size > 4 * 1024 * 1024) { setVideo(null); setVideoError("قەبارەی ڤیدیۆ دەبێت لە ٤MB کەمتر بێت."); e.target.value = ""; return; } setVideo(selected); setVideoError(""); }}/></label>
            <select value={videoMode} onChange={e => setVideoMode(e.target.value)}><option value="translation">وەرگێڕان بۆ سۆرانی + SRT</option><option value="transcript">دەرهێنانی دەقی ئەسڵی</option></select>
            <button className="outline-button" disabled={videoBusy || !video}>{videoBusy ? "ڤیدیۆکە شیدەکرێتەوە..." : "دەستپێکردنی شیکردنەوە"}</button>
          </form>
          {videoError && <p className="tool-error">{videoError}</p>}
          {videoOutput && <div className="live-result"><div className="video-output-actions"><button type="button" className="copy-output" onClick={() => navigator.clipboard?.writeText(videoOutput)}><Copy size={14}/> کۆپی</button><button type="button" className="copy-output" onClick={downloadVideoOutput}>داگرتنی {videoMode === "translation" ? "SRT" : "TXT"}</button></div>{videoOutput}</div>}
          <small className="tool-foot">فۆرماتی MP4، WebM، MOV، AVI و 3GP · سنووری ٤MB بۆ هەر ڤیدیۆیەک.</small>
        </article>
      </div>
    </section>
  );
}
