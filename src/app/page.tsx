import Link from "next/link";
import { ArrowRight, Check, Download, Film, Scissors, Shield, Sliders } from "lucide-react";

const FEATURES = [
  {
    icon: Scissors,
    title: "Explainable AI Cuts",
    desc: "Auto silence & bad-take diffs with 1-click Keep, Undo, and Lock wired to full undo history.",
  },
  {
    icon: Shield,
    title: "2026 Safe-Zone Captions",
    desc: "Hormozi 2.0, Clean Storytelling & Minimal presets clamped away from Shorts & Reels UI.",
  },
  {
    icon: Sliders,
    title: "Eye-Line Zoom + Pro Voice",
    desc: "Forehead-safe 115% punch-ins, zero-black-bar B-Roll, and real-time Web Audio mastering.",
  },
  {
    icon: Download,
    title: "100% Local 1080p MP4",
    desc: "WebCodecs + Mediabunny export directly on device. Zero cloud uploads, zero server queues.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-studio-canvas text-studio-text flex flex-col">
      <header className="h-14 border-b border-studio-border bg-studio-panel/80 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded bg-studio-accent flex items-center justify-center">
            <Film className="w-4 h-4 text-white" />
          </span>
          <span className="text-sm font-semibold tracking-tight">CutFrame Studio</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-studio-card border border-studio-border text-studio-muted">
            SPRINT 1
          </span>
        </div>

        <Link
          href="/studio"
          className="inline-flex items-center gap-1.5 bg-studio-accent hover:bg-studio-accentHover text-white text-xs font-medium px-3.5 py-2 rounded transition-colors"
        >
          <span>Open Studio</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-14">
        <section className="max-w-2xl space-y-5">
          <p className="font-mono text-xs uppercase tracking-widest text-studio-muted">
            Zero-Upload Browser Video Engine · 60fps Canvas + WebCodecs
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight">
            Edit talking-head videos in your browser. Export 1080p MP4 locally.
          </h1>
          <p className="text-sm sm:text-base text-studio-secondary leading-relaxed">
            Built for Hinglish &amp; English creators. Cut silences, polish voice with a studio EQ chain, drop B-Roll with zero black bars, and render MP4s right on your device without uploading a single megabyte.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/studio"
              className="inline-flex items-center gap-2 bg-studio-accent hover:bg-studio-accentHover text-white text-sm font-medium px-5 py-2.5 rounded-md transition-colors"
            >
              <span>Launch Interactive Studio</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <span className="font-mono text-xs text-studio-muted">
              Loads fast · Drop your own MP4 anytime
            </span>
          </div>
        </section>

        <section className="grid sm:grid-cols-2 gap-3.5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-lg border border-studio-border bg-studio-panel p-5 space-y-2"
              >
                <div className="w-8 h-8 rounded bg-studio-card border border-studio-border flex items-center justify-center">
                  <Icon className="w-4 h-4 text-studio-text" />
                </div>
                <h2 className="text-sm font-semibold text-studio-text">{f.title}</h2>
                <p className="text-xs text-studio-secondary leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </section>

        <section className="rounded-lg border border-studio-border bg-studio-panel p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-studio-text">
              ₹199 / $5 One-Time Starter Pass (All Inclusive, No Auto-Renew)
            </p>
            <p className="text-xs text-studio-secondary">
              Free interactive sandbox + local MP4 export included right now. No login required.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs text-green-400 shrink-0">
            <Check className="w-4 h-4" />
            <span>Zero Server Cost</span>
          </div>
        </section>
      </main>
    </div>
  );
}
