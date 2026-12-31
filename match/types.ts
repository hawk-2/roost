export interface Vec3 { x: number; y: number; z: number }
export interface MapInfo { id: string; geometry: string | null; name?: string }
/** Side in a round. */
export type Side = 'attack' | 'defense' | 'unknown';
/** Team name from the replay ("Blue", "Red"), an inferred "Team 1"/"Team 2", or "unknown". Older output used a side here. */
export type Team = string;
export interface Player { player_id: string; character_guids: number[]; team: Team; agent: string | null }
export interface Track {
  t_ms: number[]; x: number[]; y: number[]; z: number[]; yaw: number[]; pitch: number[];
  /** Above z, in cm. Older clips leave it out. */
  eye_height?: number[];
  stance?: ('stand' | 'crouch' | 'unknown')[];
}
/** `hit` and `error_deg` come from parser shot events (schema 12+); damage-only clips leave them out. */
export interface Shot { t_ms: number; player_id: string; eye: Vec3; directions: Vec3[]; weapon: string | null; hit?: boolean | null; error_deg?: number | null; error_yaw_deg?: number | null; error_pitch_deg?: number | null }
export interface Hit { t_ms: number; attacker_id: string; victim_id: string; damage: number; killed: boolean; bone?: string | null; impact?: Vec3 | null }
/** error_yaw_deg > 0: head is right of the crosshair; error_pitch_deg > 0: head is above it. */
export interface Aim { t_ms: number[]; error_deg: number[]; error_yaw_deg?: number[]; error_pitch_deg?: number[]; reaction_ms?: number | null; engagement?: Engagement }
/** The turn onto an opponent. Overshoot is 0 when the crosshair stayed within a head of the target. */
export interface Flick {
  onset_ms: number; turned_deg: number; target_moved_deg: number;
  overshoot_deg: number; overshoot_heads: number; overshoot_side: 'left' | 'right' | null;
  /** From the onset. Null: never settled. */
  settle_ms: number | null;
  fired_early: boolean;
}
/** Why there is or isn't a reaction time. See schemas/duel-clip.schema.json. */
export type Reaction = 'measured' | 'pre_aimed' | 'already_turning' | 'no_turn' | 'no_sight' | 'no_map';
/** How one player aimed in one duel, up to their first shot. `_heads` counts head radii at that distance. */
export interface Engagement {
  duel_id: string; player_id: string; opponent_id: string; round: number | null; weapon: string;
  first_shot_ms: number; hit: boolean; distance_m: number; first_shot_error_deg: number; first_shot_error_heads: number;
  first_sight_ms: number | null; placement_deg: number | null; placement_heads: number | null;
  reaction: Reaction; reaction_ms: number | null; flick: Flick | null;
}
export interface DuelClip {
  schema: 'vra.duel-clip'; version: 1; duel_id: string; map: MapInfo; round: number | null;
  start_ms: number; end_ms: number; key_ms: number; subject_id: string; opponent_id: string;
  players: Player[]; tracks: Record<string, Track>; shots: Shot[]; hits: Hit[];
  outcome: { winner_id: string | null; killed: boolean }; aim?: Record<string, Aim> | null; first_sight_ms?: number | null;
  /** When to start watching each player, by player_id. */
  approach_ms?: Record<string, number>;
  /** By player_id: what they had in their hands and since when. A gun by name, "Melee", "Spike" or "Ability"; null is empty hands. Older clips leave it out. */
  held?: Record<string, { t_ms: number; item: string | null }[]>;
  /** By player_id: how far they were scoped in and since when. 0 is not at all, 2 a sniper's second zoom. Older clips leave it out. */
  zoomed?: Record<string, { t_ms: number; level: number }[]>;
  /** By player_id: from when until when they reloaded. Older clips leave it out. */
  reloading?: Record<string, [number, number][]>;
  /** Everyone else who was alive at some point in the clip. Older clips leave it out. */
  others?: Bystander[];
  /** Gunshots in the clip that aren't part of the duel, whoever fired them. */
  other_shots?: Shot[];
}
export interface Bystander {
  player: Player; track: Track; held: { t_ms: number; item: string | null }[];
  /** When they were alive, from and until. */
  alive: [number, number][];
}
export interface Match {
  schema: 'vra.match'; version: 1;
  source: { file: string; sha256: string; replay_build: string; duration_ms: number; parser_version: string };
  map: MapInfo; players: Player[];
  rounds: {
    number: number; start_ms: number; end_ms: number; winner_team: Side; end_reason?: string | null;
    winner_team_name?: string | null; sides?: Record<string, Side>;
  }[];
  duels: { duel_id: string; round: number | null; start_ms: number; end_ms: number; key_ms: number; first_sight_ms?: number | null; approach_ms?: Record<string, number>; subject_id: string; opponent_id: string; winner_id: string | null; lost_round?: boolean | null; importance: number; clip: string }[];
  stats: Record<string, Record<string, unknown>>; warnings: string[];
  overview?: string;
  insights?: string;
  report?: string;
  findings?: string;
  terrain?: string;
  utility?: string;
}

