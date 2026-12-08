/**
 * The radios Flightdown draws: the TX16S (480 × 272) and the GX10 (320 × 240). EdgeTX 2.12 builds a 320-wide radio with
 * every layout size scaled to 0.8 (LAYOUT_SCALE in etx_lv_theme.h: (x × 8 + 5) / 10, whole), its small fonts (fonts/lvgl/sml:
 * 13 px standard where the TX16S has 16), and tells Lua lvgl.LCD_SCALE = 0.8; a widget scales nothing by itself.
 */
export type RadioKind = 'tx16s' | 'gx10';

export interface RadioProfile {
  kind: RadioKind;
  name: string;
  /** What getVersion() names the radio. */
  target: string;
  screen: {width: number; height: number};
  /** EdgeTX's LAYOUT_SCALE: a TX16S size as this radio has it. */
  scale: (size: number) => number;
  /** lvgl.LCD_SCALE as Lua reads it. */
  lcdScale: number;
  /** Each font's height in pixels, by its number: standard, bold, tiny, small, mid, double, XXL. */
  fonts: number[];
  /** A top bar slot's width (TOPBAR_ZONE_WIDTH). */
  topbarSlot: number;
  /** The switches where they sit, seen from the front, as the Radio tab lays them out: left side, then right. */
  sides: {left: string[]; right: string[]};
  /** Switches with two positions, and those of them that spring back. */
  twoPositions: string[];
  momentary: string[];
  /** The 6-position buttons' name on this radio: the GX10's six RGB buttons stand in for them. */
  buttons: string;
}

const same = (size: number) => size;
const eightTenths = (size: number) => Math.trunc((size * 8 + 5) / 10);

export const RADIOS: Record<RadioKind, RadioProfile> = {
  tx16s: {
    kind: 'tx16s',
    name: 'TX16S',
    target: 'tx16s',
    screen: {width: 480, height: 272},
    scale: same,
    lcdScale: 1,
    fonts: [16, 16, 9, 13, 24, 32, 64],
    topbarSlot: 74,
    sides: {left: ['SE', 'SF', 'SA', 'SB'], right: ['SG', 'SH', 'SC', 'SD']},
    twoPositions: ['SF', 'SH'],
    momentary: ['SH'],
    buttons: '6-position buttons',
  },
  gx10: {
    kind: 'gx10',
    name: 'GX10',
    target: 'gx10',
    screen: {width: 320, height: 240},
    scale: eightTenths,
    lcdScale: 0.8,
    fonts: [13, 13, 8, 10, 19, 25, 51],
    topbarSlot: eightTenths(70),
    // As RadioMaster's quick start guide draws it, seen from the front: on each shoulder two 3-way toggles (SE outside,
    // SB inside on the left; SC inside, SF outside on the right) over a button (SA, SD); SG and SH spring back at the
    // back, under the index fingers (SG left).
    sides: {left: ['SE', 'SB', 'SA', 'SG'], right: ['SC', 'SF', 'SD', 'SH']},
    twoPositions: ['SA', 'SD', 'SG', 'SH'],
    momentary: ['SA', 'SD', 'SG', 'SH'],
    buttons: 'SW1 to SW6',
  },
};

/** A radio by its kind: the GX10 when none was picked (the TX16S flew its last on 8 Dec 2026). */
export const radioOf = (kind: string | undefined): RadioProfile => RADIOS[kind as RadioKind] ?? RADIOS.gx10;
