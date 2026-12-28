// The nationwide course and town lists, built into the app (see scripts/build-course-list.js).
export type CourseRow = [name: string, city: string, state: string, lat: number, lon: number];
export type TownRow = [name: string, state: string, lat: number, lon: number];

export async function loadCourseData(): Promise<{ courses: CourseRow[]; towns: TownRow[] }> {
  return {
    courses: require('../../public/data/us-courses.json') as CourseRow[],
    towns: require('../../public/data/us-towns.json') as TownRow[],
  };
}
