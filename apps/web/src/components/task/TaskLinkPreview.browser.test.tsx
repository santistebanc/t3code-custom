import { EnvironmentId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

const state = vi.hoisted(() => ({
  task: null as unknown,
  error: null as unknown,
  pending: false,
}));
vi.mock(import("~/state/query"), async (original) => ({
  ...(await original()),
  useEnvironmentQuery: ((atom: unknown) => ({
    data: atom === null ? null : state.task,
    dataUpdatedAt: 0,
    error: atom === null ? null : state.error,
    failure: null,
    isPending: atom !== null && state.pending,
    isSuccess: state.task !== null,
    refresh: () => undefined,
  })) as never,
}));

import { render } from "../../../test/render";
import { TaskLinkPreview } from "./TaskLinkPreview";

const url = "https://tasks.example.com/#task-761";

function setup({ task = null as unknown, error = null as unknown, pending = false } = {}) {
  state.task = task;
  state.error = error;
  state.pending = pending;
}

function renderPreview() {
  return render(
    <TaskLinkPreview
      link={<a href={url}>#761</a>}
      originalUrl={url}
      target={{ environmentId: EnvironmentId.make("environment"), id: 761 }}
    />,
  );
}

it("shows the task's number, project, status, title and summary on hover", async () => {
  setup({
    task: {
      id: 761,
      project: "roomkit",
      title: "Save the new pictures of 8 tours",
      status: "review",
      summary: "The pictures are saved.",
    },
  });
  await using screen = await renderPreview();

  await userEvent.hover(screen.getByRole("link"));

  await expect.element(page.getByText("Save the new pictures of 8 tours")).toBeVisible();
  await expect.element(page.getByText("In review", { exact: true })).toBeVisible();
  await expect.element(page.getByText("roomkit")).toBeVisible();
  await expect.element(page.getByText("The pictures are saved.")).toBeVisible();
});

it("shows that the task is loading", async () => {
  setup({ pending: true });
  await using screen = await renderPreview();

  await userEvent.hover(screen.getByRole("link"));

  await expect.element(page.getByText("Loading task…")).toBeVisible();
});

it("shows only the number and the link when the task cannot be read", async () => {
  setup({ task: null });
  await using screen = await renderPreview();

  await userEvent.hover(screen.getByRole("link"));

  await expect.element(page.getByText(url)).toBeVisible();
  await expect.element(page.getByText("#761", { exact: true }).last()).toBeVisible();
});
