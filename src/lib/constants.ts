// Central list of allowed values for string-backed "enum" columns.

export const ROLES = ["USER", "TEACHER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = { USER: "Learner", TEACHER: "Teacher", ADMIN: "Administrator" };
/** Teachers and admins can create classes and learner accounts. */
/** Landing page for each role: learners track, teachers manage classes, admins administer. */
export function homeForRole(role: string): string {
  return role === "ADMIN" ? "/admin" : role === "TEACHER" ? "/classes" : "/dashboard";
}

export function isStaffRole(role: string): boolean {
  return role === "TEACHER" || role === "ADMIN";
}

export const LEVEL_STATUSES = ["ACTIVE", "INACTIVE", "ARCHIVED"] as const;
export type LevelStatus = (typeof LEVEL_STATUSES)[number];

export const SECTION_TYPES = [
  "HOURS",
  "ATTENDANCE",
  "UNITS",
  "BOOKS",
  "SPACED_REPETITION",
  "CHECKLIST",
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  HOURS: "Self-study hours",
  ATTENDANCE: "Attendance",
  UNITS: "Homework units",
  BOOKS: "Books",
  SPACED_REPETITION: "Spaced repetition",
  CHECKLIST: "Custom checklist",
};

// Types that are bound to a domain module; at most one per template.
export const UNIQUE_SECTION_TYPES: SectionType[] = [
  "HOURS",
  "ATTENDANCE",
  "UNITS",
  "BOOKS",
  "SPACED_REPETITION",
];

export const SKILLS = [
  "LISTENING",
  "SPEAKING",
  "READING",
  "WRITING",
  "GRAMMAR",
  "VOCABULARY",
  "PRONUNCIATION",
  "OTHER",
] as const;
export type Skill = (typeof SKILLS)[number];

export const SKILL_LABELS: Record<Skill, string> = {
  LISTENING: "Listening",
  SPEAKING: "Speaking",
  READING: "Reading",
  WRITING: "Writing",
  GRAMMAR: "Grammar",
  VOCABULARY: "Vocabulary",
  PRONUNCIATION: "Pronunciation",
  OTHER: "Other",
};

export const SKILL_COLORS: Record<Skill, string> = {
  LISTENING: "#6366f1",
  SPEAKING: "#8b5cf6",
  READING: "#3b82f6",
  WRITING: "#06b6d4",
  GRAMMAR: "#10b981",
  VOCABULARY: "#f59e0b",
  PRONUNCIATION: "#ec4899",
  OTHER: "#94a3b8",
};

export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  EXCUSED: "Excused",
};

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "COMPLETED"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
};

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const BOOK_STATUSES = ["WANT_TO_READ", "READING", "COMPLETED", "PAUSED"] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];
export const BOOK_STATUS_LABELS: Record<BookStatus, string> = {
  WANT_TO_READ: "Want to Read",
  READING: "Currently Reading",
  COMPLETED: "Completed",
  PAUSED: "Paused",
};

export const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const REVIEW_RATINGS = ["AGAIN", "HARD", "GOOD", "EASY"] as const;
export type ReviewRating = (typeof REVIEW_RATINGS)[number];

export const MATERIAL_TYPES = ["LINK", "DOCUMENT", "VIDEO", "AUDIO", "BOOK", "OTHER"] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

export const MOODS = ["GREAT", "GOOD", "OKAY", "TIRED"] as const;
export type Mood = (typeof MOODS)[number];

// The five original rules from the physical "MY KEEP-TRACK SHEET".
export const ORIGINAL_RULES = [
  "Make learning English your top priority.",
  "Build a habit to learn English every day.",
  "Input is the fuel of output.",
  "Be persistent. It is a marathon.",
  "Have a clear goal in mind.",
] as const;

export const DEFAULT_MOTIVATIONS = [
  "I want to speak English fluently and confidently.",
  "I want better opportunities at work.",
  "I want to travel abroad and connect with people.",
] as const;

export function isOneOf<T extends readonly string[]>(list: T, value: unknown): value is T[number] {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}
