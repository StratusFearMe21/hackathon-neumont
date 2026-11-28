import "server-only";
import type { Coach, CoachMetric, QueueEntry, Transcript } from "./types";

// Sample data for the role dashboards. Swap these functions for Postgres
// queries once sessions, transcripts, and the queue are persisted.

const coaches: Coach[] = [
  { id: "c-ava", name: "Ava Martinez", status: "live", specialties: ["React", "Next.js"] },
  { id: "c-jordan", name: "Jordan Lee", status: "busy", specialties: ["SQL", "Data modeling"] },
  { id: "c-sam", name: "Sam Okafor", status: "live", specialties: ["Algorithms", "Java"] },
  { id: "c-riley", name: "Riley Chen", status: "offline", specialties: ["DevOps", "Docker"] },
];

const queue: QueueEntry[] = [
  {
    id: "q-1",
    studentName: "Maya P.",
    topic: "React",
    question: "Why does my useEffect run twice?",
    joinedAt: "2026-11-28T18:42:00Z",
  },
  {
    id: "q-2",
    studentName: "Eli R.",
    topic: "SQL",
    question: "How do I join three tables without duplicates?",
    joinedAt: "2026-11-28T18:47:00Z",
  },
  {
    id: "q-3",
    studentName: "Noah K.",
    topic: "Algorithms",
    question: "Is my BFS actually O(V + E)?",
    joinedAt: "2026-11-28T18:51:00Z",
  },
];

const transcripts: Transcript[] = [
  {
    id: "t-101",
    title: "Debugging double renders in React",
    coachId: "c-ava",
    studentName: "Maya P.",
    startedAt: "2026-11-26T17:10:00Z",
    durationMinutes: 22,
    topics: ["React", "Hooks"],
    assignment: "Project 3: Task Board",
    summary:
      "Walked through React Strict Mode double-invoking effects in development. Added a cleanup function to the subscription effect and moved the fetch into a server component.",
    actionItems: ["Add cleanup to every subscribing effect", "Read the Strict Mode docs"],
    excerpt: [
      { speaker: "Maya P.", text: "My effect logs twice every time the page loads." },
      { speaker: "Ava Martinez", text: "That's Strict Mode. Let's check if the effect cleans up after itself." },
    ],
  },
  {
    id: "t-102",
    title: "Normalizing the gradebook schema",
    coachId: "c-jordan",
    studentName: "Eli R.",
    startedAt: "2026-11-25T20:00:00Z",
    durationMinutes: 35,
    topics: ["SQL", "Data modeling"],
    assignment: "Lab 5: Gradebook DB",
    summary:
      "Split the grades table into students, courses, and enrollments. Drew an ER diagram on the whiteboard and rewrote the report query with explicit joins.",
    actionItems: ["Add foreign keys to enrollments", "Rewrite report query with LEFT JOIN"],
    excerpt: [
      { speaker: "Eli R.", text: "My report shows every student three times." },
      { speaker: "Jordan Lee", text: "Let's diagram the tables first and see where the fan-out happens." },
    ],
  },
  {
    id: "t-103",
    title: "BFS vs DFS for maze solving",
    coachId: "c-sam",
    studentName: "Noah K.",
    startedAt: "2026-11-24T16:30:00Z",
    durationMinutes: 18,
    topics: ["Algorithms", "Graphs"],
    assignment: "Assignment 4: Maze Solver",
    summary:
      "Compared BFS and DFS on the maze grid. BFS guarantees the shortest path; fixed a bug where visited cells were marked too late, causing repeated work.",
    actionItems: ["Mark cells visited when enqueued", "Add a test for an unreachable exit"],
    excerpt: [
      { speaker: "Noah K.", text: "It finds the exit but takes forever on big mazes." },
      { speaker: "Sam Okafor", text: "When do you mark a cell as visited — on push or on pop?" },
    ],
  },
  {
    id: "t-104",
    title: "Server actions and form state",
    coachId: "c-ava",
    studentName: "Priya S.",
    startedAt: "2026-11-23T19:15:00Z",
    durationMinutes: 27,
    topics: ["Next.js", "Forms"],
    assignment: "Project 3: Task Board",
    summary:
      "Converted a client-side fetch form into a server action with useActionState. Covered validation errors and pending UI.",
    actionItems: ["Return field errors from the action", "Disable submit while pending"],
    excerpt: [
      { speaker: "Priya S.", text: "How do I show validation errors from the server?" },
      { speaker: "Ava Martinez", text: "Return them from the action and read them with useActionState." },
    ],
  },
  {
    id: "t-105",
    title: "Containerizing the API",
    coachId: "c-riley",
    studentName: "Maya P.",
    startedAt: "2026-11-21T15:00:00Z",
    durationMinutes: 40,
    topics: ["DevOps", "Docker"],
    assignment: "Capstone: Deploy",
    summary:
      "Wrote a multi-stage Dockerfile and a compose file with Postgres. Fixed the API failing to reach the database by using the service name as host.",
    actionItems: ["Add a healthcheck to the db service", "Move secrets to an env file"],
    excerpt: [
      { speaker: "Maya P.", text: "The API can't connect to localhost:5432 inside Docker." },
      { speaker: "Riley Chen", text: "Inside compose, localhost is the container itself. Use the service name." },
    ],
  },
];

