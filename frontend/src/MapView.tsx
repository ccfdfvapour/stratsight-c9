import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  Crosshair,
  Maximize2,
  Minus,
  Play,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import type {
  Analysis,
  Geometry,
  MapName,
  MatchEvent,
  Replay,
  Sightline,
  Utility,
} from "./types";

export const COLORS: Record<Utility, string> = {
  smoke: "#a78bfa",
  flash: "#ffd166",
  recon: "#34d8c0",
  molly: "#ff5d4a",
};
export const UTILS: Utility[] = ["smoke", "flash", "recon", "molly"];

/** Team colours used on the canvas: scouted opponent vs everyone else. */
export const TEAM_COLORS = { scouted: "#ff4655", other: "#3fb8ff" };

const FLOORS: Record<MapName, string[]> = {
  Ascent: [
    "M140 150H315V335H365V485H300V555H135V380H100V245Z",
    "M655 130H835V365H885V540H735V490H650V365H590V230H655Z",
    "M385 250H560V335H620V480H565V590H415V500H345V370H385Z",
    "M270 520H420V630H600V540H740V640H650V770H400V715H280Z",
    "M285 80H700V155H570V285H425V190H285Z",
  ],
  Haven: [
    "M100 150H275V345H345V450H280V610H110V470H70V280Z",
    "M415 160H585V350H635V445H565V570H440V440H390V325H415Z",
    "M700 130H875V345H925V515H820V600H675V445H700Z",
    "M215 610L325 470H415V565H475V635H625V535H700V645H610V775H405V715H215Z",
    "M245 100H735V185H650V280H575V165H420V280H300V190H245Z",
  ],
  Bind: [
    "M115 135H325V325H420V485H300V585H120V480H75V260Z",
    "M625 160H845V335H925V535H805V585H690V490H575V360H625Z",
    "M280 510H435V625H580V535H730V650H620V775H395V705H280Z",
    "M260 80H735V170H585V260H420V175H260Z",
    "M435 365H550V475H435Z",
  ],
};
const BLOCKS: Record<MapName, [number, number, number, number][]> = {
  Ascent: [
    [185, 220, 55, 42],
    [260, 180, 30, 70],
    [710, 215, 60, 45],
    [775, 280, 32, 50],
    [435, 355, 65, 90],
    [330, 570, 55, 35],
    [670, 575, 35, 50],
    [460, 650, 65, 30],
  ],
  Haven: [
    [165, 200, 55, 50],
    [225, 280, 30, 50],
    [460, 200, 40, 50],
    [520, 285, 35, 40],
    [750, 200, 55, 50],
    [805, 310, 45, 25],
    [330, 520, 40, 50],
    [455, 675, 65, 30],
  ],
  Bind: [
    [185, 200, 55, 50],
    [270, 275, 30, 60],
    [695, 210, 65, 45],
    [775, 300, 38, 45],
    [325, 370, 40, 40],
    [640, 380, 35, 55],
    [460, 670, 60, 30],
  ],
};

const VIEW_W = 1000;
const VIEW_H = 820;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 3;

const vecKey = (s: Sightline) => `${s.match_id}::${s.id}`;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const clock = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Narrow wedge approximating the Operator's held angle. */
function cone(o: [number, number], t: [number, number], spread = 0.07) {
  const dx = t[0] - o[0];
  const dy = t[1] - o[1];
  const len = Math.hypot(dx, dy) || 1;
  const a = Math.atan2(dy, dx);
  const reach = len * 1.08;
  const p1 = [o[0] + Math.cos(a - spread) * reach, o[1] + Math.sin(a - spread) * reach];
  const p2 = [o[0] + Math.cos(a + spread) * reach, o[1] + Math.sin(a + spread) * reach];
  return `M${o[0]} ${o[1]}L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}Z`;
}

interface Props {
  geometry: Geometry;
  analysis: Analysis;
  enabled: Record<Utility, boolean>;
  sightlines: boolean;
  lineups: boolean;
  replay: Replay | null;
  time: number;
  replayMode: boolean;
  /** Optional: jump the round replay to a selected sightline's evidence. */
  onInspect?: (id: string, matchId: string, round: number) => void;
}

