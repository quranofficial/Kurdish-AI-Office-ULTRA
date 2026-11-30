"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, Copy, Search, Send } from "lucide-react";

type Command = { category: string; title: string; prompt: string; agent: string; mode?: string };

const commands: Command[] = [
  { category: "CEO و بەڕێوەبردن", title: "پلانی گەشەی ئۆفیس", prompt: "پلانێکی تەواو بۆ گەشەی Kurdish AI Office ULTRA دابڕێژە؛ ئامانج، هەنگاو، کات و پێوانەی سەرکەوتن دیاری بکە.", agent: "CEO" },
  { category: "CEO و بەڕێوەبردن", title: "ڕیزبەندی ئەرکەکان", prompt: "ئەم ئەرکانەم بە پێی گرنگی و پەلە ڕیزبەندی بکە و بۆ هەر یەک کات و هەنگاو دیاری بکە.", agent: "CEO" },
  { category: "CEO و بەڕێوەبردن", title: "ڕاپۆرتی هەفتانە", prompt: "قالبێکی ڕاپۆرتی هەفتانەی ئۆفیس ئامادە بکە کە ئەنجام، کێشە و پلانی هەفتەی داهاتوو بگرێتەوە.", agent: "CEO" },
  { category: "CEO و بەڕێوەبردن", title: "پێداچوونەوەی پڕۆژە", prompt: "پڕۆژەکەم لە ڕووی ئامانج، تێچوو، مەترسی و پێوانەی سەرکەوتنەوە هەڵبسەنگێنە.", agent: "CEO" },
  { category: "هەواڵ و توێژینەوە", title: "هەواڵی کوردستان", prompt: "نوێترین هەواڵە گرنگەکانی کوردستان بدۆزەوە و بە سەرچاوە و بەروار پوختەیان بکەرەوە.", agent: "هەواڵنامە" },
  { category: "هەواڵ و توێژینەوە", title: "هەواڵی جیهان", prompt: "نوێترین هەواڵە گرنگەکانی جیهان بە سەرچاوەی باوەڕپێکراو کۆبکەرەوە و پوختەیان بکەرەوە.", agent: "هەواڵنامە" },
  { category: "هەواڵ و توێژینەوە", title: "هەواڵی تەکنەلۆژیا", prompt: "نوێترین هەواڵ و پێشکەوتنەکانی تەکنەلۆژیا و AI بدۆزەوە و گرنگییان ڕوون بکەرەوە.", agent: "هەواڵنامە" },
  { category: "هەواڵ و توێژینەوە", title: "پشتڕاستکردنەوەی هەواڵ", prompt: "ئەم هەواڵە بە سەرچاوەی سەربەخۆ پشتڕاست بکەرەوە و ڕاستی لە گومان جیا بکەرەوە: [لینک یان دەق].", agent: "توێژەر" },
  { category: "بازاڕ و دارایی", title: "شیکردنەوەی زێڕ", prompt: "دۆخی بازاڕی زێڕ و هۆکارەکانی گۆڕانی نرخ شیکار بکە؛ سەرچاوە و بەروار بنووسە.", agent: "زێڕ و دراو" },
  { category: "بازاڕ و دارایی", title: "بەراوردی دراو", prompt: "گۆڕانی نرخی دۆلار، یۆرۆ و لیرەی تورکی بە سەرچاوە و بەروار بەراورد بکە.", agent: "زێڕ و دراو" },
  { category: "بازاڕ و دارایی", title: "هۆکارەکانی نرخی زێڕ", prompt: "هۆکارە جیهانی و ناوخۆییەکانی کاریگەری لەسەر نرخی زێڕ ڕوون بکەرەوە.", agent: "زێڕ و دراو" },
  { category: "بازاڕ و دارایی", title: "ڕاپۆرتی بازاڕ", prompt: "ڕاپۆرتێکی کورت لە دۆخی بازاڕی زێڕ و دراو ئامادە بکە و سنووری دڵنیاییی زانیارییەکان دیاری بکە.", agent: "زێڕ و دراو" },
  { category: "مارکێتینگ و سۆشیال", title: "پۆستی سۆشیال", prompt: "پۆستێکی کاریگەر و ڕاکێشەر بۆ سۆشیال میدیا لەسەر [بابەت] بنووسە، لەگەڵ سەردێڕ و بانگەوازی کردار.", agent: "مارکێتینگ" },
  { category: "مارکێتینگ و سۆشیال", title: "کاپشنی Instagram", prompt: "٥ کاپشنی کورت و جوان بە کوردیی سۆرانی بۆ Instagram لەسەر [بابەت] ئامادە بکە.", agent: "مارکێتینگ" },
  { category: "مارکێتینگ و سۆشیال", title: "پلانی ٧ ڕۆژە", prompt: "پلانی ناوەڕۆکی ٧ ڕۆژە بۆ پەیجەکەم دابنێ؛ بابەت، جۆری پۆست و کاتی پێشنیارکراو دیاری بکە.", agent: "مارکێتینگ" },
  { category: "مارکێتینگ و سۆشیال", title: "کەمپەینی ڕیکلام", prompt: "کەمپەینێکی مارکێتینگ بۆ [بەرهەم/خزمەتگوزاری] دابنێ؛ کەسی ئامانج، پەیام و پێوانەی ئەنجام دیاری بکە.", agent: "مارکێتینگ" },
  { category: "مارکێتینگ و سۆشیال", title: "بیرۆکەی ڤیدیۆی کورت", prompt: "١٠ بیرۆکەی ڤیدیۆی کورت بۆ زیادکردنی بینەر و بەشداربووانی پەیجەکەم پێشنیار بکە.", agent: "مارکێتینگ" },
  { category: "Telegram و خشتەکردن", title: "ناردنی ڕاستەوخۆ", prompt: "پۆستێکی سۆرانی لەسەر [بابەت] دروست بکە و ڕاستەوخۆ ئێستا بۆ Telegram بنێرە؛ چاوەڕوانی خشتە مەکە.", agent: "AI Command Center", mode: "ڕاستەوخۆ" },
  { category: "Telegram و خشتەکردن", title: "خشتەکردن بۆ ١٠ خولەک", prompt: "پۆستێکی سۆرانی لەسەر [بابەت] دروست بکە و ١٠ خولەکی تر بە کاتی عێراق بۆ Telegram بنێرە.", agent: "AI Command Center", mode: "خشتەکراو" },
  { category: "Telegram و خشتەکردن", title: "خشتەکردن بۆ سبەی", prompt: "پۆستێکی سۆرانی لەسەر [بابەت] دروست بکە و سبەی کاتژمێر ٩:٠٠ی بەیانی بە کاتی عێراق بۆ Telegram بنێرە.", agent: "AI Command Center", mode: "خشتەکراو" },
  { category: "Telegram و خشتەکردن", title: "خشتەکردن بە کاتی دیاریکراو", prompt: "پۆستێکی سۆرانی لەسەر [بابەت] دروست بکە و لە [بەروار] کاتژمێر [کات] بە کاتی عێراق بۆ Telegram بنێرە.", agent: "AI Command Center", mode: "خشتەکراو" },
  { category: "Telegram و خشتەکردن", title: "پەسەندکردن پێش ناردن", prompt: "پۆستێکی سۆرانی لەسەر [بابەت] دروست بکە؛ پێش ناردنی بۆ Telegram پەسەندی من وەربگرە.", agent: "AI Command Center", mode: "پەسەندکردن" },
  { category: "Telegram و خشتەکردن", title: "ڕاپۆرتی ڕۆژانە", prompt: "ڕاپۆرتێکی ڕۆژانەی کورت لەسەر [بابەت] ئامادە بکە و بۆ Telegram خشتەی بکە بۆ کاتژمێر ٩ی بەیانی بە کاتی عێراق.", agent: "AI Command Center", mode: "خشتەکراو" },
  { category: "توێژینەوە", title: "توێژینەوەی AI", prompt: "توێژینەوەیەکی ڕێکخراو لەسەر پێشکەوتنی نوێی زیرەکی دەستکرد بکە و سەرچاوەکان بنووسە.", agent: "توێژەر" },
  { category: "توێژینەوە", title: "بەراوردی کۆمپانیا", prompt: "دوو کۆمپانیای [ناوەکان] لە ڕووی خزمەتگوزاری، نرخ، بەهێزی و لاوازی بەراورد بکە.", agent: "توێژەر" },
  { category: "توێژینەوە", title: "هەڵسەنگاندنی بیرۆکە", prompt: "بیرۆکەی [بیرۆکە] لە ڕووی سوود، زیان، مەترسی و توانای جێبەجێکردن هەڵبسەنگێنە.", agent: "توێژەر" },
  { category: "توێژینەوە", title: "ڕاپۆرتی بەڵگەدار", prompt: "ڕاپۆرتێکی توێژینەوەیی لەسەر [بابەت] بنووسە و هەر بانگەشەیەک بە سەرچاوە پشتگیری بکە.", agent: "توێژەر" },
  { category: "ڤیدیۆ و وەرگێڕان", title: "Transcript", prompt: "ئەم ڤیدیۆیە شیکار بکە و قسەکان بە زمانی ئەسڵی بە شێوەی transcript دەربهێنە.", agent: "وەرگێڕی ڤیدیۆ" },
  { category: "ڤیدیۆ و وەرگێڕان", title: "وەرگێڕانی ژێرنووس", prompt: "ئەم دەقە یان SRT ـە بۆ کوردیی سۆرانی وەربگێڕە و timestamp ـەکان بە تەواوی بپارێزە: [دەق].", agent: "وەرگێڕی ڤیدیۆ" },
  { category: "ڤیدیۆ و وەرگێڕان", title: "پاککردنەوەی SRT", prompt: "ئەم فایلەی SRT لە ڕووی نووسین و کاتەکان ڕێکبخە، بەبێ گۆڕینی مانای قسەکان: [SRT].", agent: "وەرگێڕی ڤیدیۆ" },
  { category: "ڤیدیۆ و وەرگێڕان", title: "وەرگێڕانی ڤیدیۆ بۆ سۆرانی", prompt: "قسەکانی ئەم ڤیدیۆیە دەربهێنە، بە کوردیی سۆرانی وەریبگێڕە و بە فۆرماتی SRT ئامادەی بکە.", agent: "وەرگێڕی ڤیدیۆ" },
  { category: "دەنگ", title: "ئامادەکردنی دەق بۆ دەنگ", prompt: "ئەم دەقە بە شێوەیەکی سروشتی و ئاسان بۆ خوێندنەوەی دەنگی سۆرانی ڕێکبخە: [دەق].", agent: "یاریدەدەری دەنگی" },
  { category: "دەنگ", title: "وتاری کورت", prompt: "بابەتی [بابەت] بکە بە وتارێکی کورت و ڕوون کە بۆ خوێندنەوە بە دەنگ گونجاو بێت.", agent: "یاریدەدەری دەنگی" },
  { category: "بەڵگەنامە", title: "ڕاپۆرتی فەرمی", prompt: "ڕاپۆرتێکی فەرمی و ڕێکخراو لەسەر [بابەت] بنووسە، بە پێشەکی، وردەکاری و ئەنجام.", agent: "ستۆدیۆی بەڵگەنامە" },
  { category: "بەڵگەنامە", title: "نامەی فەرمی", prompt: "نامەیەکی فەرمی و ڕێزدارانە بۆ [کەس/کۆمپانیا] لەسەر [بابەت] ئامادە بکە.", agent: "ستۆدیۆی بەڵگەنامە" },
  { category: "بەڵگەنامە", title: "خشتەی ئەرکەکان", prompt: "ئەم ئەرکانە بکە بە خشتەیەک لەگەڵ بەرپرسیار، کاتی دەستپێک، دێدلاین و بارودۆخ: [ئەرکەکان].", agent: "ستۆدیۆی بەڵگەنامە" },
  { category: "ئۆتۆماتیک و کەسی", title: "شکاندنی پڕۆژە بۆ هەنگاو", prompt: "ئەم پڕۆژەیە بکە بە هەنگاوی بچووک و جێبەجێکراو، لەگەڵ پێداویستی و ئەنجامی هەر هەنگاوێک: [پڕۆژە].", agent: "ئۆتۆماتیک" },
  { category: "ئۆتۆماتیک و کەسی", title: "پلانی ڕۆژانە", prompt: "پلانی کاری ئەمڕۆم ڕێکبخە بە پێی کات و گرنگی، بە شوێن بۆ پشوودانیش.", agent: "یاریدەدەری کەسی" },
  { category: "ئۆتۆماتیک و کەسی", title: "هەڵسەنگاندنی مەترسی", prompt: "مەترسییەکانی [پڕۆژە] دیاری بکە و بۆ هەر مەترسییەک چارەسەر و پلانی جێگرەوە پێشنیار بکە.", agent: "CEO" }
];

