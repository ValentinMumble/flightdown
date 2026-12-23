/** The data of a flight log: everything Flightdown keeps, shared by the page and the API routes. */

export type HeliStatus = 'active' | 'grounded' | 'sold' | 'lost' | 'retired';

export interface Heli {
  id: string;
  /** As written in the log, emoji included ("M2 EVO 🟠"): two of the same model are two helis. */
  name: string;
  maker?: string;
  model?: string;
  /** Its slot in the chart palette (0 to 7): the heli keeps its colour in every chart. */
  color: number;
  status: HeliStatus;
  /** Day it was bought (YYYY-MM-DD), else its first sortie's. */
  acquired?: string;
  /** What it cost, in euros. */
  price?: number;
  /** Flight time of one pack, in seconds: the next sortie starts with it. */
  timer?: number;
  /** The packs it flies on, in words ("3S 450 mAh"). */
  battery?: string;
  /** Its size class, as makers sell it ("280", "micro"). */
  sizeClass?: string;
  /** The main rotor's diameter, in mm. */
  rotor?: number;
  /** What it weighs ready to fly, its pack in, in grams. */
  weight?: number;
  /** Flybarless gains, channel map, anything about its setup. */
  setup?: string;
  /** A link to a picture of it. */
  photo?: string;
  createdAt: string;
}

export interface Spot {
  id: string;
  name: string;
  emoji?: string;
  notes?: string;
  /** Where it is, in degrees (WGS 84, as GPS gives them). */
  lat?: number;
  lng?: number;
}

export interface BrokenPart {
  part: string;
  qty: number;
  /** "fixed on site", anything said about it. */
  note?: string;
}

/** What one EdgeTX log says, kept with its sortie. Its samples are stored apart (see TelemetrySeries). */
/** A way to turn over: a flip back or forward on the elevator, a roll (a side flip) left or right on the aileron. */
export type TurnWay = 'back' | 'front' | 'left' | 'right';

export interface TelemetryLog {
  id: string;
  /** The file it came from. */
  name: string;
  /** When the log starts (local time, YYYY-MM-DDTHH:MM:SS). */
  start?: string;
  /** Seconds from the first to the last sample. */
  duration: number;
  samples: number;
  /** Capacity used, from the Capa sensor or the current over time. */
  mAh?: number;
  /** The count it starts from, when the radio carried it on from the file before (it does while armed). */
  mAhFrom?: number;
  minVoltage?: number;
  /** The pack's volts at rest (under 3 A) in the first and last 3 s: a fresh pack starts high, a flown one where it
   * stopped. */
  startVoltage?: number;
  endVoltage?: number;
  /**
   * The pack's volts at rest once landed (the whole pack), typed in after the flight, on its last file: how a heli with
   * no telemetry (the K110S) tells what a pack has left.
   */
  landedVoltage?: number;
  /** Each cell's own volts at rest once landed, null for one not typed in yet: added up, they make `landedVoltage`. */
  landedCells?: (number | null)[];
  /**
   * The mAh the charger put back into the pack after the flight, typed in on its last file: what it really used, truer
   * than a count from an estimated current (the M2 EVO on OMP sends no current).
   */
  chargedMah?: number;
  maxCurrent?: number;
  /** The highest current held for 2 s (its average over them), A: what the pack gave for long, not in a punch. */
  heldCurrent?: number;
  avgCurrent?: number;
  minRssi?: number;
  /** The 6-position button pressed through the log (1 to 6): which pack it was, when packs are given buttons. */
  packButton?: number;
  /** Seconds with the motor on (CH3 off cut, else drawing 2 A or more): the time in the air, as the PACK timer's. */
  flying?: number;
  /** Seconds upside down: the collective held past the other side of hover under load (see invertedStretches). */
  inverted?: number;
  /** Whole flips and rolls, by the way they went (see flipCounts). */
  flips?: Partial<Record<TurnWay, number>>;
  /** The pack's resistance (mΩ, the whole pack): how far its volts fall an amp, over the whole flight. It climbs with age. */
  resistance?: number;
}

/** A log's samples, thinned to a few hundred points: seconds from the start, and one list per sensor. */
export interface TelemetrySeries {
  id: string;
  time: number[];
  channels: Record<string, number[]>;
}

export interface Sortie {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  heliId: string;
  spotId?: string;
  /** Flown indoors: a hall, a gym, at home. */
  indoor?: boolean;
  packs: number;
  /** Flight time of one pack, in seconds; null when not known. */
  timer: number | null;
  /** null when not known ("?" in the sheet). */
  crashes: number | null;
  /** When each crash happened (local time, YYYY-MM-DDTHH:MM:SS), when marked on a pack's timeline. */
  crashTimes?: string[];
  /** What caused each crash, in the order of `crashList`: the marked ones by time, then the ones only counted. */
  crashCauses?: string[];
  broken: BrokenPart[];
  /** Manoeuvres practised (see SKILLS). */
  skills: string[];
  notes: string;
  /** Photos, videos, a map. */
  links: string[];
  /**
   * Photos of the shared album (their ids) picked for this sortie. Left out, the sortie shows the album's photos taken
   * that day.
   */
  photos?: string[];
  telemetry: TelemetryLog[];
  /** The weather at its spot while it flew, filled in from Open-Meteo's history (outdoor sorties at a located spot). */
  weather?: SortieWeather;
  /** When it was written down: spares in stock only count the parts broken after their count. */
  loggedAt: string;
}

