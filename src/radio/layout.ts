import type {LayoutOptions} from './card';
import {RADIOS, type RadioProfile} from './radios';

/**
 * Where EdgeTX 2.12 puts a screen's widgets, from its source: each layout's zones in 60ths of the main view, and the main
 * view what the top bar, the sliders, the trims and the flight mode leave of the screen. Sizes are the TX16S's (480 ×
 * 272), scaled for a smaller radio as EdgeTX scales them (radios.ts: the GX10 at 0.8).
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The sizes the layouts are made of, on `radio`. */
export function sizesOf(radio: RadioProfile = RADIOS.tx16s) {
  const scale = radio.scale;
  const topBar = scale(45);
  const slot = radio.topbarSlot;
  const left = scale(47);
  return {
    screen: radio.screen,
    /** The bars of the side and bottom sliders, and the trims: a 15 px icon (scaled to an odd size) and a pixel each side. */
    sliderBar: (scale(15) & 0xfffe) + 1 + 2,
    fontHeight: scale(21),
    topBar,
    /** The margin round the main view once a slider, trim or the flight mode shows. */
    margin: scale(8),
    topbarLeft: left,
    topbarSlot: slot,
    topbarGap: scale(2),
    topbarInset: scale(3),
    topbarSlots: Math.floor((radio.screen.width - left - 1 + slot / 2) / slot),
  };
}

const TX16S = sizesOf();
export const TOP_BAR = TX16S.topBar;
export const TOPBAR_SLOTS = TX16S.topbarSlots;

/** Each layout's zones: x, y, width, height in 60ths, in the order the model file numbers them. */
export const LAYOUTS: Record<string, [number, number, number, number][]> = {
  Layout1x1: [[0, 0, 60, 60]],
  Layout1x1AM: [[0, 0, 60, 60]],
  Layout1P2: [
    [0, 0, 60, 30],
    [0, 30, 60, 15],
    [0, 45, 60, 15],
  ],
  Layout1P3: [
    [0, 0, 30, 60],
    [30, 0, 30, 20],
    [30, 20, 30, 20],
    [30, 40, 30, 20],
  ],
  Layout1P4: [
    [0, 0, 30, 60],
    [30, 0, 30, 15],
    [30, 15, 30, 15],
    [30, 30, 30, 15],
    [30, 45, 30, 15],
  ],
  Layout1x2: [
    [0, 0, 60, 30],
    [0, 30, 60, 30],
  ],
  Layout1x3: [
    [0, 0, 60, 20],
    [0, 20, 60, 20],
    [0, 40, 60, 20],
  ],
  Layout1x4: [
    [0, 0, 60, 15],
    [0, 15, 60, 15],
    [0, 30, 60, 15],
    [0, 45, 60, 15],
  ],
  Layout1x6: [
    [0, 0, 60, 10],
    [0, 10, 60, 10],
    [0, 20, 60, 10],
    [0, 30, 60, 10],
    [0, 40, 60, 10],
    [0, 50, 60, 10],
  ],
  // The right zone first: EdgeTX keeps the order of its older layouts.
  Layout2P1: [
    [30, 0, 30, 60],
    [0, 0, 30, 30],
    [0, 30, 30, 30],
  ],
  Layout2P3: [
    [0, 0, 30, 30],
    [0, 30, 30, 30],
    [30, 0, 30, 20],
    [30, 20, 30, 20],
    [30, 40, 30, 20],
  ],
  Layout2x1: [
    [0, 0, 30, 60],
    [30, 0, 30, 60],
  ],
  Layout2x2: [
    [0, 0, 30, 30],
    [0, 30, 30, 30],
    [30, 0, 30, 30],
    [30, 30, 30, 30],
  ],
  Layout2x3: [
    [0, 0, 30, 20],
    [0, 20, 30, 20],
    [0, 40, 30, 20],
    [30, 20, 30, 20],
    [30, 40, 30, 20],
    [30, 0, 30, 20],
  ],
  Layout2x4: [
    [0, 0, 30, 15],
    [0, 15, 30, 15],
    [0, 30, 30, 15],
    [0, 45, 30, 15],
    [30, 0, 30, 15],
    [30, 15, 30, 15],
    [30, 30, 30, 15],
    [30, 45, 30, 15],
  ],
  Layout4P2: [
    [0, 0, 30, 15],
    [0, 15, 30, 15],
    [0, 30, 30, 15],
    [0, 45, 30, 15],
    [30, 0, 30, 30],
    [30, 30, 30, 30],
  ],
  Layout4P2B: [
    [0, 0, 30, 15],
    [0, 15, 30, 15],
    [0, 30, 30, 15],
    [0, 45, 30, 15],
    [30, 0, 30, 45],
    [30, 45, 30, 15],
  ],
};

/** EdgeTX's whole-number sizes: C's division, cut towards zero. */
const part = (size: number, sixtieths: number) => Math.trunc((size * sixtieths) / 60);

/**
 * The main view (side sliders, bottom sliders and the 6-position buttons): what is left once the shown decorations take
 * their room.
 */
export function mainView(options: LayoutOptions, radio?: RadioProfile): Rect {
  const sizes = sizesOf(radio);
  let x = 0;
  let w = sizes.screen.width;
  let bottom = 0;
  if (options.sliders) {
    x += sizes.sliderBar;
    w -= 2 * sizes.sliderBar;
    bottom = sizes.sliderBar;
  }
  if (options.trims) {
    x += sizes.sliderBar;
    w -= 2 * sizes.sliderBar;
    bottom += options.flightMode ? sizes.fontHeight : sizes.sliderBar;
  } else if (options.flightMode) {
    bottom += sizes.fontHeight;
  }
  let zone = {x, y: 0, w, h: sizes.screen.height - bottom};
  if (options.sliders || options.trims || options.flightMode) {
    const margin = sizes.margin;
    zone = {x: zone.x + margin, y: margin, w: zone.w - 2 * margin, h: zone.h - 2 * margin};
  }
  if (options.topbar) zone = {...zone, y: zone.y + sizes.topBar, h: zone.h - sizes.topBar};
  return zone;
}

/** A layout's zones on the screen, mirrored when the screen is set so. An unknown layout is one full zone. */
export function layoutZones(layout: string, options: LayoutOptions, radio?: RadioProfile): Rect[] {
  const view = mainView(options, radio);
  return (LAYOUTS[layout] ?? LAYOUTS.Layout1x1).map(([left, top, wide, tall]) => {
    const w = part(view.w, wide);
    const across = part(view.w, left);
    return {
      x: view.x + (options.mirrored ? view.w - across - w : across),
      y: view.y + part(view.h, top),
      w,
      h: part(view.h, tall),
    };
  });
}

/** The top bar's widget slots, right of the EdgeTX button; a widget may span several (`widths`). */
export function topbarZones(widths: number[] = [], radio?: RadioProfile): Rect[] {
  const sizes = sizesOf(radio);
  const zones: Rect[] = [];
  let x = sizes.topbarLeft + 1;
  for (let index = 0; index < sizes.topbarSlots; index += 1) {
    const span = Math.max(1, widths[index] ?? 1);
    const w = Math.min((span - 1) * (sizes.topbarSlot + sizes.topbarGap) + sizes.topbarSlot, sizes.screen.width - x);
    zones.push({x, y: sizes.topbarInset, w, h: sizes.topBar - 2 * sizes.topbarInset});
    x += span * (sizes.topbarSlot + sizes.topbarGap);
  }
  return zones;
}
