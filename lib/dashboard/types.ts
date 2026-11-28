export type Role = "student" | "coach" | "faculty" | "admin";

export type CoachStatus = "live" | "busy" | "offline";

export type Coach = {
  id: string;
  name: string;
  status: CoachStatus;
  specialties: string[];
};

export type QueueEntry = {
  id: string;
  studentName: string;
  topic: string;
  question: string;
  joinedAt: string;
};

export type Transcript = {
  id: string;
  title: string;
  coachId: string;
  studentName: string;
  startedAt: string;
  durationMinutes: number;
  topics: string[];
  assignment?: string;
  summary: string;
  actionItems: string[];
  excerpt: { speaker: string; text: string }[];
};

export type CoachMetric = {
  coachId: string;
  sessions: number;
  hoursCoached: number;
  avgWaitMinutes: number;
  avgRating: number;
};
