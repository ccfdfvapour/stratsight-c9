import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Cloud,
  Crosshair,
  Database,
  FileText,
  Focus,
  Layers3,
  Loader2,
  Pause,
  Play,
  Radio,
  Settings2,
  Shield,
  Sparkles,
  Target,
  Upload,
  X,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api, download } from "./api";
import { COLORS, MapView, UTILS } from "./MapView";
import type {
  Analysis,
  Brief,
  Geometry,
  MapName,
  Match,
  MatchEvent,
  Replay,
  Utility,
} from "./types";

type Tab = "overview" | "utility" | "operator" | "brief";
type Modal = "settings" | "data" | "help" | null;
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Tactical overview", icon: Layers3 },
  { id: "utility", label: "Utility lab", icon: Zap },
  { id: "operator", label: "Operator dossier", icon: Crosshair },
  { id: "brief", label: "Coach brief", icon: FileText },
];
const MAP_NAMES: MapName[] = ["Ascent", "Haven", "Bind"];
const fmt = (v: number | null | undefined, suffix = "") =>
  v == null ? "—" : `${v}${suffix}`;

function MiniMap({ name }: { name: MapName }) {
  return (
    <svg viewBox="0 0 48 38" aria-hidden="true">
      <path
        d={
          name === "Ascent"
            ? "M4 5h12v9h15V3h13v18H32v13H14V23H4Z"
            : name === "Haven"
              ? "M3 7h9v11h8V5h9v13h7V7h9v20H29v9H18v-9H3Z"
              : "M4 4h14v11h12V4h14v22H31v9H17v-9H4Z"
        }
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M15 21h18M24 13v17" stroke="currentColor" strokeOpacity="0.4" />
    </svg>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
  note,
  color,
  values,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  note: string;
  color: string;
  values: number[];
}) {
  const max = Math.max(...values, 1);
  const points = values
    .map(
      (v, i) =>
        `${(i * 88) / Math.max(values.length - 1, 1)},${32 - (v / max) * 27}`,
    )
    .join(" ");
  return (
    <article className="metric" style={{ "--metric-color": color } as React.CSSProperties}>
      <div className="metric-top">
        <span>{label}</span>
        <Icon size={15} style={{ color }} />
      </div>
      <div className="metric-main">
        <strong>{value}</strong>
        <svg viewBox="0 0 90 36" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id={`spark-${label.replace(/\W/g, "")}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.35" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <polyline
            points={`0,36 ${points} 88,36`}
            fill={`url(#spark-${label.replace(/\W/g, "")})`}
          />
          <polyline
            points={points}
            fill="none"
            stroke={color}
            strokeWidth="1.6"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <p>{note}</p>
    </article>
  );
}

function eventLabel(e: MatchEvent) {
  if (e.type === "kill") return `${e.player} → ${e.victim} · ${e.weapon}`;
  if (e.type === "utility") return `${e.player} · ${e.utility?.toUpperCase()}`;
  if (e.type === "plant") return `${e.team} plants ${e.site}`;
  if (e.type === "retake") return `${e.team} begins retake`;
  if (e.type === "round_end") return `${e.winner} wins round`;
  return "Round begins";
}

const EVENT_ICONS: Record<string, LucideIcon> = {
  kill: Crosshair,
  utility: Zap,
  plant: Target,
  retake: Shield,
  round_end: Check,
};

function AggressionGauge({ value }: { value: number | null }) {
  const pct = value ?? 0;
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg className="gauge" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r={r} fill="none" stroke="#1f6f78" strokeOpacity="0.55" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="#ff4655"
        strokeWidth="6"
        strokeDasharray={`${(pct / 100) * c} ${c}`}
        transform="rotate(-90 32 32)"
      />
      <text x="32" y="36" textAnchor="middle">
        {value == null ? "—" : Math.round(pct)}
      </text>
    </svg>
  );
}

function BriefCards({
  brief,
  onEvidence,
}: {
  brief: Brief;
  onEvidence: (id: string, matchId?: string, round?: number) => void;
}) {
  return (
    <div className="brief-grid">
      {brief.cards.map((card, i) => (
        <article className="brief-card" key={card.tag}>
          <div className="card-index">
            <b>{String(i + 1).padStart(2, "0")}</b>
            <span>{card.tag}</span>
          </div>
          <h3>{card.title}</h3>
          <p>{card.body}</p>
          <div className="card-evidence">
            <Radio size={12} />
            <span>{card.evidence}</span>
          </div>
          {card.event_ids.length > 0 && (
            <button
              className="text-button"
              onClick={() =>
                onEvidence(
                  card.event_ids[0],
                  card.event_refs[0]?.match_id,
                  card.event_refs[0]?.round,
                )
              }
            >
              Review event evidence <ArrowRight size={13} />
            </button>
          )}
        </article>
      ))}
    </div>
  );
}

export default function App() {
  const [maps, setMaps] = useState<Geometry[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [map, setMap] = useState<MapName>("Ascent");
  const [team, setTeam] = useState("NOVA");
  const [matchId, setMatchId] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [enabled, setEnabled] = useState<Record<Utility, boolean>>({
    smoke: true,
    flash: false,
    recon: true,
    molly: false,
  });
  const [sightlines, setSightlines] = useState(true);
  const [lineups, setLineups] = useState(false);
  const [replayMode, setReplayMode] = useState(false);
  const [replayMatch, setReplayMatch] = useState("");
  const [replay, setReplay] = useState<Replay | null>(null);
  const [round, setRound] = useState(1);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [modal, setModal] = useState<Modal>(null);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4.1-mini");
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const uploadRef = useRef<HTMLInputElement>(null);
  const briefVersion = useRef(0);
  const pendingReplayEvent = useRef<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mapMatches = matches.filter((m) => m.map === map);
  const teams = [
    ...new Set(
      mapMatches
        .filter((m) => !matchId || m.id === matchId)
        .flatMap((m) => m.teams),
    ),
  ].sort();
  const geometry = maps.find((m) => m.name === map);
  const activeReplayMatch = matchId || replayMatch || mapMatches[0]?.id || "";
  const replayRounds =
    analysis?.round_timeline.filter((r) => r.match_id === activeReplayMatch) ??
    [];
  const roundKeys = replayRounds.map((r) => r.round).join(",");
  const currentRoundIndex = replayRounds.findIndex((r) => r.round === round);
  const currentRound = replayRounds.find((r) => r.round === round);
  const scope = new URLSearchParams({
    map,
    team,
    ...(matchId ? { match_id: matchId } : {}),
  }).toString();

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      api<{ maps: Geometry[] }>("/api/maps", { signal: controller.signal }),
      api<{ matches: Match[] }>("/api/matches", { signal: controller.signal }),
    ])
      .then(([m, games]) => {
        setMaps(m.maps);
        setMatches(games.matches);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError(
            `Cannot reach the analytics engine. Start the backend on port 8077. ${e.message}`,
          );
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setAnalysis(null);
    setBrief(null);
    setBusy(false);
    briefVersion.current += 1;
    api<Analysis>(`/api/analysis?${scope}`, { signal: controller.signal })
      .then(setAnalysis)
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    api<Brief>("/api/scout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ map, team, match_id: matchId || null }),
      signal: controller.signal,
    })
      .then(setBrief)
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => controller.abort();
  }, [scope, map, team, matchId, refresh]);

  useEffect(() => {
    const observed = roundKeys.split(",").filter(Boolean).map(Number);
    if (observed.length && !observed.includes(round)) setRound(observed[0]);
  }, [roundKeys, round]);

  useEffect(() => {
    setReplay(null);
    setPlaying(false);
    setTime(0);
    if (!activeReplayMatch || !roundKeys.split(",").map(Number).includes(round))
      return;
    const controller = new AbortController();
    api<Replay>(
      `/api/replay/${encodeURIComponent(activeReplayMatch)}/${round}`,
      { signal: controller.signal },
    )
      .then((result) => {
        setReplay(result);
        const evidence = result.events.find(
          (e) => e.id === pendingReplayEvent.current,
        );
        if (evidence) setTime(evidence.time);
        pendingReplayEvent.current = null;
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => controller.abort();
  }, [activeReplayMatch, round, refresh, roundKeys]);

  useEffect(() => {
    if (!playing || !replay) return;
    const timer = setInterval(
      () =>
        setTime((t) => {
          if (t + 0.25 * speed >= replay.duration) {
            setPlaying(false);
            return replay.duration;
          }
          return t + 0.25 * speed;
        }),
      250,
    );
    return () => clearInterval(timer);
  }, [playing, replay, speed]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 7000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (modal && !dialogRef.current?.open) dialogRef.current?.showModal();
    else if (!modal && dialogRef.current?.open) dialogRef.current?.close();
  }, [modal]);

  function changeMap(next: MapName) {
    setMap(next);
    setMatchId("");
    setReplayMatch("");
    setRound(1);
    setTime(0);
    setPlaying(false);
    setReplayMode(false);
    const nextTeams = [
      ...new Set(matches.filter((m) => m.map === next).flatMap((m) => m.teams)),
    ];
    if (nextTeams.length && !nextTeams.includes(team)) setTeam(nextTeams[0]);
  }
  function switchTab(next: Tab) {
    setTab(next);
    setPlaying(false);
    if (next === "operator") setSightlines(true);
    if (next === "utility") setReplayMode(false);
  }
  function chooseMatch(id: string) {
    setMatchId(id);
    setRound(1);
    setReplayMatch("");
    setReplayMode(false);
    const chosen = matches.find((m) => m.id === id);
    if (chosen && !chosen.teams.includes(team)) setTeam(chosen.teams[0]);
  }

  async function generateNarrative() {
    const version = briefVersion.current;
    setBusy(true);
    setError("");
    try {
      const result = await api<Brief>("/api/scout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          map,
          team,
          match_id: matchId || null,
          api_key: apiKey || null,
          model,
        }),
      });
      if (version === briefVersion.current) {
        setBrief(result);
        setNotice(
          result.warning ||
            (result.mode === "llm"
              ? "AI narration added. Analytical evidence retained."
              : "Deterministic scouting brief refreshed."),
        );
      }
    } catch (e) {
      if (version === briefVersion.current) setError((e as Error).message);
    } finally {
      if (version === briefVersion.current) setBusy(false);
    }
  }

  async function exportBrief() {
    try {
      if (brief?.narrative) {
        const text = [
          `# ${brief.title}`,
          "",
          `Scope: ${brief.matches} matches · ${brief.rounds} rounds`,
          `Sources: ${brief.source.join(", ")}`,
          "Engine: optional LLM narration + deterministic analysis",
          "",
          "## Optional AI narration",
          brief.narrative,
          "",
          ...brief.cards.flatMap((c) => [
            `## ${c.tag} — ${c.title}`,
            "",
            c.body,
            "",
            `Evidence: ${c.evidence}`,
            `Event references: ${c.event_refs.map((e) => `${e.match_id}/R${e.round} #${e.id}`).join(", ")}`,
            "",
          ]),
          "## Interpretation limits",
          ...brief.limitations.map((l) => `- ${l}`),
        ].join("\n");
        download(text, `stratsight-${map.toLowerCase()}-scouting-brief.md`);
      } else {
        const response = await fetch(`/api/brief?${scope}`);
        if (!response.ok) throw new Error("Brief export failed");
        download(
          await response.text(),
          `stratsight-${map.toLowerCase()}-scouting-brief.md`,
        );
      }
      setNotice("Coach scouting brief downloaded.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function importFile(file?: File) {
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setError("Choose a JSON or JSONL file smaller than 12 MiB.");
      return;
    }
    setImporting(true);
    setError("");
    try {
      const result = await api<{
        inserted: number;
        duplicates: number;
        skipped: number;
        matches: string[];
      }>("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: await file.arrayBuffer(),
      });
      setRefresh((v) => v + 1);
      setNotice(
        `Import complete: ${result.inserted.toLocaleString()} added · ${result.duplicates} duplicates · ${result.skipped} unsupported actions skipped.`,
      );
      setModal("data");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
      if (uploadRef.current) uploadRef.current.value = "";
    }
  }

  function inspectEvidence(
    id: string,
    evidenceMatch?: string,
    evidenceRound?: number,
  ) {
    const line = analysis?.operator.sightlines.find((e) => e.id === id);
    const lineup = analysis?.utility.lineups.find((e) => e.id === id);
    const retake = analysis?.utility.retakes.find((e) => e.event_id === id);
    const flash = analysis?.utility.flash_evidence.find(
      (e) => e.flash_id === id || e.kill_id === id,
    );
    const candidates =
      evidenceMatch && evidenceRound
        ? { match_id: evidenceMatch, round: evidenceRound }
        : line || lineup || retake || flash;
    if (candidates) {
      pendingReplayEvent.current = id;
      if (
        replay?.match_id === candidates.match_id &&
        replay.round === candidates.round
      ) {
        const e = replay.events.find((e) => e.id === id);
        if (e) setTime(e.time);
        pendingReplayEvent.current = null;
      }
      setReplayMatch(candidates.match_id);
      setRound(candidates.round);
      setPlaying(false);
      setTab("overview");
      setReplayMode(true);
      setNotice(
        `Evidence selected: ${id}. Replay positioned at the observed event.`,
      );
      return;
    }
    setNotice(
      `Evidence event: ${id}. Use the match replay to inspect the referenced round.`,
    );
  }

  const filteredEvents = (replay?.events ?? []).filter((e) =>
    ["kill", "utility", "plant", "retake", "round_end"].includes(e.type),
  );
  const lastEvents = filteredEvents
    .filter((e) => e.time <= time)
    .slice(-4)
    .reverse();
  const replayDuration = replay?.duration || 1;
  const activeMatch = mapMatches.find((m) => m.id === activeReplayMatch);
  const opponent = activeMatch?.teams.find((t) => t !== team) ?? "OPP";
  const roundsBefore = replayRounds.filter((r) => r.round < round);
  const teamScore = roundsBefore.filter((r) => r.winner === team).length;
  const oppScore = roundsBefore.filter(
    (r) => r.winner && r.winner !== team,
  ).length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand-mark"
          href="#"
          aria-label="StratSight home"
          onClick={() => switchTab("overview")}
        >
          <svg viewBox="0 0 40 40">
            <path d="M9 9h25L19 21h13L7 34l10-16H7Z" fill="currentColor" />
          </svg>
        </a>
        <div className="side-divider" />
        <nav aria-label="Main navigation">
          {TABS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              className={`nav-icon ${tab === id ? "active" : ""}`}
              title={label}
              aria-label={label}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => switchTab(id)}
            >
              <Icon size={20} />
            </button>
          ))}
          <button
            className="nav-icon"
            title="Match library"
            aria-label="Match library"
            onClick={() => setModal("data")}
          >
            <Database size={20} />
          </button>
        </nav>
        <div className="sidebar-bottom">
          <button
            className="nav-icon"
            aria-label="Metric definitions"
            title="Metric definitions"
            onClick={() => setModal("help")}
          >
            <CircleHelp size={20} />
          </button>
          <button
            className="nav-icon"
            aria-label="LLM settings"
            title="LLM settings"
            onClick={() => setModal("settings")}
          >
            <Settings2 size={20} />
          </button>
          <div className="coach-avatar" title="Local coach workspace">
            CO
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="wordmark">
            STRATSIGHT<span>VAL</span>
          </div>
          <span className="top-separator" />
          <span className="workspace-label">Coach workspace</span>
          <ChevronDown size={12} className="muted" />
          <div className="broadcast-card" aria-label="Current scouting scope">
            <span className="bc-tag">SCOUTING</span>
            <strong>{team}</strong>
            <span className="bc-map">{map.toUpperCase()}</span>
            <span className="bc-stat">
              {analysis
                ? `${analysis.matches} MAPS · ${analysis.rounds} RDS · WR ${fmt(analysis.win_rate, "%")}`
                : "SYNCING…"}
            </span>
          </div>
          <div className="topbar-right">
            <span className="local-status">
              <i /> LOCAL ENGINE
            </span>
            <span className="hackathon-label">
              <Cloud size={17} /> Cloud9 <span>×</span> JetBrains
            </span>
          </div>
        </header>
        <main className="main-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span /> THE EDGE BEFORE THE FIRST ROUND
              </div>
              <h1>
                Opponent intelligence<span>.</span>
              </h1>
              <p>Read their patterns. Find your opening. Build the counter.</p>
            </div>
            <div className="heading-actions">
              <button
                className="button secondary"
                onClick={() => uploadRef.current?.click()}
                disabled={importing}
              >
                {importing ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <Upload size={15} />
                )}{" "}
                Import match
              </button>
              <button
                className="button primary"
                onClick={exportBrief}
                disabled={!analysis}
              >
                <ArrowDownToLine size={15} /> Export coach brief
              </button>
            </div>
          </div>
          <input
            className="sr-only"
            ref={uploadRef}
            type="file"
            accept=".json,.jsonl,application/json"
            aria-label="Import match JSON or JSONL"
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
          {error && (
            <div className="alert error" role="alert">
              <span>{error}</span>
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              <Check size={15} />
              <span>{notice}</span>
              <button
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <section className="scope-bar" aria-label="Analysis filters">
            <div className="map-options">
              {MAP_NAMES.map((name) => (
                <button
                  key={name}
                  className={`map-option ${map === name ? "selected" : ""}`}
                  aria-pressed={map === name}
                  onClick={() => changeMap(name)}
                >
                  <MiniMap name={name} />
                  <span>{name}</span>
                  {map === name && <span className="map-selected-dot" />}
                </button>
              ))}
            </div>
            <div className="scope-select">
              <label htmlFor="opponent">SCOUTING</label>
              <div className="select-wrap">
                <Shield size={14} />
                <select
                  id="opponent"
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                >
                  {teams.length ? (
                    teams.map((t) => <option key={t}>{t}</option>)
                  ) : (
                    <option>NOVA</option>
                  )}
                </select>
              </div>
            </div>
            <div className="scope-select match-filter">
              <label htmlFor="match">MATCH SAMPLE</label>
              <select
                id="match"
                value={matchId}
                onChange={(e) => chooseMatch(e.target.value)}
              >
                <option value="">All {mapMatches.length} matches</option>
                {mapMatches.map((m, i) => (
                  <option value={m.id} key={m.id}>
                    Match {i + 1} ·{" "}
                    {m.id.startsWith("demo-")
                      ? `${m.score.NOVA ?? 0}:${m.score.C9 ?? 0}`
                      : m.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="dataset-badge">
              <i />
              <span>
                {analysis?.source.every((s) => s === "synthetic-demo-v1")
                  ? "SYNTHETIC SCRIMS"
                  : "EVENT DATA"}
                <small>
                  {analysis
                    ? `${analysis.rounds} rounds · ${analysis.matches} matches`
                    : "Connecting to engine…"}
                </small>
              </span>
            </div>
          </section>
          <div className="tabs" role="tablist" aria-label="Analysis views">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                role="tab"
                id={`tab-${id}`}
                aria-controls="analysis-panel"
                aria-selected={tab === id}
                className={tab === id ? "selected" : ""}
                onClick={() => switchTab(id)}
              >
                <Icon size={15} />
                {label}
                {id === "brief" && <span className="new-badge">PLAN</span>}
              </button>
            ))}
            <span className="sample-note">
              <Radio size={12} /> Event-backed insights
            </span>
          </div>
          {!analysis ? (
            <div className="loading-state" role="status">
              <Loader2 className="spin" size={27} />
              <h3>Reading the match tape</h3>
              <p>Loading event-backed tactical intelligence…</p>
              <button
                className="button secondary"
                onClick={() => setRefresh((v) => v + 1)}
              >
                Retry connection
              </button>
            </div>
          ) : (
            <section
              role="tabpanel"
              id="analysis-panel"
              aria-labelledby={`tab-${tab}`}
            >
              <div className="metrics-grid">
                <Metric
                  label="UTILITY CASTS"
                  value={analysis.utility.total.toLocaleString()}
                  icon={Zap}
                  color="#a78bfa"
                  note={`${analysis.utility.counts.smoke} smokes · ${analysis.utility.counts.recon} recons`}
                  values={UTILS.map((u) => analysis.utility.counts[u])}
                />
                <Metric
                  label="FLASH CONVERSION"
                  value={fmt(analysis.utility.flash_conversion, "%")}
                  icon={Focus}
                  color="#ffd166"
                  note={`${analysis.utility.converted_flashes} / ${analysis.utility.observable_flashes} observed flashes`}
                  values={[
                    analysis.utility.observable_flashes,
                    analysis.utility.converted_flashes,
                    analysis.utility.flash_casts,
                  ]}
                />
                <Metric
                  label="OP FIRST BLOODS"
                  value={String(analysis.operator.first_bloods)}
                  icon={Crosshair}
                  color="#ff4655"
                  note={`${analysis.operator.op_rounds} OP rounds · ${fmt(analysis.operator.first_blood_rate, "%")} conversion`}
                  values={analysis.operator.preferences.map((p) => p.count)}
                />
                <Metric
                  label="RETAKE RESPONSE"
                  value={fmt(analysis.utility.retake_median, "s")}
                  icon={Clock3}
                  color="#34d8c0"
                  note={`${analysis.utility.retake_count} observed defensive retakes`}
                  values={analysis.utility.retakes
                    .slice(0, 15)
                    .map((r) => r.delay)}
                />
              </div>
              {tab !== "brief" && (
                <div className="analysis-grid">
                  <section className="panel map-panel">
                    <div className="panel-header">
                      <div>
                        <div className="section-kicker">
                          THE TACTICAL PICTURE
                        </div>
                        <h2>
                          {tab === "operator"
                            ? "Operator sightline explorer"
                            : "Utility & sightline explorer"}
                        </h2>
                      </div>
                      <span className={`live-badge ${replayMode ? "is-replay" : ""}`}>
                        <i /> {replayMode ? "ROUND REPLAY" : "AGGREGATE VIEW"}
                      </span>
                    </div>
                    <div className="map-layer-bar">
                      <div className="utility-toggles">
                        {UTILS.map((u) => (
                          <button
                            key={u}
                            aria-pressed={enabled[u]}
                            className={`utility-chip ${enabled[u] ? "on" : ""}`}
                            style={
                              {
                                "--chip-color": COLORS[u],
                              } as React.CSSProperties
                            }
                            onClick={() =>
                              setEnabled((v) => ({ ...v, [u]: !v[u] }))
                            }
                          >
                            <span />
                            {u}
                            <small>{analysis.utility.counts[u]}</small>
                          </button>
                        ))}
                      </div>
                      <button
                        className={`layer-toggle ${sightlines ? "on" : ""}`}
                        aria-pressed={sightlines}
                        onClick={() => setSightlines((v) => !v)}
                      >
                        <Crosshair size={13} /> OP lines
                      </button>
                      <button
                        className={`layer-toggle ${lineups ? "on" : ""}`}
                        aria-pressed={lineups}
                        onClick={() => setLineups((v) => !v)}
                      >
                        <Target size={13} /> Lineups
                      </button>
                    </div>
                    {geometry && (
                      <MapView
                        key={map}
                        geometry={geometry}
                        analysis={analysis}
                        enabled={enabled}
                        sightlines={sightlines}
                        lineups={lineups}
                        replay={replay}
                        time={time}
                        replayMode={replayMode}
                        onInspect={(id, m, r) => inspectEvidence(id, m, r)}
                      />
                    )}
                    <div className="map-caption">
                      <span>
                        <Focus size={12} /> Drag to pan · scroll or double-click
                        to zoom · select an OP vector to inspect
                      </span>
                      <button onClick={() => setModal("help")}>
                        Original schematic · metric notes{" "}
                        <CircleHelp size={12} />
                      </button>
                    </div>
                    <div className="replay-section">
                      <div className="replay-title">
                        <h3>
                          <Activity size={15} /> Round replay
                        </h3>
                        <div className="replay-scoreboard" aria-label={`Score before round ${round}: ${team} ${teamScore}, ${opponent} ${oppScore}`}>
                          <span className="sb-team scouted">{team}</span>
                          <b className="sb-score">{teamScore}</b>
                          <span className="sb-round">
                            R{round}
                            <small>
                              {currentRound?.side?.toUpperCase() ?? "—"}
                            </small>
                          </span>
                          <b className="sb-score">{oppScore}</b>
                          <span className="sb-team other">{opponent}</span>
                        </div>
                        <div className="replay-match-select">
                          <select
                            aria-label="Replay match"
                            value={activeReplayMatch}
                            onChange={(e) => {
                              setReplayMatch(e.target.value);
                              setRound(1);
                              setReplayMode(true);
                            }}
                            disabled={Boolean(matchId)}
                          >
                            {mapMatches.map((m, i) => (
                              <option key={m.id} value={m.id}>
                                Match {i + 1}
                              </option>
                            ))}
                          </select>
                          <button
                            className={`replay-view-toggle ${replayMode ? "on" : ""}`}
                            onClick={() => {
                              setReplayMode((v) => !v);
                              setPlaying(false);
                            }}
                          >
                            {replayMode ? "Back to heatmap" : "Enter replay"}{" "}
                            <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="round-strip">
                        {replayRounds.map((r, i) => (
                          <button
                            className={`${round === r.round ? "current" : ""} ${r.winner === team ? "won" : "lost"} side-${r.side ?? "unknown"} ${i > 0 && (r.round === 13 || r.round === 25) ? "half-start" : ""}`}
                            key={r.round}
                            onClick={() => {
                              setRound(r.round);
                              setReplayMode(true);
                            }}
                            title={`Round ${r.round}: ${r.winner ?? "unknown"} · ${r.side ?? "unknown side"}${r.site ? ` · ${r.site} plant` : ""}`}
                            aria-label={`Round ${r.round}`}
                            aria-pressed={round === r.round}
                          >
                            <span>{r.round}</span>
                            {r.site && <em className="plant-mark">{r.site}</em>}
                            <i />
                          </button>
                        ))}
                      </div>
                      <div className="playback">
                        <button
                          className="step-button"
                          aria-label="Previous round"
                          disabled={currentRoundIndex <= 0}
                          onClick={() => {
                            setRound(replayRounds[currentRoundIndex - 1].round);
                            setReplayMode(true);
                          }}
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          className="play-button"
                          aria-label={playing ? "Pause replay" : "Play replay"}
                          disabled={!replay}
                          onClick={() => {
                            setReplayMode(true);
                            if (time >= (replay?.duration ?? 0)) setTime(0);
                            setPlaying((v) => !v);
                          }}
                        >
                          {playing ? (
                            <Pause size={14} fill="currentColor" />
                          ) : (
                            <Play size={14} fill="currentColor" />
                          )}
                        </button>
                        <button
                          className="step-button"
                          aria-label="Next round"
                          disabled={
                            currentRoundIndex >= replayRounds.length - 1
                          }
                          onClick={() => {
                            setRound(replayRounds[currentRoundIndex + 1].round);
                            setReplayMode(true);
                          }}
                        >
                          <ChevronRight size={16} />
                        </button>
                        <span className="time-display">
                          {Math.floor(time).toString().padStart(2, "0")}
                          <small> / {replay?.duration ?? 0}s</small>
                        </span>
                        <div
                          className="scrubber"
                          style={
                            {
                              "--progress": `${Math.min(100, (time / replayDuration) * 100)}%`,
                            } as React.CSSProperties
                          }
                        >
                          <input
                            type="range"
                            min="0"
                            max={replay?.duration ?? 100}
                            step="0.5"
                            value={time}
                            aria-label="Replay time"
                            onChange={(e) => {
                              setTime(Number(e.target.value));
                              setReplayMode(true);
                              setPlaying(false);
                            }}
                          />
                          <div className="event-ticks">
                            {filteredEvents.map((e) => (
                              <i
                                key={e.id}
                                className={`tick-${e.type} ${e.time <= time ? "past" : ""}`}
                                title={`${e.time}s · ${eventLabel(e)}`}
                                style={{
                                  left: `${(e.time / replayDuration) * 100}%`,
                                  background:
                                    e.type === "kill"
                                      ? "#ff4655"
                                      : e.type === "utility" && e.utility
                                        ? COLORS[e.utility]
                                        : e.type === "plant"
                                          ? "#ffd166"
                                          : "#34d8c0",
                                }}
                              />
                            ))}
                          </div>
                        </div>
                        <select
                          className="speed-select"
                          aria-label="Replay speed"
                          value={speed}
                          onChange={(e) => setSpeed(Number(e.target.value))}
                        >
                          <option value="1">1×</option>
                          <option value="2">2×</option>
                          <option value="4">4×</option>
                          <option value="8">8×</option>
                        </select>
                      </div>
                      <div className="replay-status">
                        <span>
                          R{round} ·{" "}
                          {currentRound?.side?.toUpperCase() ?? "SIDE UNKNOWN"}
                          {currentRound?.site
                            ? ` · ${currentRound.site} SITE PLANT`
                            : ""}
                        </span>
                        <span>
                          {replayMode
                            ? "Discrete observations · utility lifetimes illustrative"
                            : "Select a round to follow the setup"}
                        </span>
                      </div>
                      {replayMode && (
                        <div className="event-feed" aria-live="polite">
                          {lastEvents.length ? (
                            lastEvents.map((e) => {
                              const EventIcon = EVENT_ICONS[e.type] ?? Radio;
                              return (
                                <button
                                  key={e.id}
                                  className={`feed-${e.type} ${e.team === team ? "scouted" : "other"}`}
                                  onClick={() => setTime(e.time)}
                                >
                                  <time>{e.time}s</time>
                                  <EventIcon size={12} />
                                  <span>{eventLabel(e)}</span>
                                </button>
                              );
                            })
                          ) : (
                            <p>
                              Round begins. Scrub forward to reveal observed
                              events.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                  <aside className="insight-column">
                    <section className="panel opponent-panel">
                      <div className="panel-header compact">
                        <h2>Operator watch</h2>
                        <Crosshair size={17} className="coral" />
                      </div>
                      {analysis.operator.players.length ? (
                        analysis.operator.players.slice(0, 2).map((p) => (
                          <div className="player-profile" key={p.player}>
                            <div className="agent-avatar">
                              <svg viewBox="0 0 70 70" aria-hidden="true">
                                <path
                                  d="M18 55l4-20-2-12 15-12 14 10-2 16 6 18-18 7z"
                                  fill="#84999e"
                                />
                                <path
                                  d="M24 27l24-9-12-9-15 13z"
                                  fill="#cee4df"
                                />
                                <path
                                  d="M26 36l9 5 10-7-3 14-7 4-7-5z"
                                  fill="#c9b7a6"
                                />
                                <path
                                  d="M17 56l17-7 18 7 9 14H8z"
                                  fill="#455a66"
                                />
                                <path
                                  d="M30 33h4m6-1h4"
                                  stroke="#171e28"
                                  strokeWidth="2"
                                />
                              </svg>
                            </div>
                            <div>
                              <span className="player-team">
                                {team} / {p.agent}
                              </span>
                              <h3>{p.player}</h3>
                              <span className="player-role">
                                PRIMARY OPERATOR
                              </span>
                            </div>
                            <span className="player-rank">OP</span>
                            <div className="player-stat-row">
                              <div>
                                <strong>{p.op_kills}</strong>
                                <span>OP KILLS</span>
                              </div>
                              <div>
                                <strong>{p.first_bloods}</strong>
                                <span>FIRST BLOODS</span>
                              </div>
                              <div>
                                <strong>{p.op_rounds}</strong>
                                <span>OP ROUNDS</span>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="empty-copy">
                          No Operator loadouts observed in this sample.
                        </p>
                      )}
                      <div className="peek-profile">
                        <AggressionGauge value={analysis.operator.aggression_rate} />
                        <div className="peek-body">
                          <div>
                            <span>Kill-side peek tendency</span>
                            <strong>
                              {fmt(analysis.operator.aggression_rate, "%")}{" "}
                              aggressive
                            </strong>
                          </div>
                          <div className="peek-meter">
                            <i
                              style={{
                                width: `${analysis.operator.aggression_rate ?? 0}%`,
                              }}
                            />
                          </div>
                          <div className="peek-labels">
                            <span>AGGRESSIVE {analysis.operator.aggressive}</span>
                            <span>PASSIVE {analysis.operator.passive}</span>
                          </div>
                        </div>
                      </div>
                      <div className="angle-list">
                        <div className="mini-heading">
                          FIRST-BLOOD ANGLES{" "}
                          <span>
                            {analysis.operator.preferences.length} LANES
                          </span>
                        </div>
                        {analysis.operator.preferences
                          .slice(0, 3)
                          .map((p, i) => {
                            const sample = analysis.operator.sightlines.find(
                              (s) => s.first_blood && s.callout === p.callout,
                            );
                            return (
                              <button
                                className="angle"
                                key={p.callout}
                                disabled={!sample}
                                title={
                                  sample
                                    ? `Jump replay to ${sample.player}'s ${p.callout} opening kill (R${sample.round})`
                                    : undefined
                                }
                                onClick={() => {
                                  if (sample) {
                                    setSightlines(true);
                                    inspectEvidence(
                                      sample.id,
                                      sample.match_id,
                                      sample.round,
                                    );
                                  }
                                }}
                              >
                                <span>0{i + 1}</span>
                                <div>
                                  <strong>{p.callout}</strong>
                                  <div>
                                    <i
                                      style={{
                                        width: `${(p.count / Math.max(analysis.operator.first_bloods, 1)) * 100}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                                <b>{p.count}</b>
                              </button>
                            );
                          })}
                      </div>
                    </section>
                    <section className="coach-insight">
                      <div className="section-kicker">
                        <Sparkles size={13} /> COACH'S READ
                      </div>
                      <h3>
                        {brief?.cards[0]?.title ?? "Collecting the evidence"}
                      </h3>
                      <p>
                        {brief?.cards[0]?.body ??
                          "Your pre-match plan is built from observed match events."}
                      </p>
                      <button onClick={() => switchTab("brief")}>
                        Open counter-strat plan <ArrowRight size={15} />
                      </button>
                      <div className="coach-card-decoration" aria-hidden="true">
                        <Crosshair />
                      </div>
                    </section>
                    <div className="data-provenance">
                      <Shield size={14} />
                      <p>
                        <strong>Know your sample.</strong>{" "}
                        {analysis.source.every((s) => s === "synthetic-demo-v1")
                          ? "Fictional players. Synthetic pro-style scrims."
                          : "Imported events mixed with available match data."}{" "}
                        {analysis.rounds} rounds analyzed.{" "}
                        <button onClick={() => setModal("help")}>
                          How we calculate ↗
                        </button>
                      </p>
                    </div>
                  </aside>
                </div>
              )}
              {tab === "utility" && (
                <section className="panel detail-panel">
                  <div className="panel-header">
                    <div>
                      <div className="section-kicker">UTILITY LAB</div>
                      <h2>From setup to site control</h2>
                    </div>
                    <span className="muted">Observed post-plant casts</span>
                  </div>
                  <div className="utility-detail-grid">
                    <div>
                      <h3>Utility distribution</h3>
                      {UTILS.map((u) => (
                        <div className="distribution-row" key={u}>
                          <span style={{ color: COLORS[u] }}>{u}</span>
                          <div>
                            <i
                              style={{
                                width: `${(analysis.utility.counts[u] / Math.max(analysis.utility.total, 1)) * 100}%`,
                                background: COLORS[u],
                              }}
                            />
                          </div>
                          <b>{analysis.utility.counts[u]}</b>
                        </div>
                      ))}
                      <p className="method-note">
                        Heatmap intensity is normalized per utility layer. Raw
                        counts remain available in cell data and API responses.
                      </p>
                    </div>
                    <div>
                      <h3>Post-plant lineup notebook</h3>
                      {analysis.utility.lineups.length ? (
                        analysis.utility.lineups.slice(0, 5).map((l) => (
                          <button
                            className="lineup-row"
                            key={JSON.stringify([l.match_id, l.id])}
                            onClick={() => {
                              setLineups(true);
                              inspectEvidence(l.id, l.match_id, l.round);
                            }}
                          >
                            <span className="site-badge">{l.site}</span>
                            <span>
                              <strong>{l.player} · molly</strong>
                              <small>
                                R{l.round} · {l.match_id}
                              </small>
                            </span>
                            <b>+{l.delay}s</b>
                            <ArrowRight size={14} />
                          </button>
                        ))
                      ) : (
                        <p className="empty-copy">
                          No attacking post-plant mollies observed.
                        </p>
                      )}
                    </div>
                    <div>
                      <h3>Defensive retake timing</h3>
                      <div className="retake-big">
                        {fmt(analysis.utility.retake_median, "s")}
                        <span>MEDIAN AFTER PLANT</span>
                      </div>
                      <p className="method-note">
                        P75 {fmt(analysis.utility.retake_p75, "s")} ·{" "}
                        {analysis.utility.retake_count} explicit markers.
                        Missing retake markers are excluded.
                      </p>
                    </div>
                  </div>
                </section>
              )}
              {tab === "operator" && (
                <section className="panel detail-panel">
                  <div className="panel-header">
                    <div>
                      <div className="section-kicker">
                        THE ECONOMY BEHIND THE ANGLE
                      </div>
                      <h2>Operator investment patterns</h2>
                    </div>
                    <span className="pill">
                      {analysis.operator.purchases} observed buys
                    </span>
                  </div>
                  <div className="economy-summary">
                    <div>
                      <strong>
                        {fmt(analysis.operator.presence_rate, "%")}
                      </strong>
                      <span>OP presence / equipment-observed rounds</span>
                    </div>
                    <div>
                      <strong>{analysis.operator.low_buy_op_rounds}</strong>
                      <span>OP rounds with team median below 2,500cr</span>
                    </div>
                    <div>
                      <strong>{analysis.operator.op_rounds}</strong>
                      <span>Rounds carrying an Operator</span>
                    </div>
                  </div>
                  <div
                    className="economy-chart"
                    aria-label="Round-by-round team median equipment and Operator loadouts"
                  >
                    {analysis.operator.economy.map((e) => (
                      <button
                        key={`${e.match_id}-${e.round}`}
                        title={`${e.match_id} R${e.round} · ${e.median_equipment ?? "unknown"}cr · ${e.operators} OP · ${e.purchases} buys`}
                        onClick={() => {
                          setReplayMatch(e.match_id);
                          setRound(e.round);
                          setReplayMode(true);
                        }}
                      >
                        <i
                          style={{
                            height: `${Math.max(3, ((e.median_equipment ?? 0) / 7500) * 100)}%`,
                            background: e.operators ? "#ff4655" : "#2f4054",
                          }}
                        />
                        <span>{e.round}</span>
                      </button>
                    ))}
                  </div>
                  <p className="method-note">
                    <span className="coral">■</span> Operator equipped{" "}
                    <span className="muted">■</span> No observed OP · Bar
                    height: team median equipment value · Click a round to
                    inspect. Held weapons and purchases are counted separately.
                  </p>
                </section>
              )}
              {tab === "brief" && brief && (
                <div className="brief-section">
                  <div className="brief-heading">
                    <div>
                      <div className="section-kicker">
                        YOUR NEXT MATCH STARTS HERE
                      </div>
                      <h2>
                        The counter-strat playbook
                        <span>
                          {" "}
                          / {team} on {map}
                        </span>
                      </h2>
                      <p>
                        {brief.matches} matches. {brief.rounds} rounds. A plan
                        with receipts.
                      </p>
                    </div>
                    <div className="brief-actions">
                      <button
                        className="button secondary"
                        onClick={generateNarrative}
                        disabled={busy}
                      >
                        {busy ? (
                          <Loader2 className="spin" size={15} />
                        ) : (
                          <Sparkles size={15} />
                        )}
                        {apiKey
                          ? "Generate AI narration"
                          : "Refresh analytical plan"}
                      </button>
                      <button className="button primary" onClick={exportBrief}>
                        <ArrowDownToLine size={15} /> Export .md
                      </button>
                    </div>
                  </div>
                  <div className="brief-doc-strip" aria-label="Brief export summary">
                    <FileText size={16} />
                    <span>
                      <strong>
                        stratsight-{map.toLowerCase()}-scouting-brief.md
                      </strong>
                      <small>
                        {brief.cards.length} counter-strats ·{" "}
                        {brief.cards.reduce((n, c) => n + c.event_refs.length, 0)}{" "}
                        event references · {brief.limitations.length}{" "}
                        interpretation notes
                      </small>
                    </span>
                    <span className="doc-chip">MARKDOWN</span>
                    <span className="doc-chip">
                      {brief.mode === "llm" ? "AI + EVIDENCE" : "DETERMINISTIC"}
                    </span>
                  </div>
                  <div className="brief-engine">
                    <Shield size={15} />
                    <span>
                      {brief.mode === "llm"
                        ? "AI narration + deterministic evidence"
                        : "Deterministic scouting engine"}
                    </span>
                    <button onClick={() => setModal("settings")}>
                      {apiKey
                        ? "BYOK configured"
                        : "Add your key for optional AI narration"}{" "}
                      <ArrowRight size={12} />
                    </button>
                  </div>
                  {brief.warning && (
                    <p className="alert error">{brief.warning}</p>
                  )}
                  {brief.narrative && (
                    <article className="ai-narrative">
                      <Sparkles size={20} />
                      <div>
                        <h3>Optional AI coaching narrative</h3>
                        <p>{brief.narrative}</p>
                        <small>
                          Generated text. Verify against the analytical evidence
                          below.
                        </small>
                      </div>
                    </article>
                  )}
                  <BriefCards brief={brief} onEvidence={inspectEvidence} />
                  <div className="brief-limitations">
                    <BookOpen size={16} />
                    <div>
                      <strong>Interpretation notes</strong>
                      {brief.limitations.map((l) => (
                        <p key={l}>{l}</p>
                      ))}
                    </div>
                    <button className="button primary" onClick={exportBrief}>
                      <ArrowDownToLine size={15} /> Download brief
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
          <footer className="page-footer">
            <span>
              STRATSIGHT <b>VAL</b>
              <i /> BUILT FOR THE NEXT CALL.
            </span>
            <span>
              Cloud9 × JetBrains Hackathon <span> / </span> v1.0 · Local-first
              analytics
            </span>
          </footer>
        </main>
      </div>
      <dialog
        ref={dialogRef}
        aria-label={
          modal === "settings"
            ? "Optional AI scouting settings"
            : modal === "data"
              ? "Match library"
              : "Metric definitions"
        }
        className="modal"
        onCancel={() => setModal(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setModal(null);
        }}
      >
        <div className="modal-content">
          <button
            className="modal-close"
            aria-label="Close dialog"
            onClick={() => setModal(null)}
          >
            <X size={20} />
          </button>
          {modal === "settings" && (
            <>
              <div className="section-kicker">BRING YOUR OWN KEY</div>
              <h2>Optional AI scouting</h2>
              <p>
                The analytical plan works offline. Add an OpenAI API key to
                narrate the same evidence into a coach's match plan.
              </p>
              <label htmlFor="api-key">OpenAI API key</label>
              <input
                id="api-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-…"
                autoComplete="off"
              />
              <label htmlFor="model">Model ID</label>
              <input
                id="model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
              <p className="method-note">
                Your key stays in this page's memory and is sent to the local
                backend only when you generate AI narration. The backend
                forwards it to api.openai.com. No key is saved in SQLite or
                browser storage. Only summary evidence is sent; provider billing
                applies.
              </p>
              <div className="modal-actions">
                <button
                  className="button secondary"
                  onClick={() => {
                    setApiKey("");
                    setNotice("API key cleared from page memory.");
                  }}
                >
                  Clear key
                </button>
                <button
                  className="button primary"
                  onClick={() => {
                    setModal(null);
                    setTab("brief");
                  }}
                >
                  Done <Check size={15} />
                </button>
              </div>
            </>
          )}
          {modal === "data" && (
            <>
              <div className="section-kicker">MATCH LIBRARY</div>
              <h2>Your scouting sample</h2>
              <p>
                Nine reproducible synthetic scrims across three maps, plus your
                imported matches. All demo rosters and results are fictional.
              </p>
              <button
                className="button secondary"
                onClick={() => uploadRef.current?.click()}
                disabled={importing}
              >
                <Upload size={15} />
                {importing ? "Importing…" : "Import JSON / JSONL"}
              </button>
              <div className="library-list">
                {matches.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setMap(m.map);
                      chooseMatch(m.id);
                      setModal(null);
                    }}
                  >
                    <MiniMap name={m.map} />
                    <span>
                      <strong>
                        {m.map} · {m.teams.join(" vs ")}
                      </strong>
                      <small>
                        {m.id} · {m.rounds} rounds · {m.events.toLocaleString()}{" "}
                        events
                      </small>
                    </span>
                    <b>{Object.values(m.score).join(" : ")}</b>
                    <ArrowRight size={15} />
                  </button>
                ))}
              </div>
              <p className="method-note">
                Accepts canonical JSON/JSONL and enriched GRID-style
                actor/action/target transactions. 12 MiB limit. See
                docs/INGESTION.md for coordinate conversion and adapter scope.
              </p>
            </>
          )}
          {modal === "help" && (
            <>
              <div className="section-kicker">TRUST THE EVIDENCE</div>
              <h2>What the numbers mean</h2>
              <p>
                Every metric is computed from the selected map, team and match
                sample. Unknown observations stay unknown.
              </p>
              {Object.entries(analysis?.definitions ?? {}).map(
                ([key, definition]) => (
                  <div className="definition" key={key}>
                    <h3>{key.replaceAll("_", " ")}</h3>
                    <p>{definition}</p>
                  </div>
                ),
              )}
              <p className="method-note">
                Maps are original, simplified schematics with x/y coordinates in
                [0, 1000]. Replay shows discrete recorded positions, not
                simulated paths. Colored utility durations are illustrative.
                Heat layers are normalized individually and should be compared
                using their counts.
              </p>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
