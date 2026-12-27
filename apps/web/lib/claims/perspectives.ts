import { SCHOOLS, type School } from "@mizan/shared";

/** Sorts by the fixed, alphabetical school order so no school is ranked above another (R2.13). */
export function orderBySchool<T extends { school: School }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => SCHOOLS.indexOf(a.school) - SCHOOLS.indexOf(b.school));
}
