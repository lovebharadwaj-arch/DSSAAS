import {
  ArrowLeft,
  LoaderCircle,
  MessageSquareText,
  Sparkles,
} from "lucide-react";
import { useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const tools = [
  {
    id: "preprocess",
    label: "Text processing",
    description: "Clean, normalize and tokenize text",
  },
  {
    id: "sentiment",
    label: "Sentiment analysis",
    description: "Detect positive, negative or neutral tone",
  },
  {
    id: "language",
    label: "Language detection",
    description: "Estimate the language of a passage",
  },
  {
    id: "entities",
    label: "Entity extraction",
    description: "Find emails, dates, URLs and names",
  },
  {
    id: "keywords",
    label: "Keyword extraction",
    description: "Rank the most important terms",
  },
  {
    id: "summarize",
    label: "Summarization",
    description: "Create a concise extractive summary",
  },
  {
    id: "similarity",
    label: "Text similarity",
    description: "Compare two passages by meaning",
  },
  {
    id: "batch-sentiment",
    label: "Batch sentiment",
    description: "Analyze several texts at once",
  },
];

export default function NLPWorkspace({ onBack }: { onBack: () => void }) {
  const [tool, setTool] = useState("sentiment");
  const [text, setText] = useState("");
  const [textB, setTextB] = useState("");
  const [batchText, setBatchText] = useState("");
  const [sentenceCount, setSentenceCount] = useState(3);
  const [keywordLimit, setKeywordLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<any>(null);

  async function run() {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      let body: any = { text, language: "auto" };
      if (tool === "similarity") body = { text_a: text, text_b: textB };
      if (tool === "summarize") body = { text, sentence_count: sentenceCount };
      if (tool === "keywords") body = { text, limit: keywordLimit };
      if (tool === "batch-sentiment")
        body = {
          texts: batchText
            .split("\n")
            .map((item) => item.trim())
            .filter(Boolean),
        };

      const response = await fetch(`${API_BASE}/nlp/${tool}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message || data.detail || "NLP analysis failed");
      setResult(data.result ?? data.results ?? data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "NLP analysis failed");
    } finally {
      setLoading(false);
    }
  }

  const activeTool = tools.find((item) => item.id === tool)!;

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="mb-5 flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
          <ArrowLeft size={16} /> AI Services
        </button>
        <span className="rounded-full border border-pink-400/20 bg-pink-400/10 px-3 py-1 text-[10px] font-semibold text-pink-300">
          TEXT INTELLIGENCE
        </span>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-800 bg-slate-950/50 p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-pink-400/20 bg-pink-400/10 p-3 text-pink-300">
            <MessageSquareText size={24} />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-pink-300">
              NLP Workspace
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Natural Language Processing
            </h1>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)_minmax(320px,420px)]">
        <aside className="rounded-2xl border border-slate-800 bg-slate-950/40 p-3">
          {tools.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setTool(item.id);
                setResult(null);
                setError("");
              }}
              className={`mb-1 w-full rounded-xl px-3 py-3 text-left ${tool === item.id ? "border border-pink-400/25 bg-pink-400/10" : "border border-transparent hover:bg-slate-800/50"}`}>
              <p
                className={`text-sm font-semibold ${tool === item.id ? "text-pink-200" : "text-slate-200"}`}>
                {item.label}
              </p>
              <p className="mt-1 text-[11px] leading-4 text-slate-500">
                {item.description}
              </p>
            </button>
          ))}
        </aside>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-white">{activeTool.label}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {activeTool.description}
            </p>
          </div>
          {tool === "batch-sentiment" ? (
            <div>
              <label className="mb-2 block text-xs text-slate-400">
                One text per line
              </label>
              <textarea
                value={batchText}
                onChange={(e) => setBatchText(e.target.value)}
                rows={12}
                className="w-full resize-y rounded-xl border border-slate-700 bg-slate-900/70 p-4 text-sm text-white outline-none focus:border-pink-400"
                placeholder="Great product and fast support&#10;The service was slow and broken"
              />
            </div>
          ) : (
            <>
              <label className="mb-2 block text-xs text-slate-400">
                Text to analyze
              </label>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={tool === "summarize" ? 10 : 8}
                className="w-full resize-y rounded-xl border border-slate-700 bg-slate-900/70 p-4 text-sm text-white outline-none focus:border-pink-400"
                placeholder="Paste or type text here…"
              />
              {tool === "similarity" && (
                <>
                  <label className="mb-2 mt-4 block text-xs text-slate-400">
                    Text to compare
                  </label>
                  <textarea
                    value={textB}
                    onChange={(e) => setTextB(e.target.value)}
                    rows={6}
                    className="w-full resize-y rounded-xl border border-slate-700 bg-slate-900/70 p-4 text-sm text-white outline-none focus:border-pink-400"
                  />
                </>
              )}
              {tool === "summarize" && (
                <div className="mt-4 flex items-center gap-3 text-xs text-slate-400">
                  Sentences
                  <select
                    value={sentenceCount}
                    onChange={(e) => setSentenceCount(Number(e.target.value))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {tool === "keywords" && (
                <div className="mt-4 flex items-center gap-3 text-xs text-slate-400">
                  Maximum keywords
                  <select
                    value={keywordLimit}
                    onChange={(e) => setKeywordLimit(Number(e.target.value))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white">
                    {[5, 10, 20, 30, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}
          {error && (
            <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}
          <button
            onClick={run}
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-pink-500 px-4 py-3 text-sm font-semibold text-white hover:bg-pink-400 disabled:opacity-60">
            {loading ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <Sparkles size={17} />
            )}{" "}
            {loading ? "Analyzing…" : `Run ${activeTool.label}`}
          </button>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <h2 className="mb-4 font-semibold text-white">Results</h2>
          {!result ? (
            <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
              <div>
                <MessageSquareText className="mx-auto mb-3" size={28} />
                <p>
                  Run an NLP task to see
                  <br />
                  structured results here.
                </p>
              </div>
            </div>
          ) : (
            <div className="max-h-[520px] overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4">
              <pre className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-300">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
