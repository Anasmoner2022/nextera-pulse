// Keep the synthetic curriculum catalog in one place for student and cohort views.
export const projectCatalog = [
  { id: "c-basics", name: { en: "C foundations", ar: "أساسيات C" } },
  { id: "shell", name: { en: "Shell navigation", ar: "التعامل مع الطرفية" } },
  { id: "git", name: { en: "Git workflow", ar: "إدارة الإصدارات" } },
  { id: "loops", name: { en: "Loops & conditions", ar: "الحلقات والشروط" } },
  { id: "functions", name: { en: "Functions", ar: "الدوال" } },
  { id: "pointers", name: { en: "Pointers", ar: "المؤشرات" } },
  { id: "arrays", name: { en: "Arrays", ar: "المصفوفات" } },
  { id: "memory", name: { en: "Memory management", ar: "إدارة الذاكرة" } },
  { id: "structures", name: { en: "Data structures", ar: "هياكل البيانات" } },
  {
    id: "testing",
    name: { en: "Testing & debugging", ar: "الاختبار وتصحيح الأخطاء" },
  },
  { id: "api", name: { en: "API integration", ar: "ربط واجهات البرمجة" } },
  { id: "final", name: { en: "Final project", ar: "المشروع النهائي" } },
];

// Dashboard display set follows the academy's named groupie-tracker checkpoints.
export const dashboardProjectSet = [
  { id: "artists", name: { en: "Artists", ar: "Artists" } },
  { id: "locations", name: { en: "Locations", ar: "Locations" } },
  { id: "relations", name: { en: "Relations", ar: "Relations" } },
  { id: "dates", name: { en: "Dates", ar: "Dates" } },
  { id: "display", name: { en: "Display", ar: "Display" } },
];

/** First-module projects are paced across a 6-month program window. */
export const PROGRAM_WINDOW_MONTHS = 6;

export function requiredProjectCount(
  curriculumMonth: number | null | undefined,
  catalogSize: number,
): number {
  if (catalogSize <= 0) return 0;
  const month = Math.trunc(Number(curriculumMonth) || 0);
  if (month <= 0) return catalogSize;
  const through = Math.min(month, PROGRAM_WINDOW_MONTHS);
  return Math.max(1, Math.ceil((catalogSize * through) / PROGRAM_WINDOW_MONTHS));
}

export function requiredProjectProgress(
  done: boolean[],
  curriculumMonth: number | null | undefined,
): { completed: number; total: number } {
  const total = requiredProjectCount(curriculumMonth, done.length);
  let completed = 0;
  for (let index = 0; index < total; index += 1) {
    if (done[index]) completed += 1;
  }
  return { completed, total };
}
