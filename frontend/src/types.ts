export type MapName = "Ascent" | "Haven" | "Bind";
export type Utility = "smoke" | "flash" | "recon" | "molly";
export type Point = [number, number];
export interface Geometry {
  name: MapName;
  sites: Record<string, Point>;
  callouts: Record<string, Point>;
}
export interface Match {
  id: string;
  map: MapName;
  teams: string[];
  rounds: number;
  events: number;
  score: Record<string, number>;
  source: string[];
}
export interface MatchEvent {
  id: string;
  match_id: string;
  map: MapName;
  round: number;
  time: number;
  type: string;
  team: string | null;
  player: string | null;
  agent: string | null;
  side: string | null;
  position: Point | null;
  target_position: Point | null;
  victim: string | null;
  victim_team: string | null;
  weapon: string | null;
  utility: Utility | null;
  winner: string | null;
  site: string | null;
  peek: string | null;
  affected: string[];
}
export interface Replay {
  match_id: string;
  round: number;
  map: MapName;
  duration: number;
  events: MatchEvent[];
}
export interface Round {
  match_id: string;
  round: number;
  winner: string | null;
  site: string | null;
  planted_at: number | null;
  duration: number;
  events: number;
  side: string | null;
}
export interface Sightline {
  id: string;
  match_id: string;
  round: number;
  time: number;
  player: string;
  origin: Point;
  target: Point;
  callout: string;
  peek: string | null;
  first_blood: boolean;
}
export interface Lineup {
  id: string;
  match_id: string;
  round: number;
  player: string;
  site: string;
  origin: Point;
  target: Point;
  delay: number;
}
export interface Economy {
  match_id: string;
  round: number;
  operators: number;
  purchases: number;
  median_equipment: number | null;
  low_buy: boolean;
  players: string[];
}
export interface Analysis {
  map: MapName;
  team: string;
  matches: number;
  rounds: number;
  events: number;
  completed_rounds: number;
  win_rate: number | null;
  source: string[];
  utility: {
    total: number;
    counts: Record<Utility, number>;
    heatmaps: Record<
      Utility,
      {
        bins: number;
        count: number;
        peak: number;
        cells: { x: number; y: number; value: number; count: number }[];
      }
    >;
    flash_casts: number;
    observable_flashes: number;
    converted_flashes: number;
    flash_conversion: number | null;
    retake_count: number;
    retake_median: number | null;
    retake_p75: number | null;
    retakes: {
      match_id: string;
      round: number;
      delay: number;
      site: string;
      event_id: string;
    }[];
    lineups: Lineup[];
    flash_evidence: {
      flash_id: string;
      kill_id: string;
      round: number;
      match_id: string;
    }[];
  };
  operator: {
    kills: number;
    first_bloods: number;
    first_blood_rate: number | null;
    op_rounds: number;
    economy_rounds: number;
    presence_rate: number | null;
    purchases: number;
    low_buy_op_rounds: number;
    aggressive: number;
    passive: number;
    known_peeks: number;
    aggression_rate: number | null;
    sightlines: Sightline[];
    preferences: { callout: string; count: number }[];
    players: {
      player: string;
      agent: string;
      op_rounds: number;
      op_kills: number;
      first_bloods: number;
    }[];
    economy: Economy[];
  };
  round_timeline: Round[];
  definitions: Record<string, string>;
}
export interface ScoutCard {
  tag: string;
  title: string;
  body: string;
  evidence: string;
  event_ids: string[];
  event_refs: { id: string; match_id: string; round: number }[];
}
export interface Brief {
  title: string;
  team: string;
  map: MapName;
  mode: string;
  narrative: string | null;
  warning: string | null;
  rounds: number;
  matches: number;
  source: string[];
  cards: ScoutCard[];
  limitations: string[];
}
