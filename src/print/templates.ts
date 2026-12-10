// The looks people can pick for posters and books. Each is a palette plus a pair of typefaces.
export type TemplateId = 'vintage' | 'clubhouse' | 'modern';

export type Template = {
  id: TemplateId;
  name: string;
  blurb: string;
  paper: string;    // page background
  ink: string;      // main text
  soft: string;     // secondary text
  accent: string;   // the one strong colour
  accent2: string;  // a quieter second colour
  rule: string;     // lines and borders
  tile: string;     // filled boxes
  titleFace: 'serif' | 'condensed';
  upperTitles: boolean;
  border: 'double' | 'single' | 'none';
};

export const TEMPLATES: Record<TemplateId, Template> = {
  vintage: {
    id: 'vintage', name: 'Vintage', blurb: 'Tan paper, brown ink, a red accent. Like grandpa’s.',
    paper: '#F4ECD8', ink: '#3B2A19', soft: '#7A6248', accent: '#9B2F22', accent2: '#2F5D3A',
    rule: '#C9B48C', tile: '#EADFC4', titleFace: 'serif', upperTitles: false, border: 'double',
  },
  clubhouse: {
    id: 'clubhouse', name: 'Clubhouse', blurb: 'Deep green with gold, like a members’ board.',
    paper: '#1F3A2B', ink: '#F3EBD6', soft: '#C9BC98', accent: '#D4AF5A', accent2: '#E9DFC5',
    rule: '#4E6B57', tile: '#284A37', titleFace: 'serif', upperTitles: false, border: 'single',
  },
  modern: {
    id: 'modern', name: 'Modern', blurb: 'Clean white, bold type, one green accent.',
    paper: '#FFFFFF', ink: '#151515', soft: '#6B6B6B', accent: '#2F7D4A', accent2: '#E4572E',
    rule: '#DADADA', tile: '#F2F2F0', titleFace: 'condensed', upperTitles: true, border: 'none',
  },
};

export type Product = 'poster' | 'golfbook' | 'yearbook';

export const PRODUCTS: Record<Product, { name: string; blurb: string; size: string }> = {
  poster: { name: 'Golf poster', blurb: 'Every round on one page: courses, best rounds, the year-by-year scorecard.', size: '24 × 18 in' },
  golfbook: { name: 'Golf book', blurb: 'A chapter per season with every round, who you played with, notes and photos.', size: '8.5 × 11 in' },
  yearbook: { name: 'Yearbook', blurb: 'Your life events year by year, photo-led, with that year’s golf.', size: '8.5 × 11 in' },
};