const coachMetrics: CoachMetric[] = [
  { coachId: "c-ava", sessions: 42, hoursCoached: 18.5, avgWaitMinutes: 4.2, avgRating: 4.8 },
  { coachId: "c-jordan", sessions: 31, hoursCoached: 16.0, avgWaitMinutes: 6.8, avgRating: 4.6 },
  { coachId: "c-sam", sessions: 37, hoursCoached: 12.4, avgWaitMinutes: 3.1, avgRating: 4.7 },
  { coachId: "c-riley", sessions: 19, hoursCoached: 11.2, avgWaitMinutes: 9.5, avgRating: 4.4 },
];

const topQuestions = [
  { question: "Why is my component re-rendering?", count: 23 },
  { question: "How do I fix this JOIN returning duplicates?", count: 17 },
  { question: "What's the Big-O of my solution?", count: 14 },
  { question: "Why can't my container reach the database?", count: 11 },
  { question: "How do I deploy to Vercel?", count: 9 },
];

const topTopics = [
  { topic: "React", sessions: 38 },
  { topic: "SQL", sessions: 29 },
  { topic: "Algorithms", sessions: 24 },
  { topic: "Next.js", sessions: 21 },
  { topic: "Docker", sessions: 12 },
  { topic: "Git", sessions: 8 },
];

const assignments = [
  { name: "Project 3: Task Board", course: "Web Dev II", sessions: 34, students: 19 },
  { name: "Lab 5: Gradebook DB", course: "Databases", sessions: 26, students: 15 },
  { name: "Assignment 4: Maze Solver", course: "Data Structures", sessions: 21, students: 14 },
  { name: "Capstone: Deploy", course: "Capstone", sessions: 13, students: 8 },
];

export async function getCoaches() {
  return coaches;
}

export async function getCoach(coachId: string) {
  return coaches.find((coach) => coach.id === coachId);
}

export async function getQueue() {
  return queue;
}

export async function getTranscripts(filter?: { coachId?: string; excludeCoachId?: string; studentName?: string }) {
  return transcripts.filter(
    (transcript) =>
      (!filter?.coachId || transcript.coachId === filter.coachId) &&
      (!filter?.excludeCoachId || transcript.coachId !== filter.excludeCoachId) &&
      (!filter?.studentName || transcript.studentName === filter.studentName),
  );
}

export async function getProgramMetrics() {
  const totalSessions = coachMetrics.reduce((sum, metric) => sum + metric.sessions, 0);
  const totalHours = coachMetrics.reduce((sum, metric) => sum + metric.hoursCoached, 0);
  const avgWait =
    coachMetrics.reduce((sum, metric) => sum + metric.avgWaitMinutes * metric.sessions, 0) / totalSessions;
  const avgRating =
    coachMetrics.reduce((sum, metric) => sum + metric.avgRating * metric.sessions, 0) / totalSessions;

  return {
    totalSessions,
    totalHours,
    avgWaitMinutes: avgWait,
    avgRating,
    activeCoaches: coaches.filter((coach) => coach.status !== "offline").length,
    coachMetrics: coachMetrics.map((metric) => ({
      ...metric,
      coach: coaches.find((coach) => coach.id === metric.coachId)!,
    })),
    topQuestions,
    topTopics,
    assignments,
  };
}
