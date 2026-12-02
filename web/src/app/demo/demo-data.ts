// Sample data for the GitHub Pages demo. Durations / narrators are illustrative.
export interface SeedBook {
  asin: string;
  title: string;
  author: string;
  narrator: string;
  series: string | null;
  pos: number | null;
  minutes: number;
  released: string;
  hue: number;
  owned?: boolean;
  finished?: boolean;
  percent?: number;
  rating?: number;
  tags?: string[];
  notes?: string;
  summary?: string;
}

const HH = 'The Horus Heresy';

export const SEED_BOOKS: SeedBook[] = [
  { asin: 'DEMO000001', title: 'Horus Rising', author: 'Dan Abnett', narrator: 'Toby Longworth', series: HH, pos: 1, minutes: 537, released: '2006-04-25', hue: 190, finished: true, rating: 5, tags: ['loken', 'essential'], notes: 'Where it all begins. Garviel Loken, the Luna Wolves, and the last good days of the Crusade.\n\nRe-listen before Galaxy in Flames.', summary: 'The Emperor\'s Great Crusade is at its height, and Horus is named Warmaster.' },
  { asin: 'DEMO000002', title: 'False Gods', author: 'Graham McNeill', narrator: 'Toby Longworth', series: HH, pos: 2, minutes: 574, released: '2006-07-25', hue: 25, finished: true, rating: 4, tags: ['essential'], notes: 'Davin. The moment the rot sets in.' },
  { asin: 'DEMO000003', title: 'Galaxy in Flames', author: 'Ben Counter', narrator: 'Toby Longworth', series: HH, pos: 3, minutes: 611, released: '2006-10-31', hue: 210, percent: 46, tags: ['essential'] },
  { asin: 'DEMO000004', title: 'The Flight of the Eisenstein', author: 'James Swallow', narrator: 'Toby Longworth', series: HH, pos: 4, minutes: 648, released: '2007-02-27', hue: 280 },
  { asin: 'DEMO000005', title: 'Fulgrim', author: 'Graham McNeill', narrator: 'Toby Longworth', series: HH, pos: 5, minutes: 905, released: '2007-07-03', hue: 330, rating: 5, tags: ['emperors-children'] },
  { asin: 'DEMO000006', title: 'Descent of Angels', author: 'Mitchel Scanlon', narrator: 'Jonathan Keeble', series: HH, pos: 6, minutes: 722, released: '2007-10-30', hue: 140, tags: ['dark-angels'] },
  { asin: 'DEMO000007', title: 'Legion', author: 'Dan Abnett', narrator: 'Jonathan Keeble', series: HH, pos: 7, minutes: 759, released: '2008-03-25', hue: 0, rating: 5, tags: ['alpha-legion'], notes: 'Hydra Dominatus. Nothing is what it seems.' },
  { asin: 'DEMO000008', title: 'Battle for the Abyss', author: 'Ben Counter', narrator: 'Jonathan Keeble', series: HH, pos: 8, minutes: 641, released: '2008-08-26', hue: 220 },
  { asin: 'DEMO000009', title: 'Mechanicum', author: 'Graham McNeill', narrator: 'Jonathan Keeble', series: HH, pos: 9, minutes: 868, released: '2008-11-25', hue: 15, rating: 5, tags: ['mechanicus'], notes: 'Praise the Omnissiah. The Mars schism, from the cog-side.' },
  { asin: 'DEMO000010', title: 'Tales of Heresy', author: 'Various', narrator: 'Various', series: HH, pos: 10, minutes: 690, released: '2009-01-27', hue: 45, tags: ['anthology'] },
  { asin: 'DEMO000011', title: 'Fallen Angels', author: 'Mike Lee', narrator: 'Jonathan Keeble', series: HH, pos: 11, minutes: 816, released: '2009-04-28', hue: 160, tags: ['dark-angels'] },
  { asin: 'DEMO000012', title: 'A Thousand Sons', author: 'Graham McNeill', narrator: 'Jonathan Keeble', series: HH, pos: 12, minutes: 970, released: '2010-02-23', hue: 205, tags: ['prospero'] },
  { asin: 'DEMO000013', title: 'Nemesis', author: 'James Swallow', narrator: 'Jonathan Keeble', series: HH, pos: 13, minutes: 779, released: '2010-06-29', hue: 260 },
  { asin: 'DEMO000014', title: 'The First Heretic', author: 'Aaron Dembski-Bowden', narrator: 'Jonathan Keeble', series: HH, pos: 14, minutes: 857, released: '2010-10-26', hue: 300, rating: 5, tags: ['word-bearers'] },
  { asin: 'DEMO000015', title: 'Prospero Burns', author: 'Dan Abnett', narrator: 'Jonathan Keeble', series: HH, pos: 15, minutes: 892, released: '2011-01-25', hue: 35, tags: ['prospero', 'space-wolves'] },
  { asin: 'DEMO000019', title: 'Know No Fear', author: 'Dan Abnett', narrator: 'Jonathan Keeble', series: HH, pos: 19, minutes: 701, released: '2012-03-01', hue: 230, owned: false },
  { asin: 'DEMO000101', title: 'Xenos', author: 'Dan Abnett', narrator: 'Toby Longworth', series: 'Eisenhorn', pos: 1, minutes: 652, released: '2001-01-01', hue: 95, finished: true, rating: 5, tags: ['inquisition'] },
  { asin: 'DEMO000102', title: 'Malleus', author: 'Dan Abnett', narrator: 'Toby Longworth', series: 'Eisenhorn', pos: 2, minutes: 684, released: '2001-06-01', hue: 75, percent: 12, tags: ['inquisition'] },
  { asin: 'DEMO000103', title: 'Hereticus', author: 'Dan Abnett', narrator: 'Toby Longworth', series: 'Eisenhorn', pos: 3, minutes: 703, released: '2002-01-01', hue: 55, tags: ['inquisition'] },
];

