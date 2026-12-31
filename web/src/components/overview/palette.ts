/** Song mineral pigments for canvas & SVG charts. CSS counterparts live in overview.css. */
export interface Pigments {
  page: string;
  panel: string;
  ink: string;
  muted: string;
  grid: string;
  baseline: string;
  indigo: string;
  celadon: string;
  celadonSoft: string;
  celadonMist: string;
  cinnabar: string;
  ochre: string;
  slate: string;
}

const XUAN: Pigments = {
  page: '#F4EFE5',
  panel: '#F4EFE5',
  ink: '#1E1D1B',
  muted: '#7F786C',
  grid: '#D8CEBD',
  baseline: '#C4B9A6',
  indigo: '#395876',
  celadon: '#356154',
  celadonSoft: '#7EA398',
  celadonMist: '#C7D5CF',
  cinnabar: '#B63B2E',
  ochre: '#9B7446',
  slate: '#5F6461',
};

const PINE_SOOT: Pigments = {
  page: '#161817',
  panel: '#1B1E1C',
  ink: '#EFEAE0',
  muted: '#8B877E',
  grid: '#2D322F',
  baseline: '#414743',
  indigo: '#779CC2',
  celadon: '#6DA696',
  celadonSoft: '#88B4A7',
  celadonMist: '#2E3E39',
  cinnabar: '#D25648',
  ochre: '#C99E6A',
  slate: '#989B95',
};

export const pigments = (light: boolean): Pigments => (light ? XUAN : PINE_SOOT);

export function wash(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}