export default function CommandLibrary({ onUsePrompt }: { onUsePrompt: (prompt: string) => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("هەموویان");
  const [copied, setCopied] = useState<string | null>(null);
  const categories = useMemo(() => ["هەموویان", ...Array.from(new Set(commands.map(item => item.category)))], []);
  const filtered = useMemo(() => commands.filter(item =>
    (category === "هەموویان" || item.category === category) &&
    (item.title.includes(query) || item.prompt.includes(query) || item.agent.includes(query))
  ), [category, query]);

  async function copyPrompt(prompt: string) {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(prompt);
      window.setTimeout(() => setCopied(current => current === prompt ? null : current), 1800);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div className="command-library">
      <div className="command-library-intro">
        <div className="command-library-icon"><BookOpen size={21}/></div>
        <div><b>کتێبخانەی فەرمانەکان</b><p>فەرمانێک هەڵبژێرە؛ پاشان دەقی ئامادەکراو بۆ خانەی گفتوگۆ دەگوازرێتەوە.</p></div>
        <span className="command-total">{commands.length} فەرمان</span>
      </div>
      <div className="command-tools">
        <label className="command-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="گەڕان بە ناو یان دەقی فەرمان..." /></label>
        <select value={category} onChange={event => setCategory(event.target.value)} aria-label="پۆلی فەرمان">
          {categories.map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="command-results-count">{filtered.length} فەرمان دۆزرایەوە</div>
      <div className="command-grid">
        {filtered.map((item, index) => (
          <article className="command-card" key={item.title}>
            <div className="command-card-top"><span>{item.category}</span>{item.mode && <i>{item.mode}</i>}</div>
            <h4>{item.title}</h4>
            <p>{item.prompt}</p>
            <div className="command-card-bottom"><small>{item.agent}</small><div>
              <button type="button" className="command-copy" onClick={() => void copyPrompt(item.prompt)} aria-label="کۆپی فەرمان">{copied === item.prompt ? <Check size={14}/> : <Copy size={14}/>}<span>{copied === item.prompt ? "کۆپی کرا" : "کۆپی"}</span></button>
              <button type="button" className="command-use" onClick={() => onUsePrompt(item.prompt)}><Send size={13}/> بەکاربهێنە</button>
            </div></div>
          </article>
        ))}
        {filtered.length === 0 && <div className="command-empty">هیچ فەرمانێک نەدۆزرایەوە؛ وشەیەکی تر تاقی بکەرەوە.</div>}
      </div>
    </div>
  );
}