export interface OverviewTrack { x: (number | null)[]; y: (number | null)[]; yaw: (number | null)[] }
export interface OverviewEvent { t_ms: number; kind: 'hit' | 'kill'; attacker_id: string; victim_id: string; duel_id: string | null; at?: Vec3 | null }
export interface Overview {
  schema: 'vra.overview'; version: 1; sample_ms: number; start_ms: number; end_ms: number;
  bounds: { min_x: number; max_x: number; min_y: number; max_y: number };
  players: Player[]; tracks: Record<string, OverviewTrack>; events: OverviewEvent[];
}

/** A spot on the map, without height. */
export interface Place { x: number; y: number }

export interface InsightKill {
  t_ms: number; round: number | null; attacker_id: string | null; victim_id: string | null;
  /** The gun, or "Melee". Null for abilities, falls and the spike. */
  weapon: string | null;
  headshot: boolean | null; distance_m: number | null; attacker_at: Place | null; victim_at: Place | null;
}
/** One player with one gun, over the whole match. */
export interface WeaponRow {
  player_id: string; weapon: string; kills: number; damage: number; shots: number; shots_hit: number;
  head_hits: number; body_hits: number; leg_hits: number;
}
/** A gunshot fired during a duel. `n` is that player's shot number in the duel, from 1. */
export interface DuelShot {
  duel_id: string; player_id: string; t_ms: number; round: number | null; n: number; weapon: string; hit: boolean;
  distance_m: number;
  /** Angle from the crosshair to the opponent's head. Yaw > 0: head is to the right; pitch > 0: head is above. */
  error_deg: number; error_yaw_deg: number; error_pitch_deg: number;
}
export interface CastEffect { stat: string; value: number; targets: { player_id: string; value: number }[] }
export type AbilitySlot = 'C' | 'Q' | 'E' | 'X';
export interface Cast {
  t_ms: number; round: number; player_id: string; slot: AbilitySlot;
  /** Used before the barriers dropped. */
  buy_phase: boolean;
  at: Place | null; effects: CastEffect[];
  /** Left out when it can't be judged, and by older results. */
  impact?: CastImpact;
}
/** What a cast achieved. The rules are in docs/utility-impact.md. */
export type CastVerdict = 'strong' | 'some' | 'maybe' | 'none' | 'hurt';
export interface CastDid { kind: string; player_ids: string[]; value: number | null; inferred: boolean }
export interface CastImpact {
  verdict: CastVerdict; did: CastDid[];
  /** The team's other rounds on this side that got as far, and those where an enemy would have met the same use. */
  elsewhere: { rounds: number[]; met: number[] } | null;
}
/** What a player had when the barriers dropped. */
export interface Loadout {
  player_id: string; credits_start: number | null; credits_left: number | null;
  /** Price of the guns and shield held, including ones kept or dropped by a teammate. */
  loadout_value: number;
  primary: string | null; sidearm: string | null; shield: string | null;
}
export interface SpikeRow {
  round: number; planted_ms: number; planter_id: string | null; site: 'A' | 'B' | 'C' | null; at: Place | null;
  defused_ms: number | null; exploded_ms: number | null;
}
export interface Insights {
  schema: 'vra.insights'; version: 1;
  kills: InsightKill[]; weapons: WeaponRow[]; shots: DuelShot[]; casts: Cast[];
  economy: { round: number; players: Loadout[] }[]; spikes: SpikeRow[];
  /** Older results leave it out. */
  engagements?: Engagement[];
}

