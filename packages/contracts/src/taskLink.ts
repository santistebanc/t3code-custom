/**
 * Wire shapes for task link cards: the short summary of one task from a task dashboard.
 *
 * Takes: a task number. Gives: the task's number, project, title, status and a short summary,
 * or null when the server has no dashboard address or cannot read that task.
 */
import * as Schema from "effect/Schema";

import { PositiveInt } from "./baseSchemas.ts";

export const TaskLinkPreviewInput = Schema.Struct({
  id: PositiveInt,
});
export type TaskLinkPreviewInput = typeof TaskLinkPreviewInput.Type;

export const TaskLinkPreview = Schema.Struct({
  id: PositiveInt,
  project: Schema.String,
  title: Schema.String,
  status: Schema.String,
  summary: Schema.String,
});
export type TaskLinkPreview = typeof TaskLinkPreview.Type;

export const TaskLinkPreviewResult = Schema.NullOr(TaskLinkPreview);
export type TaskLinkPreviewResult = typeof TaskLinkPreviewResult.Type;
