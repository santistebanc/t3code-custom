/**
 * Recognizes links to a task dashboard and turns a task record into a short card.
 *
 * Takes: the dashboard address from settings, a link, or a task record from the dashboard's
 * `/api/tasks/<id>` endpoint. Gives: the task number of a link, the address to read that task,
 * and the card fields. Anything unexpected gives null.
 */
import type { TaskLinkPreview } from "@t3tools/contracts";

const TASK_HASH = /^#task-([1-9]\d{0,8})$/;
const SUMMARY_MAX_LENGTH = 280;

/** The dashboard address without query, hash or trailing slash; null when it is not a plain http(s) address. */
export function taskDashboardBase(setting: string): string | null {
  const trimmed = setting.trim();
  if (trimmed === "") return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    return null;
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

/** The task number when `href` opens a task on the configured dashboard. */
export function parseTaskLinkHref(href: string, dashboardUrl: string): number | null {
  const base = taskDashboardBase(dashboardUrl);
  if (base === null) return null;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.search !== "") return null;
  if (`${url.origin}${url.pathname.replace(/\/+$/, "")}` !== base) return null;
  const match = TASK_HASH.exec(url.hash);
  return match ? Number(match[1]) : null;
}

/** Where the server reads one task. */
export function taskRecordUrl(dashboardUrl: string, id: number): string | null {
  const base = taskDashboardBase(dashboardUrl);
  return base === null ? null : `${base}/api/tasks/${id}`;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** The first two sentences, cut to a card's length. */
export function shortTaskSummary(value: string): string {
  // A card shows plain text, so a Markdown link keeps only its label.
  const flat = value
    .replace(/\[([^\]\n]*)\]\([^)\s]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  // A mark inside a word ("1.2") does not end a sentence.
  const sentences = flat.match(/(?:[^.!?]|[.!?](?!\s|$|[.!?]))+(?:[.!?]+|$)/g) ?? [flat];
  const two = sentences.slice(0, 2).join("").trim();
  if (two.length <= SUMMARY_MAX_LENGTH) return two;
  return `${two.slice(0, SUMMARY_MAX_LENGTH - 1).trimEnd()}…`;
}

/** Card fields from a dashboard task record. A task in review shows its review summary. */
export function taskLinkPreviewFromRecord(record: unknown): TaskLinkPreview | null {
  if (!isRecord(record)) return null;
  const id = Number(record.id);
  const title = text(record.title);
  const status = text(record.status);
  if (!Number.isInteger(id) || id < 1 || title === "" || status === "") return null;
  const review = isRecord(record.review) ? record.review : null;
  const packet = review && isRecord(review.packet) ? review.packet : null;
  const reviewSummary = status === "review" && packet ? text(packet.summary) : "";
  return {
    id,
    project: text(record.project),
    title,
    status,
    summary: shortTaskSummary(reviewSummary || text(record.body) || text(record.description)),
  };
}