/** The weather at a sortie's spot over the hours it flew, from Open-Meteo's history. */
export interface SortieWeather {
  /** The spot it was read for: a sortie moved to another spot reads it again. */
  spotId: string;
  /** The hours it covers, the spot's local time, both counted (0 to 23): its logs', else 12 to 17. */
  from: number;
  to: number;
  /** The mean wind over those hours and the strongest gust, km/h at 10 m. */
  wind: number;
  gusts: number;
  /** The mean temperature, °C. */
  temp: number;
  /** Rain over those hours, mm. */
  rain: number;
  /** The mean cloud cover, %: missing from weather read before it was kept, which is read again. */
  cloud?: number;
}

export interface Spare {
  id: string;
  name: string;
  /** The heli it fits; none for a part that fits several. */
  heliId?: string;
  /** How many there were at countedAt: parts broken in sorties logged since then come off it. */
  count: number;
  countedAt: string;
  /** Below this, the part goes on the shopping list. */
  min: number;
  price?: number;
  url?: string;
  /** A link to a picture of it. */
  photo?: string;
}

/** One pack of a kind, for good: it keeps its number, and its logs and charts when it dies. */
export interface Pack {
  /** Its number in its kind, never given to another: "Gens Ace #3". */
  number: number;
  /** The radio's 6-position button it is picked with before a flight (1 to 6). */
  button?: number;
  /** The day it got that button (YYYY-MM-DD): a log on the button is this pack's from then on. */
  since?: string;
  /** The buttons it held before, each from its day until the day it moved on: its logs on them stay its own. */
  earlier?: {button: number; since?: string; until: string}[];
  /** The day it stopped holding a charge (YYYY-MM-DD): no longer flown, still counted. */
  dead?: string;
}

/** A kind of pack (one product), and its packs one by one. */
export interface Battery {
  id: string;
  name: string;
  cells: number;
  /** mAh */
  capacity: number;
  packs: Pack[];
  heliIds: string[];
  /** YYYY-MM-DD */
  bought?: string;
  notes?: string;
  /** A link to a photo of it, cut out of its white background as the helis' are. */
  photo?: string;
}

export interface Tip {
  id: string;
  title: string;
  body: string;
  heliId?: string;
}

/** Everything else in the hangar: the radio, a charger, a simulator. */
/** How a piece of gear left the hangar. */
export type GearGone = 'sold' | 'lost' | 'stolen';

export interface Gear {
  id: string;
  name: string;
  category: 'radio' | 'charger' | 'simulator' | 'other';
  /** Left out while it is still here. */
  gone?: GearGone;
  /** "4-in-1 module, AG01 Hall CNC gimbals". */
  details?: string;
  /** YYYY-MM-DD */
  since?: string;
  /** What it cost, in euros. */
  price?: number;
  notes?: string;
  /** A link to a photo of it, cut out of its white background as the helis' are. */
  photo?: string;
  /**
   * A radio's clock against the local time, in hours: 1 when it still keeps summer time after the clocks went back (the
   * TX16S's clock does not change by itself). Its logs' times are moved by it where they meet the real time: the hours
   * a sortie's weather is read for, the radio's changes since the last flight. Left out when on time.
   */
  clockAhead?: number;
}

export interface Doc {
  helis: Heli[];
  spots: Spot[];
  sorties: Sortie[];
  spares: Spare[];
  batteries: Battery[];
  tips: Tip[];
  gear: Gear[];
}

export type Kind = keyof Doc;

export const KINDS: Kind[] = ['helis', 'spots', 'sorties', 'spares', 'batteries', 'tips', 'gear'];

export type Item<K extends Kind> = Doc[K][number];

/** A change to the log, as the page sends it to the server. */
export type Change =
  | {type: 'put'; kind: Kind; item: {id: string}}
  /** Sets some fields of an item and takes others out, leaving the rest as the server has it. */
  | {type: 'patch'; kind: Kind; id: string; fields: Record<string, unknown>; drop?: string[]}
  | {type: 'delete'; kind: Kind; id: string}
  | {type: 'telemetry'; series: TelemetrySeries};

export const emptyDoc = (): Doc => ({
  helis: [],
  spots: [],
  sorties: [],
  spares: [],
  batteries: [],
  tips: [],
  gear: [],
});