/** Something to draw on the map for a finding. */
export type FindingMark =
  /** An angle or a line of sight. For "teammate", `player_id` is who cleared it. */
  | { type: 'line'; from: Place; to: Place; state: 'unchecked' | 'checked' | 'teammate'; player_id: string | null }
  | { type: 'spot'; at: Place; state: 'stood' | 'better' | 'enemy' | 'seen' | 'trap'; player_id: string | null }
  /** A walk. Results from before enemies' walks leave out whose it was: a teammate's. */
  | { type: 'path'; points: Place[]; state?: 'teammate' | 'enemy' | 'quiet' | 'loud'; player_id?: string }
  /** A sound the player made. `radius` is about how far it carried, in game units. */
  | { type: 'sound'; at: Place; radius: number }
  /** A corner to clear, by its place in the order, from 1. `at` is at head height. */
  | { type: 'step'; at: Vec3; order: number; name: string }
  /** Where the crosshair should have been, at head height, and when. */
  | { type: 'aim'; at: Vec3; t_ms: number };
/** What a player could have done better, or did well, at one moment. */
export interface Finding {
  id: string;
  /** Stable name. The list grows, so an unknown one gets its topic's icon. */
  kind: string;
  topic: 'angle' | 'choice' | 'aim'; tone: 'fix' | 'good' | 'info';
  player_id: string; opponent_id: string | null; round: number | null; duel_id: string | null;
  /** When to stop the replay, and when it was over if it lasted. */
  t_ms: number; until_ms: number | null;
  /** 0 to 1. */
  severity: number;
  title: string; detail: string;
  /** What to do instead. */
  better: string | null;
  /** Why it happened, the main cause first. `player_id` is whose doing it was: null for nobody's. */
  reasons?: { player_id: string | null; text: string }[];
  numbers: Record<string, number>; marks: FindingMark[];
}
/** What happened around one death, for the coach to ask its questions of. Null is unknown. The shape is in schemas/findings.schema.json. */
export interface DeathFacts {
  round: number; t_ms: number; player_id: string; killer_id: string | null; duel_id: string | null;
  /** Null for a death that wasn't by a gun or a knife. */
  weapon: string | null; wallbang: boolean | null;
  /** The first hit of the fight that ended it. */
  hit_ms: number;
  flashed: boolean; enemy_blinded: boolean | null;
  /** Just before that hit. "none" is a knife, an ability or the spike in hand. */
  gun: 'ready' | 'drawing' | 'reloading' | 'empty' | 'none' | null;
  /** What was in their hands then: a gun by name, "Melee", "Spike" or "Ability". */
  item?: string | null;
  first_shot: { t_ms: number; weapon: string | null; speed_mps: number | null } | null;
  /** The player's own last kill, in the 5 s before. */
  own_kill: { ago_s: number; moved_m: number; victim_id: string | null } | null;
  /** How long before the fight the killer had taken a teammate, within 5 s. */
  mate_killed_ago_s: number | null;
  mates_alive: number;
  /** What was left of each ability as the enemy came into view. Astra's stars are "passive". */
  charges: Partial<Record<AbilitySlot | 'passive', number>> | null;
  lurking: boolean | null;
  /** Living enemies on the player's own screen in the last 3 s. `new` when no teammate had seen them in the 15 s before. Older results leave it out. */
  found?: { player_id: string; at: Vec3; new: boolean }[] | null;
  /** Null when the two never saw each other, or without a mesh of the map. */
  fight: FightFacts | null;
}
/** `out` is where they came into the player's view after that, if they did. */
export interface LastSeen { ago_s: number; at: Vec3; out: Vec3 | null }
export interface FightFacts {
  seen_ms: number;
  /** Whether the player walked into view, and whether the enemy did. */
  stepped: boolean; came: boolean;
  /** Degrees from the crosshair to the enemy as they came into view. */
  off_deg: number;
  you_at: Vec3; enemy_at: Vec3;
  /** How long before the player, or a teammate, had last seen this enemy, within 5 s. */
  own_saw_s: number | null; team_saw_s: number | null;
  /** Whether both were in the same place then. */
  same_angle: boolean | null;
  /** The killer's sniper had been seen or fired from there earlier in the round. */
  sniper_known: boolean;
  /** For how long the enemy's steps could be heard in the 5 s before. */
  heard_s: number;
  /** How soon a teammate could have shot at the killer, and been with the player. */
  trade_s: number | null; mate_walk_s: number | null; mate_id: string | null;
  others_watching: { player_id: string; ms: number; last_seen?: LastSeen | null }[];
  /** Where the player or their team last had the killer on screen, 2 to 12 s before the fight. */
  last_seen?: LastSeen | null;
  /** What each living teammate had left of each ability. */
  mates?: { player_id: string; charges: DeathFacts['charges'] }[];
  /** A sidestep around the corner they met at, from hidden to seeing the enemy, at eye height. Null without such a corner. */
  peek?: { from: Vec3; to: Vec3; /** The last place still out of sight on the way. Older results leave it out. */ edge?: Vec3 } | null;
  /** A run back to where the killer couldn't see them. */
  cover_s: number | null;
  /** When two enemies first had the player on screen at once: how long before the first hit, and the closest cover from all of them within 5 m. Older results leave it out. */
  double?: { before_hit_s: number; cover_s: number | null; cover_at: Vec3 | null } | null;
  enemy_reloading: boolean;
  /** The known spot the killer was at. */
  spot: { name: string; common: boolean; m: number } | null;
  /** They had fought from here on this side before, and the enemy came with an ability or a second player. */
  again: { round: number; ability: string | null; second_id: string | null } | null;
}
/** Results from before the decision tree leave out `deaths`. */
export interface Findings { schema: 'vra.findings'; version: 1; findings: Finding[]; deaths?: DeathFacts[] }

