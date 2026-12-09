export type Round = {
  id: string;
  user_id?: string;
  date: string; // YYYY-MM-DD
  course: string;
  city: string | null;
  state: string | null;
  lat: number | null;
  lon: number | null;
  played_with: string[];
  front: number | null;
  back: number | null;
  total: number | null;
  note: string | null;
  private: boolean;
  created_at?: string;
};

export type Op = { t: 'up'; row: Round } | { t: 'del'; id: string };

export type Friend = { id: string; name: string; status: 'pending' | 'accepted'; incoming: boolean };

export type Profile = { name: string; code: string };

export type Course = {
  name: string;
  city: string;
  state: string;
  lat: number | null;
  lon: number | null;
  mine: number;
  dist: number | null;
};

const COLS = ['id', 'date', 'course', 'city', 'state', 'lat', 'lon', 'played_with', 'front', 'back', 'total', 'note', 'private'] as const;

/** Keep only the columns the database has, with safe defaults. */
export function clean(r: Partial<Round> & { id: string; date: string; course: string }): Round {
  const out: Record<string, unknown> = {};
  for (const k of COLS) {
    const v = (r as Record<string, unknown>)[k];
    out[k] = v ?? (k === 'played_with' ? [] : k === 'private' ? false : null);
  }
  return out as Round;
}
