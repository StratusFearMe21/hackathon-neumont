import { Suspense } from "react";
import { getProgramMetrics } from "@/lib/dashboard/data";
import { requireDashboardUser } from "@/lib/dashboard/session";
import { MagicLinkForm } from "../magic-link-form";
import { ManageRoles } from "../manage-roles";
import { StatusBadge } from "../status-badge";
import styles from "../dashboard.module.css";

export default function FacultyDashboard() {
  return (
    <main className={styles.main}>
      <h1>Faculty dashboard</h1>
      <Suspense fallback={<p>Loading program metrics…</p>}>
        <FacultyContent />
      </Suspense>
    </main>
  );
}

async function FacultyContent() {
  const user = await requireDashboardUser("faculty");
  if (!user) {
    return <p role="alert">Unable to verify your session. Try reloading the page.</p>;
  }

  const metrics = await getProgramMetrics();
  const maxTopicSessions = Math.max(...metrics.topTopics.map((topic) => topic.sessions));

  return (
    <div className={styles.stack}>
      <MagicLinkForm />
      <p className={styles.subtle}>Last 30 days</p>
      <dl className={styles.tiles}>
        <StatTile label="Sessions" value={metrics.totalSessions.toString()} />
        <StatTile label="Hours coached" value={metrics.totalHours.toFixed(1)} />
        <StatTile label="Avg. wait" value={`${metrics.avgWaitMinutes.toFixed(1)} min`} />
        <StatTile label="Avg. rating" value={`${metrics.avgRating.toFixed(1)} / 5`} />
        <StatTile label="Coaches online" value={metrics.activeCoaches.toString()} />
      </dl>

      <div className={styles.columns}>
        <section aria-labelledby="topics-heading" className={styles.card}>
          <h2 id="topics-heading">Topics discussed</h2>
          <ul className={styles.bars}>
            {metrics.topTopics.map((topic) => (
              <li key={topic.topic} title={`${topic.topic}: ${topic.sessions} sessions`}>
                <span>{topic.topic}</span>
                <span className={styles.barTrack}>
                  <span
                    className={styles.bar}
                    style={{ width: `${(topic.sessions / maxTopicSessions) * 100}%` }}
                  />
                </span>
                <span className={styles.barValue}>{topic.sessions}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="questions-heading" className={styles.card}>
          <h2 id="questions-heading">Most asked questions</h2>
          <ol className={styles.rows}>
            {metrics.topQuestions.map((entry) => (
              <li key={entry.question}>
                <span>{entry.question}</span>
                <span className={styles.barValue}>{entry.count}×</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="assignments-heading" className={styles.card}>
        <h2 id="assignments-heading">Assignments students need help with</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Assignment</th>
                <th scope="col">Course</th>
                <th scope="col" className={styles.numeric}>Sessions</th>
                <th scope="col" className={styles.numeric}>Students</th>
              </tr>
            </thead>
            <tbody>
              {metrics.assignments.map((assignment) => (
                <tr key={assignment.name}>
                  <th scope="row">{assignment.name}</th>
                  <td>{assignment.course}</td>
                  <td className={styles.numeric}>{assignment.sessions}</td>
                  <td className={styles.numeric}>{assignment.students}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="coaches-heading" className={styles.card}>
        <h2 id="coaches-heading">Coach metrics</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Coach</th>
                <th scope="col">Status</th>
                <th scope="col" className={styles.numeric}>Sessions</th>
                <th scope="col" className={styles.numeric}>Hours</th>
                <th scope="col" className={styles.numeric}>Avg. wait</th>
                <th scope="col" className={styles.numeric}>Rating</th>
              </tr>
            </thead>
            <tbody>
              {metrics.coachMetrics.map((metric) => (
                <tr key={metric.coachId}>
                  <th scope="row">{metric.coach.name}</th>
                  <td>
                    <StatusBadge status={metric.coach.status} />
                  </td>
                  <td className={styles.numeric}>{metric.sessions}</td>
                  <td className={styles.numeric}>{metric.hoursCoached.toFixed(1)}</td>
                  <td className={styles.numeric}>{metric.avgWaitMinutes.toFixed(1)} min</td>
                  <td className={styles.numeric}>{metric.avgRating.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="manage-coaches-heading" className={styles.card}>
        <h2 id="manage-coaches-heading">Choose coaches</h2>
        <p className={styles.subtle}>Make a student a coach so they can go live and take the queue.</p>
        <ManageRoles actor="faculty" />
      </section>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.tile}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
