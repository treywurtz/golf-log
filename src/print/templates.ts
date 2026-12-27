// The built-in looks. A look is a Recipe (see supabase/functions/_shared/recipe.ts);
// AI-designed looks use the very same shape.
import type { Recipe } from '../../supabase/functions/_shared/recipe';

export type Template = Recipe & { id: string };

export type TemplateId = 'original' | 'vintage' | 'clubhouse' | 'modern' | 'links' | 'blackgold' | 'scorecard' | 'spring' | 'seaside' | 'desert';

export const TEMPLATES: Record<TemplateId, Template> = {
  // The poster Trey made for his grandpa (Christmas 2026). Posters only: it has its own layout (src/print/original.ts).
  original: {
    id: 'original', name: 'The Original', blurb: 'The poster made for Grandpa: a map of your courses, your own notes, and every season’s scorecard.',
    paper: '#E9DEC5', ink: '#3A2A1C', soft: '#7A6650', accent: '#9B2F22', accent2: '#2F5D3A',
    rule: '#BFA98A', tile: '#F4ECD9', titleFace: 'serif', upperTitles: false, border: 'double', hero: 'none',
  },
  vintage: {
    id: 'vintage', name: 'Vintage', blurb: 'Tan paper, brown ink, a red accent. Like grandpa’s.',
    paper: '#F4ECD8', ink: '#3B2A19', soft: '#7A6248', accent: '#9B2F22', accent2: '#2F5D3A',
    rule: '#C9B48C', tile: '#EADFC4', titleFace: 'serif', upperTitles: false, border: 'double', hero: 'none',
  },
  clubhouse: {
    id: 'clubhouse', name: 'Clubhouse', blurb: 'Deep green with gold, like a members’ board.',
    paper: '#1F3A2B', ink: '#F3EBD6', soft: '#C9BC98', accent: '#D4AF5A', accent2: '#E9DFC5',
    rule: '#4E6B57', tile: '#284A37', titleFace: 'serif', upperTitles: false, border: 'single', hero: 'none',
  },
  modern: {
    id: 'modern', name: 'Modern', blurb: 'Clean white, bold type, one green accent.',
    paper: '#FFFFFF', ink: '#151515', soft: '#6B6B6B', accent: '#2F7D4A', accent2: '#E4572E',
    rule: '#DADADA', tile: '#F2F2F0', titleFace: 'condensed', upperTitles: true, border: 'none', hero: 'none',
  },
  links: {
    id: 'links', name: 'Links Navy', blurb: 'Crisp white and navy with a red accent, like a seaside clubhouse.',
    paper: '#F7F5EF', ink: '#1B2A41', soft: '#5D6878', accent: '#1F3B66', accent2: '#B8312F',
    rule: '#CDD2DA', tile: '#ECEEF1', titleFace: 'display', upperTitles: false, border: 'single', hero: 'none',
  },
  blackgold: {
    id: 'blackgold', name: 'Black & Gold', blurb: 'Near-black paper with gold numbers. Bold on a dark wall.',
    paper: '#171614', ink: '#F1E9D2', soft: '#BDAF8E', accent: '#D1AE57', accent2: '#8C7A4E',
    rule: '#4A4337', tile: '#24221F', titleFace: 'display', upperTitles: true, border: 'single', hero: 'none',
  },
  scorecard: {
    id: 'scorecard', name: 'Old Scorecard', blurb: 'Card stock, pencil grey, red and green ink, like a kept scorecard.',
    paper: '#FBF7EC', ink: '#2E2E2E', soft: '#6E6A60', accent: '#B3322B', accent2: '#2F6B3F',
    rule: '#D9CFB8', tile: '#F2EBDA', titleFace: 'condensed', upperTitles: true, border: 'double', hero: 'none',
  },
  spring: {
    id: 'spring', name: 'Spring Green', blurb: 'Deep green and yellow, a spring major feel. Best round in big type.',
    paper: '#FBF8EE', ink: '#123D24', soft: '#5B6B5E', accent: '#0B6B3A', accent2: '#E2B52A',
    rule: '#D9D3BC', tile: '#F1EDDC', titleFace: 'display', upperTitles: false, border: 'single', hero: 'best',
  },
  seaside: {
    id: 'seaside', name: 'Seaside', blurb: 'Soft sea blues and sand, calm and light.',
    paper: '#EEF3F4', ink: '#1D3340', soft: '#5C7280', accent: '#22707C', accent2: '#C98552',
    rule: '#C6D3D7', tile: '#E2EAEC', titleFace: 'serif', upperTitles: false, border: 'none', hero: 'none',
  },
  desert: {
    id: 'desert', name: 'Desert', blurb: 'Warm sand and terracotta, like a round out west.',
    paper: '#F6EDE3', ink: '#3A2418', soft: '#7D6253', accent: '#B4532A', accent2: '#5F8574',
    rule: '#D9C0A8', tile: '#EEDFD0', titleFace: 'condensed', upperTitles: true, border: 'single', hero: 'rounds',
  },
};

export type Product = 'poster' | 'golfbook' | 'yearbook';

export const PRODUCTS: Record<Product, { name: string; blurb: string; size: string }> = {
  poster: { name: 'Golf poster', blurb: 'Every round on one page: courses, best rounds, the year-by-year scorecard.', size: '24 × 18 in' },
  golfbook: { name: 'Golf book', blurb: 'A chapter per season with every round, who you played with, notes and photos.', size: '8.5 × 11 in' },
  yearbook: { name: 'Yearbook', blurb: 'Your life events year by year, photo-led, with that year’s golf.', size: '8.5 × 11 in' },
};
