export type Kind = 'golf' | 'life';

/** One entry in the log: a golf round or a life event. */
export type Entry = {
  id: string;
  user_id?: string;
  kind: Kind;
  date: string; // YYYY-MM-DD
  // golf
  course: string | null;
  city: string | null;
  state: string | null;
  lat: number | null;
  lon: number | null;
  front: number | null;
  back: number | null;
  total: number | null;
  ace?: boolean;       // a hole-in-one in this round
  // life event
  title: string | null;
  place: string | null;
  // both
  played_with: string[];
  note: string | null;
  private: boolean;
  created_at?: string;
};
/** Older name, kept so golf-only code reads naturally. */
export type Round = Entry;

export type Photo = {
  id: string;
  entry_id: string;
  user_id?: string;
  path: string;        // full-size file in the photos bucket
  thumb_path: string;  // small copy for lists
  width: number | null;
  height: number | null;
  position: number;
  local?: string | null;      // on this phone, until uploaded
  localThumb?: string | null;
};

export type Op =
  | { t: 'up'; row: Entry }
  | { t: 'del'; id: string; files: string[] }
  | { t: 'photo'; photo: Photo }
  | { t: 'photo-del'; id: string; files: string[] };

export type Friend = { id: string; name: string; status: 'pending' | 'accepted'; incoming: boolean };

export type Profile = { name: string; code: string; share_golf: boolean; share_life: boolean; supporter: boolean };

export type Course = {
  name: string;
  city: string;
  state: string;
  lat: number | null;
  lon: number | null;
  mine: number;
  dist: number | null;
};

const COLS = ['id', 'kind', 'date', 'course', 'city', 'state', 'lat', 'lon', 'front', 'back', 'total',
  'title', 'place', 'played_with', 'note', 'private', 'ace'] as const;

/** Keep only the columns the database has, with safe defaults. */
export function clean(r: Partial<Entry> & { id: string; date: string }): Entry {
  const out: Record<string, unknown> = {};
  for (const k of COLS) {
    const v = (r as Record<string, unknown>)[k];
    out[k] = v ?? (k === 'played_with' ? [] : k === 'private' || k === 'ace' ? false : k === 'kind' ? 'golf' : null);
  }
  return out as Entry;
}

/** The name an entry goes by in lists. */
export const entryName = (e: Entry) => (e.kind === 'life' ? e.title : e.course) || '';