export function MapView({
  geometry,
  analysis,
  enabled,
  sightlines,
  lineups,
  replay,
  time,
  replayMode,
  onInspect,
}: Props) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const coordRef = useRef<HTMLSpanElement>(null);
  const dragRef = useRef<{ x: number; y: number; moved: number } | null>(null);
  const viewRef = useRef({ zoom, pan });
  viewRef.current = { zoom, pan };

  /** Convert a client point to SVG viewBox units. */
  function toSvg(clientX: number, clientY: number) {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: CX, y: CY };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }
  /** Zoom keeping the given SVG-space anchor fixed on screen. */
  function zoomAt(next: number, anchor = { x: CX, y: CY }) {
    const { zoom: z, pan: p } = viewRef.current;
    const nz = clamp(next, MIN_ZOOM, MAX_ZOOM);
    const mx = CX + (anchor.x - p.x - CX) / z;
    const my = CY + (anchor.y - p.y - CY) / z;
    setZoom(nz);
    setPan({
      x: clamp(anchor.x - CX - nz * (mx - CX), -900, 900),
      y: clamp(anchor.y - CY - nz * (my - CY), -800, 800),
    });
  }
  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelected(null);
  }

  // Wheel zoom needs a non-passive listener so the page does not scroll.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      const ctm = svg.getScreenCTM();
      const anchor = ctm
        ? new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
        : { x: CX, y: CY };
      zoomAt(viewRef.current.zoom * factor, { x: anchor.x, y: anchor.y });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
    // zoomAt reads the latest view through viewRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onKey(e: ReactKeyboardEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    const step = 40;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (e.key === "+" || e.key === "=") zoomAt(zoom + 0.25);
    else if (e.key === "-" || e.key === "_") zoomAt(zoom - 0.25);
    else if (e.key === "0") resetView();
    else if (e.key === "Escape") setSelected(null);
    else if (moves[e.key]) {
      const [dx, dy] = moves[e.key];
      setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
    } else return;
    e.preventDefault();
  }

  // ---- Replay state at the current scrub time -------------------------
  const replayEvents: MatchEvent[] = replayMode
    ? (replay?.events ?? []).filter((e) => e.time <= time)
    : [];
  const visiblePlayers = new Map<string, MatchEvent>();
  const dead = new Set(
    replayEvents.filter((e) => e.type === "kill").map((e) => e.victim),
  );
  replayEvents.forEach((e) => {
    if (e.position && e.player && e.type !== "utility")
      visiblePlayers.set(e.player, e);
    if (e.type === "kill" && e.victim && e.target_position)
      visiblePlayers.set(e.victim, {
        ...e,
        player: e.victim,
        team: e.victim_team,
        position: e.target_position,
      });
  });
  const kills = replayEvents.filter((e) => e.type === "kill");
  const recentKills = kills.filter(
    (e) => time - e.time < 2.5 && e.position && e.target_position,
  );
  const killFeed = kills.slice(-5).reverse();
  const plant = replayEvents.find((e) => e.type === "plant" && e.position);
  /** Observed (not yet killed) players per side at the scrub time. */
  const alive = (scouted: boolean) =>
    [...visiblePlayers.values()].filter(
      (p) =>
        (scouted ? p.team === analysis.team : p.team !== analysis.team) &&
        !dead.has(p.player),
    ).length;

  const vectors = replayMode
    ? analysis.operator.sightlines.filter(
        (s) =>
          s.match_id === replay?.match_id &&
          s.round === replay?.round &&
          s.time <= time,
      )
    : analysis.operator.sightlines;
  const selectedVec = vectors.find((s) => vecKey(s) === selected) ?? null;
  const focusKey = hovered ?? selected;
  const teamColor = (t: string | null) =>
    t === analysis.team ? TEAM_COLORS.scouted : TEAM_COLORS.other;
  const activeUtils = UTILS.filter((u) => enabled[u]);

  return (
    <div
      className={`map-viewport ${replayMode ? "is-replay" : ""}`}
      tabIndex={0}
      aria-label={`${geometry.name} map canvas. Scroll or use plus and minus to zoom, arrow keys to pan, 0 to reset.`}
      onKeyDown={onKey}
    >
      <div className="map-hud-corner tl" aria-hidden="true" />
      <div className="map-hud-corner tr" aria-hidden="true" />
      <div className="map-hud-corner bl" aria-hidden="true" />
      <div className="map-hud-corner br" aria-hidden="true" />
      <div className="map-coordinate">
        <b>{geometry.name.toUpperCase()}</b>
        <span>SCHEMATIC · 0–1000 NORMALIZED</span>
        <span className="map-cursor">
          CURSOR <em ref={coordRef}>— , —</em>
        </span>
      </div>

      <svg
        ref={svgRef}
        className={`tactical-map ${dragging ? "dragging" : ""} ${focusKey ? "has-focus" : ""}`}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="img"
        aria-label={`${geometry.name} tactical map with utility and Operator overlays`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          dragRef.current = { x: e.clientX, y: e.clientY, moved: 0 };
        }}
        onPointerMove={(e) => {
          const { zoom: z, pan: p } = viewRef.current;
          const s = toSvg(e.clientX, e.clientY);
          if (coordRef.current) {
            const mx = CX + (s.x - p.x - CX) / z;
            const my = CY + (s.y - p.y - CY) / z;
            coordRef.current.textContent =
              mx >= 0 && mx <= 1000 && my >= 0 && my <= 1000
                ? `${Math.round(mx).toString().padStart(3, "0")} , ${Math.round(my).toString().padStart(3, "0")}`
                : "— , —";
          }
          const d = dragRef.current;
          if (!d) return;
          const moved = d.moved + Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y);
          if (moved > 4 && !dragging) {
            setDragging(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (moved > 4) {
            const scale = VIEW_W / e.currentTarget.getBoundingClientRect().width;
            setPan((pp) => ({
              x: clamp(pp.x + (e.clientX - d.x) * scale, -900, 900),
              y: clamp(pp.y + (e.clientY - d.y) * scale, -800, 800),
            }));
          }
          dragRef.current = { x: e.clientX, y: e.clientY, moved };
        }}
        onPointerUp={(e) => {
          const moved = dragRef.current?.moved ?? 0;
          dragRef.current = null;
          setDragging(false);
          if (moved <= 4 && !(e.target as Element).closest(".sightline")) {
            setSelected(null);
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        onPointerLeave={() => {
          if (coordRef.current) coordRef.current.textContent = "— , —";
        }}
        onDoubleClick={(e) => {
          if ((e.target as Element).closest(".sightline")) return;
          zoomAt(zoom * 1.6, toSvg(e.clientX, e.clientY));
        }}
      >
        <defs>
          <pattern id="grid-minor" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke="#2a3a4c" strokeWidth="0.5" opacity="0.35" />
          </pattern>
          <pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill="url(#grid-minor)" />
            <path d="M100 0H0V100" fill="none" stroke="#33465a" strokeWidth="0.9" opacity="0.55" />
          </pattern>
          <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V7" stroke="#7d93aa" strokeWidth="1" opacity="0.16" />
          </pattern>
          <pattern id="molly-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <path d="M0 0V6" stroke={COLORS.molly} strokeWidth="1.4" opacity="0.55" />
          </pattern>
          <linearGradient id="floor-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d2a38" />
            <stop offset="1" stopColor="#152029" />
          </linearGradient>
          <radialGradient id="site-glow">
            <stop offset="0" stopColor="#ff4655" stopOpacity="0.16" />
            <stop offset="1" stopColor="#ff4655" stopOpacity="0" />
          </radialGradient>
          {UTILS.map((u) => (
            <radialGradient id={`heat-${u}`} key={u}>
              <stop offset="0" stopColor={COLORS[u]} stopOpacity="0.95" />
              <stop offset="0.45" stopColor={COLORS[u]} stopOpacity="0.45" />
              <stop offset="1" stopColor={COLORS[u]} stopOpacity="0" />
            </radialGradient>
          ))}
          <radialGradient id="cone-fill" cx="0" cy="0.5" r="1">
            <stop offset="0" stopColor="#ff4655" stopOpacity="0.32" />
            <stop offset="1" stopColor="#ff4655" stopOpacity="0" />
          </radialGradient>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="floor-shadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000" floodOpacity="0.55" />
          </filter>
          <marker id="lineup-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0L10 5L0 10" fill={COLORS.recon} />
          </marker>
          {vectors.map((s, idx) => (
            <linearGradient
              key={vecKey(s)}
              id={`vg-${idx}`}
              gradientUnits="userSpaceOnUse"
              x1={s.origin[0]}
              y1={s.origin[1]}
              x2={s.target[0]}
              y2={s.target[1]}
            >
              <stop offset="0" stopColor="#ff4655" stopOpacity="1" />
              <stop offset="1" stopColor="#ff8a7a" stopOpacity="0.35" />
            </linearGradient>
          ))}
        </defs>

        <rect width={VIEW_W} height={VIEW_H} fill="url(#grid)" />

        <g transform={`translate(${pan.x} ${pan.y}) translate(${CX} ${CY}) scale(${zoom}) translate(${-CX} ${-CY})`}>
          {/* Floor plan */}
          <g className="map-floor" filter="url(#floor-shadow)">
            {FLOORS[geometry.name].map((d, i) => (
              <path d={d} key={i} fill="url(#floor-fill)" stroke="#5b7088" strokeWidth="2.2" strokeLinejoin="round" />
            ))}
          </g>
          <g className="map-floor-edge" aria-hidden="true">
            {FLOORS[geometry.name].map((d, i) => (
              <path d={d} key={i} fill="none" stroke="#a9c1d8" strokeOpacity="0.1" strokeWidth="6" />
            ))}
          </g>
          <g>
            {BLOCKS[geometry.name].map(([x, y, w, h], i) => (
              <g key={i}>
                <rect x={x} y={y} width={w} height={h} fill="#0c141d" stroke="#5b7088" strokeWidth="1.6" />
                <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} fill="url(#hatch)" />
              </g>
            ))}
          </g>

          {/* Bomb sites */}
          {Object.entries(geometry.sites).map(([site, [x, y]]) => (
            <g key={site} className="site-zone">
              <circle cx={x} cy={y} r="120" fill="url(#site-glow)" />
              <rect x={x - 70} y={y - 65} width="140" height="130" fill="#ff4655" fillOpacity="0.045" stroke="#ff6b77" strokeOpacity="0.4" strokeDasharray="4 6" />
              <path
                d={`M${x - 70} ${y - 45}V${y - 65}H${x - 50}M${x + 50} ${y - 65}H${x + 70}V${y - 45}M${x + 70} ${y + 45}V${y + 65}H${x + 50}M${x - 50} ${y + 65}H${x - 70}V${y + 45}`}
                fill="none"
                stroke="#ff6b77"
                strokeWidth="2.4"
                strokeOpacity="0.85"
              />
              <text x={x} y={y + 16} className="site-letter">
                {site}
              </text>
              <text x={x} y={y + 36} className="site-sub">
                SITE
              </text>
            </g>
          ))}

          {/* Aggregate utility heatmaps */}
          {!replayMode &&
            activeUtils.map((u) => (
              <g key={u} className="heat-layer">
                {analysis.utility.heatmaps[u].cells.map((cell, i) => (
                  <circle
                    key={i}
                    cx={cell.x}
                    cy={cell.y}
                    r={20 + cell.value * 30}
                    fill={`url(#heat-${u})`}
                    opacity={0.25 + cell.value * 0.7}
                  >
                    <title>
                      {u} · {cell.count} casts
                    </title>
                  </circle>
                ))}
                {analysis.utility.heatmaps[u].cells
                  .filter((c) => c.value >= 0.8)
                  .map((cell, i) => (
                    <circle key={`pk-${i}`} cx={cell.x} cy={cell.y} r="5" fill="none" stroke={COLORS[u]} strokeWidth="1.5" opacity="0.9" />
                  ))}
              </g>
            ))}

          {/* Post-plant lineups */}
          {lineups &&
            !replayMode &&
            analysis.utility.lineups.slice(0, 30).map((l) => (
              <g key={JSON.stringify([l.match_id, l.id])} className="lineup">
                <path
                  d={`M${l.origin[0]} ${l.origin[1]} Q${(l.origin[0] + l.target[0]) / 2 - 50} ${Math.min(l.origin[1], l.target[1]) - 90} ${l.target[0]} ${l.target[1]}`}
                  stroke={COLORS.recon}
                  strokeWidth="1.8"
                  strokeDasharray="5 6"
                  fill="none"
                  opacity="0.55"
                  markerEnd="url(#lineup-arrow)"
                />
                <circle cx={l.origin[0]} cy={l.origin[1]} r="3.5" fill="#0b121a" stroke={COLORS.recon} strokeWidth="1.5" />
                <path
                  d={`M${l.target[0] - 5} ${l.target[1] - 5}l10 10m0 -10l-10 10`}
                  stroke={COLORS.molly}
                  strokeWidth="2"
                />
                <title>
                  {l.player}: {l.site} post-plant, +{l.delay}s · R{l.round}
                </title>
              </g>
            ))}

          {/* Operator sightlines */}
          {sightlines &&
            vectors.map((s, idx) => {
              const k = vecKey(s);
              const isFocus = k === focusKey;
              return (
                <g
                  key={k}
                  className={`sightline ${s.first_blood ? "fb" : ""} ${isFocus ? "focus" : ""} ${k === selected ? "selected" : ""}`}
                  tabIndex={0}
                  role="button"
                  aria-pressed={k === selected}
                  aria-label={`${s.player} ${s.callout} ${s.first_blood ? "first blood" : "OP kill"} round ${s.round}`}
                  onPointerEnter={() => setHovered(k)}
                  onPointerLeave={() => setHovered((h) => (h === k ? null : h))}
                  onFocus={() => setHovered(k)}
                  onBlur={() => setHovered((h) => (h === k ? null : h))}
                  onClick={() => setSelected((cur) => (cur === k ? null : k))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected((cur) => (cur === k ? null : k));
                    }
                  }}
                >
                  {(s.first_blood || isFocus) && (
                    <path d={cone(s.origin, s.target)} className="sight-cone" fill="url(#cone-fill)" />
                  )}
                  <line
                    x1={s.origin[0]}
                    y1={s.origin[1]}
                    x2={s.target[0]}
                    y2={s.target[1]}
                    className="sight-hit"
                    stroke="transparent"
                    strokeWidth="14"
                  />
                  <line
                    x1={s.origin[0]}
                    y1={s.origin[1]}
                    x2={s.target[0]}
                    y2={s.target[1]}
                    className="sight-line"
                    stroke={`url(#vg-${idx})`}
                    strokeWidth={s.first_blood ? 2.2 : 1.2}
                    strokeOpacity={s.first_blood ? 0.9 : 0.4}
                    strokeLinecap="round"
                  />
                  <g className="sight-target" transform={`translate(${s.target[0]} ${s.target[1]})`}>
                    <circle r={s.first_blood ? 6 : 4} fill="none" stroke="#ff8a7a" strokeWidth="1.3" />
                    <path d="M-9 0h5M4 0h5M0 -9v5M0 4v5" stroke="#ff8a7a" strokeWidth="1.2" />
                  </g>
                  {s.first_blood && (
                    <circle cx={s.origin[0]} cy={s.origin[1]} r="9" fill="none" stroke="#ff4655" strokeOpacity="0.45" />
                  )}
                  <circle cx={s.origin[0]} cy={s.origin[1]} r={s.first_blood ? 4.5 : 3} fill="#ff4655" stroke="#0b121a" strokeWidth="1.5" />
                  <title>
                    {s.player} / {s.callout} / R{s.round} / {s.peek ?? "unknown peek"}
                  </title>
                </g>
              );
            })}

          {/* Replay: utility */}
          {replayMode &&
            replayEvents
              .filter(
                (e) =>
                  e.type === "utility" &&
                  e.target_position &&
                  e.utility &&
                  enabled[e.utility] &&
                  time - e.time < (e.utility === "smoke" ? 15 : 5),
              )
              .map((e) => {
                const p = e.target_position!;
                const c = COLORS[e.utility!];
                const u = e.utility!;
                return (
                  <g key={e.id} className={`replay-util util-${u}`}>
                    {u === "smoke" && (
                      <>
                        <circle cx={p[0]} cy={p[1]} r="44" fill={c} fillOpacity="0.28" />
                        <circle cx={p[0]} cy={p[1]} r="44" fill="none" stroke={c} strokeOpacity="0.8" strokeWidth="1.5" />
                      </>
                    )}
                    {u === "molly" && (
                      <>
                        <circle cx={p[0]} cy={p[1]} r="34" fill="url(#molly-hatch)" />
                        <circle cx={p[0]} cy={p[1]} r="34" fill={c} fillOpacity="0.12" stroke={c} strokeWidth="1.5" />
                      </>
                    )}
                    {u === "recon" && (
                      <>
                        <circle cx={p[0]} cy={p[1]} r="48" fill="none" stroke={c} strokeDasharray="3 5" strokeWidth="1.6" />
                        <circle cx={p[0]} cy={p[1]} r="20" className="pulse-ring" fill="none" stroke={c} strokeWidth="1.6" />
                      </>
                    )}
                    {u === "flash" && (
                      <path
                        d={`M${p[0]} ${p[1] - 26}L${p[0] + 6} ${p[1] - 6}L${p[0] + 26} ${p[1]}L${p[0] + 6} ${p[1] + 6}L${p[0]} ${p[1] + 26}L${p[0] - 6} ${p[1] + 6}L${p[0] - 26} ${p[1]}L${p[0] - 6} ${p[1] - 6}Z`}
                        fill={c}
                        fillOpacity="0.55"
                        filter="url(#glow)"
                      />
                    )}
                    <circle cx={p[0]} cy={p[1]} r="4" fill={c} />
                    <title>
                      {e.player} · {u} · {e.time}s
                    </title>
                  </g>
                );
              })}

          {/* Replay: recent duel traces */}
          {replayMode &&
            recentKills.map((e) => (
              <line
                key={`k-${e.id}`}
                x1={e.position![0]}
                y1={e.position![1]}
                x2={e.target_position![0]}
                y2={e.target_position![1]}
                stroke={teamColor(e.team)}
                strokeWidth="2.4"
                strokeOpacity={1 - (time - e.time) / 2.5}
                filter="url(#glow)"
              />
            ))}

          {/* Replay: spike */}
          {replayMode && plant && (
            <g className="spike" transform={`translate(${plant.position![0]} ${plant.position![1]})`}>
              <circle r="22" className="pulse-ring spike-ring" fill="none" stroke="#ffd166" strokeWidth="2" />
              <path d="M0 -13L11 0L0 13L-11 0Z" fill="#ffd166" stroke="#0b121a" strokeWidth="2" />
              <text y="32" className="player-label spike-label">
                SPIKE
              </text>
            </g>
          )}

          {/* Replay: players */}
          {replayMode &&
            [...visiblePlayers.values()].map((e) => {
              const isDead = dead.has(e.player);
              const color = teamColor(e.team);
              const [x, y] = e.position!;
              return (
                <g key={e.player} className={`player-token ${isDead ? "dead" : ""}`} transform={`translate(${x} ${y})`}>
                  {isDead ? (
                    <path d="M-8 -8L8 8M8 -8L-8 8" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
                  ) : (
                    <>
                      <circle r="17" fill={color} fillOpacity="0.14" />
                      <circle r="12" fill="#0b121a" stroke={color} strokeWidth="2.6" />
                      <text y="4" className="token-agent">
                        {(e.agent ?? e.player ?? "?").slice(0, 2).toUpperCase()}
                      </text>
                    </>
                  )}
                  <text y={isDead ? -14 : -22} className="player-label">
                    {e.player}
                  </text>
                </g>
              );
            })}

          {/* Bind teleporter schematic cue */}
          {geometry.name === "Bind" && (
            <g className="bind-tp" aria-hidden="true">
              <circle cx="492" cy="420" r="34" fill="#3fb8ff" fillOpacity="0.06" stroke="#3fb8ff" strokeOpacity="0.45" strokeDasharray="4 4" />
              <circle cx="492" cy="420" r="18" fill="none" stroke="#3fb8ff" strokeOpacity="0.3" />
            </g>
          )}

          {/* Callouts */}
          {Object.entries(geometry.callouts).map(([name, [x, y]]) => {
            const label = name.toUpperCase();
            const w = label.length * 7.2 + 14;
            const yy = y + (name === "CT Spawn" ? 22 : name === "T Spawn" ? 14 : 0);
            return (
              <g key={name} className="callout-tag" transform={`translate(${x} ${yy})`}>
                <rect x={-w / 2} y="-10" width={w} height="17" rx="2" />
                <text y="2.5" className="callout">
                  {label}
                </text>
              </g>
            );
          })}
          <path d="M490 790l10-13 10 13" stroke={TEAM_COLORS.scouted} fill="none" strokeWidth="2" />
          <text x="500" y="810" className="spawn-label">
            ATTACKER SIDE
          </text>
        </g>
      </svg>

      {/* Broadcast-style replay HUD */}
      {replayMode && replay && (
        <>
          <div className="replay-hud" aria-hidden="true">
            <span className="hud-side scouted">
              {analysis.team}
              <b>{alive(true)}</b>
            </span>
            <span className="hud-clock">
              <small>R{replay.round}</small>
              {plant ? <em>PLANTED</em> : clock(time)}
            </span>
            <span className="hud-side other">
              <b>{alive(false)}</b>
              OPP
            </span>
          </div>
          {killFeed.length > 0 && (
            <ol className="kill-feed" aria-label="Kill feed">
              {killFeed.map((k) => (
                <li key={k.id} className={time - k.time < 2.5 ? "fresh" : ""}>
                  <span style={{ color: teamColor(k.team) }}>{k.player}</span>
                  <em>{k.weapon ?? "—"}</em>
                  <span style={{ color: teamColor(k.victim_team) }}>{k.victim}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      <div className="north" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeOpacity="0.35" />
          <path d="M12 3l3.5 9H8.5z" fill="#ff4655" />
          <path d="M12 21l-3.5-9h7z" fill="currentColor" fillOpacity="0.4" />
        </svg>
        N
      </div>

      <div className="map-tools">
        <button aria-label="Zoom in" title="Zoom in (+)" onClick={() => zoomAt(zoom + 0.25)}>
          <Plus size={15} />
        </button>
        <span className="zoom-readout" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <button aria-label="Zoom out" title="Zoom out (−)" onClick={() => zoomAt(zoom - 0.25)}>
          <Minus size={15} />
        </button>
        <button aria-label="Fit focus" title="Zoom to sites" onClick={() => zoomAt(1.35)}>
          <Maximize2 size={13} />
        </button>
        <button aria-label="Reset map view" title="Reset view (0)" onClick={resetView}>
          <RotateCcw size={14} />
        </button>
      </div>

      <div className="map-legend">
        {sightlines && (
          <>
            <span>
              <i className="legend-vector" /> OP sightline
            </span>
            <span>
              <i className="legend-dot" /> First blood
            </span>
          </>
        )}
        {replayMode ? (
          <>
            <span>
              <i className="legend-team" style={{ background: TEAM_COLORS.scouted }} /> {analysis.team}
            </span>
            <span>
              <i className="legend-team" style={{ background: TEAM_COLORS.other }} /> Opponent
            </span>
          </>
        ) : (
          activeUtils.map((u) => (
            <span key={u}>
              <i className="legend-util" style={{ background: COLORS[u] }} /> {u}
            </span>
          ))
        )}
        <span className="density-label">
          LOW <i /> HIGH
        </span>
      </div>

      {selectedVec && (
        <div className="map-selection" role="dialog" aria-label="Selected Operator sightline">
          <div className="sel-head">
            <Crosshair size={14} />
            <span>{selectedVec.first_blood ? "OPENING KILL" : "OP KILL"}</span>
            <button aria-label="Clear selection" onClick={() => setSelected(null)}>
              <X size={13} />
            </button>
          </div>
          <strong>{selectedVec.player}</strong>
          <dl>
            <div>
              <dt>Angle</dt>
              <dd>{selectedVec.callout}</dd>
            </div>
            <div>
              <dt>Round</dt>
              <dd>R{selectedVec.round}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>{selectedVec.time}s</dd>
            </div>
            <div>
              <dt>Peek</dt>
              <dd>{selectedVec.peek ?? "unknown"}</dd>
            </div>
          </dl>
          <small>{selectedVec.match_id}</small>
          {onInspect && (
            <button
              className="sel-replay"
              onClick={() => onInspect(selectedVec.id, selectedVec.match_id, selectedVec.round)}
            >
              <Play size={11} fill="currentColor" /> Replay this duel
            </button>
          )}
        </div>
      )}
    </div>
  );
}
