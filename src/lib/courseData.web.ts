// On the website the lists are separate files (kept on the phone by offline mode), fetched the first time they're needed.
import type { CourseRow, TownRow } from './courseData';
export type { CourseRow, TownRow } from './courseData';

async function get<T>(file: string): Promise<T> {
  const r = await fetch(`/data/${file}`);
  if (!r.ok) throw new Error('Couldn’t load the course list.');
  return (await r.json()) as T;
}

export async function loadCourseData(): Promise<{ courses: CourseRow[]; towns: TownRow[] }> {
  const [courses, towns] = await Promise.all([get<CourseRow[]>('us-courses.json'), get<TownRow[]>('us-towns.json')]);
  return { courses, towns };
}