/** Not in the library: found via "Add books → Audible catalog" in the demo. */
export const CATALOG_EXTRAS: SeedBook[] = [
  { asin: 'DEMO000016', title: 'Age of Darkness', author: 'Various', narrator: 'Various', series: HH, pos: 16, minutes: 720, released: '2011-05-31', hue: 270 },
  { asin: 'DEMO000017', title: 'The Outcast Dead', author: 'Graham McNeill', narrator: 'Jonathan Keeble', series: HH, pos: 17, minutes: 810, released: '2011-10-25', hue: 350 },
  { asin: 'DEMO000018', title: 'Deliverance Lost', author: 'Gav Thorpe', narrator: 'Jonathan Keeble', series: HH, pos: 18, minutes: 760, released: '2012-01-31', hue: 185 },
  { asin: 'DEMO000020', title: 'The Primarchs', author: 'Various', narrator: 'Various', series: HH, pos: 20, minutes: 690, released: '2012-06-01', hue: 10 },
  { asin: 'DEMO000104', title: 'Ravenor', author: 'Dan Abnett', narrator: 'Toby Longworth', series: 'Ravenor', pos: 1, minutes: 640, released: '2004-06-01', hue: 120 },
];

/** Seed collections: [name, description, ordered, entries]. Entry = asin | nested collection; `note` optional. */
export interface SeedCollection {
  name: string;
  description?: string;
  ordered: boolean;
  note?: string;
  items: (string | { asin: string; note: string } | SeedCollection)[];
}

export const SEED_COLLECTIONS: SeedCollection[] = [
  {
    name: 'Horus Heresy',
    description: 'Sample reading order. Rearrange it, add notes, add books. It is yours (in this browser).',
    ordered: true,
    items: [
      { name: 'Opening Trilogy', ordered: true, note: 'Start here. Non-negotiable.', items: ['DEMO000001', 'DEMO000002', 'DEMO000003'] },
      'DEMO000004',
      'DEMO000005',
      { name: 'Dark Angels', ordered: false, note: 'Read in either order', items: ['DEMO000006', 'DEMO000011'] },
      'DEMO000007',
      { asin: 'DEMO000008', note: 'Optional. Widely considered skippable.' },
      { asin: 'DEMO000009', note: 'Praise the Omnissiah' },
      'DEMO000010',
      { name: 'Prospero', ordered: false, note: 'Two sides of the same burning', items: ['DEMO000012', 'DEMO000015'] },
      'DEMO000013',
      'DEMO000014',
      { asin: 'DEMO000019', note: 'Not owned yet' },
    ],
  },
  { name: 'Eisenhorn', ordered: true, items: ['DEMO000101', 'DEMO000102', 'DEMO000103'] },
];
