/**
 * Reads one task from the configured task dashboard for a chat link card.
 *
 * Takes: a task number. Gives: the task's card fields, or null when no dashboard address is set
 * or the dashboard does not answer with that task. It reads only `<dashboard>/api/tasks/<id>`,
 * so a link in chat cannot make the server read another address.
 */
import type { TaskLinkPreviewInput, TaskLinkPreviewResult } from "@t3tools/contracts";
import { taskLinkPreviewFromRecord, taskRecordUrl } from "@t3tools/shared/taskLinks";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { FetchHttpClient, HttpClient } from "effect/http";

import * as ServerSettings from "../serverSettings.ts";

const READ_TIMEOUT = "5 seconds";

export class TaskLinkPreviewService extends Context.Service<
  TaskLinkPreviewService,
  {
    readonly preview: (input: TaskLinkPreviewInput) => Effect.Effect<TaskLinkPreviewResult>;
  }
>()("t3/taskLinks/TaskLinkPreviewService") {}

const make = Effect.gen(function* () {
  const settings = yield* ServerSettings.ServerSettingsService;
  const httpClient = yield* HttpClient.HttpClient;

  const preview = Effect.fn("TaskLinkPreviewService.preview")(function* ({
    id,
  }: TaskLinkPreviewInput) {
    const { taskDashboardUrl } = yield* settings.getSettings.pipe(
      Effect.orElseSucceed(() => ({ taskDashboardUrl: "" })),
    );
    const url = taskRecordUrl(taskDashboardUrl, id);
    if (url === null) return null;
    const record = yield* HttpClient.withScope(httpClient)
      .get(url, { headers: { accept: "application/json" } })
      .pipe(
        Effect.flatMap((response) =>
          response.status === 200 ? response.json : Effect.succeed(null),
        ),
        Effect.scoped,
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
        Effect.withTracerEnabled(false),
        Effect.timeoutOption(READ_TIMEOUT),
        Effect.option,
      );
    return Option.isSome(record) && Option.isSome(record.value)
      ? taskLinkPreviewFromRecord(record.value.value)
      : null;
  });

  return TaskLinkPreviewService.of({ preview });
});

export const layer = Layer.effect(TaskLinkPreviewService, make);