/** Floor heights where players walked. Cell i covers x[i]*cell to (x[i]+1)*cell, and y likewise. */
export interface Terrain { schema: 'vra.terrain'; version: 1; cell: number; x: number[]; y: number[]; z: number[] }

export type UtilityKind = 'projectile' | 'smoke' | 'wall' | 'barrier' | 'fire' | 'field' | 'flash' | 'blast' | 'trap' | 'summon';
/** One thing an ability put on the map. */
export interface UtilityItem {
  id: string;
  player_id: string;
  slot: 'C' | 'Q' | 'E' | 'X';
  ability: string;
  kind: UtilityKind;
  start_ms: number;
  end_ms: number;
  at: Vec3;
  yaw?: number;
  /** Time, x, y, z, yaw. */
  path?: [number, number, number, number, number][];
  /** When it blinded. */
  pop_ms?: number;
  radius?: number;
  /** Ground it covers, each patch from its own time on. */
  cells?: { t_ms: number; z: number; hull: [number, number][] }[];
  /** A wall's points, each with the time it went up: time, x, y, z. */
  line?: [number, number, number, number][];
  height?: number | null;
  /** Width, thickness and height of a block facing `yaw`. */
  size?: [number, number, number];
  switches?: [number, boolean][];
  /** What the replay doesn't record. `published_size` is the game's own number; the others are guesses. */
  estimated?: ('path' | 'size' | 'published_size')[];
}
export interface UtilityEffect { player_id: string; start_ms: number; end_ms: number; utility_id: string | null }
export interface Utility { schema: 'vra.utility'; version: 1; items: UtilityItem[]; blinds: UtilityEffect[]; concusses: UtilityEffect[]; damages: { player_id: string; t_ms: number; damage: number; utility_id: string }[] }

