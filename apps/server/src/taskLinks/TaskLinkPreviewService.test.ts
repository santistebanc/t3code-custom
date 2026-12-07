import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http";
import { describe } from "vite-plus/test";

import * as ServerSettings from "../serverSettings.ts";
import * as TaskLinkPreviewService from "./TaskLinkPreviewService.ts";

const TASK = {
  id: 761,
  project: "roomkit",
  title: "Save the new pictures of 8 tours",
  status: "review",
  body: "54 pictures changed.",
  review: { packet: { summary: "The pictures are saved." } },
};

const previewWith = (
  taskDashboardUrl: string,
  answer: { readonly status: number; readonly body?: unknown } | null,
) => {
  const requests: Array<string> = [];
  const httpClient = HttpClient.make((request) => {
    requests.push(request.url);
    return answer === null
      ? Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({ request }),
          }),
        )
      : Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
              status: answer.status,
              headers: { "content-type": "application/json" },
            }),
          ),
        );
  });
  const layer = TaskLinkPreviewService.layer.pipe(
    Layer.provide(Layer.succeed(HttpClient.HttpClient, httpClient)),
    Layer.provide(ServerSettings.ServerSettingsService.layerTest({ taskDashboardUrl })),
  );
  const preview = Effect.gen(function* () {
    const service = yield* TaskLinkPreviewService.TaskLinkPreviewService;
    return yield* service.preview({ id: 761 });
  }).pipe(Effect.provide(layer));
  return { requests, preview };
};

describe("TaskLinkPreviewService", () => {
  it.effect("reads only the task from the configured dashboard", () =>
    Effect.gen(function* () {
      const { requests, preview } = previewWith("https://tasks.example.com/", {
        status: 200,
        body: TASK,
      });
      const result = yield* preview;
      assert.deepStrictEqual(requests, ["https://tasks.example.com/api/tasks/761"]);
      assert.deepStrictEqual(result, {
        id: 761,
        project: "roomkit",
        title: "Save the new pictures of 8 tours",
        status: "review",
        summary: "The pictures are saved.",
      });
    }),
  );

  it.effect("asks nothing when no dashboard is set", () =>
    Effect.gen(function* () {
      const { requests, preview } = previewWith("", { status: 200, body: TASK });
      assert.strictEqual(yield* preview, null);
      assert.deepStrictEqual(requests, []);
    }),
  );

  it.effect("gives null when the dashboard fails or has no such task", () =>
    Effect.gen(function* () {
      assert.strictEqual(yield* previewWith("https://tasks.example.com", null).preview, null);
      assert.strictEqual(
        yield* previewWith("https://tasks.example.com", { status: 404 }).preview,
        null,
      );
      assert.strictEqual(
        yield* previewWith("https://tasks.example.com", { status: 200, body: { id: 1 } }).preview,
        null,
      );
    }),
  );
});