/** Counts behind a rate, such as rounds played and won. */
export interface PlayedWon { played: number; won: number }
export interface ReportSide {
  rounds: number; rounds_won: number; kills: number; deaths: number; assists: number;
  kast: number | null; adr: number | null; first_kills: number; first_deaths: number;
}
export interface ReportRoundRow { round: number; kills: number; deaths: number; assists: number; damage: number; score: number | null; kast: boolean; survived: boolean }
export interface ReportPlayer {
  player_id: string;
  rounds: number; score: number | null; acs: number | null;
  kills: number; deaths: number; assists: number; plus_minus: number; kd: number | null;
  /** Share of rounds with a kill, an assist, survival or a traded death. */
  kast: number | null;
  adr: number | null; damage_delta: number | null; headshot_rate: number | null;
  hits: { head: number; body: number; legs: number };
  first_kills: number; first_deaths: number;
  /** Rounds with exactly that many kills, keyed "2" to "5". */
  multikills: Record<string, number>;
  clutches: PlayedWon & { by_size: (PlayedWon & { enemies: number })[] };
  trades: {
    kills: number; deaths_traded: number; deaths_untraded: number;
    /** Teammates who died with this player near enough to answer, how often they fought the killer, and how often they won. */
    chances: number; tried: number; succeeded: number;
    /** The same with the roles swapped: this player's deaths, and the teammates near them. */
    deaths_near: number; deaths_tried: number; deaths_near_traded: number;
  };
  plants: number; defuses: number;
  /** Damage per 1,000 credits spent. */
  econ_rating: number | null;
  sides: { attack?: Partial<ReportSide>; defense?: Partial<ReportSide> };
  by_round: ReportRoundRow[];
  positioning?: {
    /** Middle distance to the nearest teammate, in metres. */
    teammate_m: number | null; teammate_m_at_death: number | null; deaths_alone: number; deaths_with_teammates: number;
    kill_range_m: number | null; death_range_m: number | null; distance_m: number | null; alive_s: number | null;
    death_spots: { x: number; y: number; side: string; deaths: number; rounds: number[] }[];
  };
  movement?: {
    shots: number; moving_rate: number | null; crouched_rate: number | null;
    moving: ShotSplit; still: ShotSplit; crouched: ShotSplit; standing: ShotSplit;
    /** First shots only. */
    opening: { still: ShotSplit; moving: ShotSplit };
  };
}
export interface ShotSplit { shots: number; hits: number; accuracy: number | null }
export interface ReportEvent {
  t_ms: number;
  /** Counts from the barriers dropping. */
  clock_ms: number | null;
  kind: 'kill' | 'death' | 'plant' | 'defuse' | 'explode' | 'revive';
  player_id: string | null; victim_id: string | null; assist_ids: string[];
  weapon: string | null; headshot: boolean | null;
  /** The round's first kill. */
  first: boolean;
  /** Index in the same list of the kill this one avenged. */
  trades_event: number | null;
  /** Players left per team after this event. */
  alive: Record<string, number>;
  duel_id: string | null;
  wallbang?: boolean | null;
  /** Only on kills and deaths. */
  death?: DeathDetail | null;
}
export type DeathTag = 'first' | 'untraded' | 'isolated' | 'threw_lead' | 'last_alive';
export interface DeathDetail {
  tags: DeathTag[]; teammate_m: number | null; traded: boolean;
  /** Teammates close enough to answer, and those who fought the killer. */
  near_ids: string[]; tried_ids: string[];
}
export interface ReportRound {
  round: number; live_ms: number | null; end_ms: number; winner: string | null; end_reason: string | null;
  buys: { team: string; loadout_avg: number | null; buy: 'pistol' | 'eco' | 'half' | 'full' | null }[];
  events: ReportEvent[];
  /** The losing team's biggest lead in players. `chance` is an estimate. */
  lost_from?: { team: string; lead: number; chance: number; t_ms: number } | null;
  clutches: { player_id: string; enemies: number; won: boolean; t_ms: number }[];
  multikills: { player_id: string; kills: number }[];
  /** "ace", "clutch", "flawless", "thrifty"; more may come. */
  highlights: string[];
  /** What the attackers ran, and how the defense stood. Results from before it was worked out have none. */
  play?: RoundPlay | null;
}

export type PhaseOutcome = 'planted' | 'won' | 'wiped' | 'forced_off' | 'fake' | 'pulled_out' | 'time';
export type AttackRole = 'entry' | 'group' | 'split' | 'lurk' | 'fake' | 'late' | 'out';
export type DefenseRole = 'anchor' | 'rotate' | 'stack' | 'flank' | 'push';
export interface PlayPhase {
  kind: 'default' | 'mid' | 'show' | 'hit'; site: string | null; from_ms: number; to_ms: number;
  entrances: { name: string; player_ids: string[] }[];
  util: number; lost: number; killed: number; damage_taken: number; on_site: number;
  outcome: PhaseOutcome | null; certainty: 'clear' | 'likely' | 'unclear'; reasons: string[];
}
export interface PlayGroup { area: string; player_ids: string[] }
/** Where everyone stood at one moment. `split` counts the attackers by area, such as "4-1". */
export interface PlayPositions { t_ms: number; label: string; split: string; attack: PlayGroup[]; defense: PlayGroup[] }
export interface RoundPlay {
  title: string; summary: string; attackers: string;
  style: 'execute' | 'split' | 'rush' | 'default' | 'contact' | 'picks' | 'none';
  site: string | null;
  phases: PlayPhase[]; positions: PlayPositions[];
  roles: { player_id: string; role: AttackRole; area: string | null; with: string[]; until_ms: number | null }[];
  defense: {
    setup: string | null; retake: boolean;
    rotated: { player_id: string; from: string; to: string; t_ms: number }[];
    roles: { player_id: string; role: DefenseRole; area: string | null }[];
  } | null;
}
export interface ReportMatchup { player_id: string; opponent_id: string; kills: number; deaths: number; damage: number; damage_taken: number }
export type InsightUnit = 'rate' | 'count' | 'per_round' | 'metres' | 'degrees' | 'ms' | 'heads';
export interface EvidenceRef { round: number | null; t_ms: number | null; duel_id: string | null }
export interface Insight {
  id: string;
  /** Stable name of the finding. The list grows, so an unknown one gets a default icon. */
  kind: string;
  player_id: string; tone: 'fix' | 'strength'; severity: number; title: string; detail: string;
  value: number | null; lobby: number | null; unit: InsightUnit;
  count: number | null; of: number | null; refs: EvidenceRef[];
  /** Who it is about, for "nemesis". */
  opponent_id?: string | null;
}
export type MeasureSection = 'duels' | 'team' | 'abilities';
/** One thing measured for one player, whether or not it was worth a tip. */
export interface Measure {
  player_id: string; section: MeasureSection;
  /** Stable name. The list grows, so an unknown one is left out. */
  kind: string;
  value: number;
  /** The other players' number, or for "leads_lost" the teammates'. */
  lobby: number | null;
  unit: InsightUnit;
  /** Cases it happened in, for a rate. */
  count: number | null;
  /** Cases it rests on. */
  of: number;
  /** Against `lobby`. "thin" is too few cases to say. */
  verdict: 'worse' | 'better' | 'even' | 'thin';
  refs: EvidenceRef[];
}
export interface Report {
  schema: 'vra.report'; version: 1;
  teams: { team: string; rounds_won: number; won: boolean; attack: PlayedWon; defense: PlayedWon }[];
  /** Best combat score first. */
  players: ReportPlayer[];
  rounds: ReportRound[]; matchups: ReportMatchup[]; insights: Insight[];
  /** Missing from results made before these were measured. */
  measures?: Measure[];
}

/** Whether a number is good or bad, for its colour. */
export type Tone = 'good' | 'bad';

/** One explanation, with the kind of mistake behind it, such as `uncleared`. */
export interface ExplainedStep { cause: string; wrong: string; instead: string; marks: FindingMark[] }

/** A death with nothing to teach. `good` says why. */
export interface SparedStep { cause: null; good: string }

/** By the time of the death each is about. */
export type Steps = ReadonlyMap<number, ExplainedStep | SparedStep>;

/** Something to draw on the map for a tip. */
export type PlanMark = FindingMark
  | { type: 'smoke'; at: Place; radius: number }
  /** A place enemies stand. `order` is the order to clear them in, from 1. `seen` counts the rounds of this match an enemy stood there; null when only guides call it common. */
  | { type: 'common'; at: Place; name: string; order: number | null; seen: { count: number; of: number } | null }
  /** Where to be instead. */
  | { type: 'stand'; at: Place; name: string };

/** A peek to act out in the duel of the example: around the corner the player really met the enemy at. */
export interface PeekDemo {
  from: Vec3; to: Vec3;
  /** When the enemy came into view. */
  seen_ms: number;
  gun: string;
  /** Against a sniper: the gun to make them fire first, how long until it fires again, and the last place out of their sight. */
  bait?: { weapon: string; again_ms: number; edge: Vec3 };
}
