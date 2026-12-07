/**
 * Hover card for a chat link to a task dashboard task.
 *
 * Takes: the rendered link, its task number and the environment that reads the task.
 * Gives: a card with the task number, project, status, title and short summary. A click on the
 * link still opens the dashboard.
 */
import type { EnvironmentId, TaskLinkPreview as TaskLinkPreviewData } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useState, type ComponentPropsWithoutRef, type ReactElement } from "react";

import { cn } from "~/lib/utils";
import { taskLinkEnvironment } from "~/state/taskLinks";
import { useEnvironmentQuery } from "~/state/query";

import { PreviewCard, PreviewCardPopup, PreviewCardTrigger } from "../ui/preview-card";

export interface TaskLinkPreviewTarget {
  readonly environmentId: EnvironmentId;
  readonly id: number;
}

export function TaskLinkPreview({
  link,
  originalUrl,
  target,
}: {
  link: ReactElement<ComponentPropsWithoutRef<"a">>;
  originalUrl: string;
  target: TaskLinkPreviewTarget;
}) {
  const [open, setOpen] = useState(false);
  // Read the task only once the card opens; a chat can hold many task links.
  const query = useEnvironmentQuery(
    open
      ? taskLinkEnvironment.preview({
          environmentId: target.environmentId,
          input: { id: target.id },
        })
      : null,
  );
  const state: TaskCardState =
    query.data != null
      ? { kind: "loaded", task: query.data }
      : query.isPending && query.error === null
        ? { kind: "loading", id: target.id }
        : { kind: "unavailable", id: target.id, url: originalUrl };

  return (
    <PreviewCard open={open} onOpenChange={setOpen}>
      <PreviewCardTrigger render={link} delay={350} closeDelay={120} />
      <PreviewCardPopup align="center" className="w-80 max-w-[calc(100vw-2rem)]">
        <div className="p-3">
          <TaskCardBody state={state} />
        </div>
      </PreviewCardPopup>
    </PreviewCard>
  );
}

type TaskCardState =
  | { readonly kind: "loading"; readonly id: number }
  | { readonly kind: "loaded"; readonly task: TaskLinkPreviewData }
  | { readonly kind: "unavailable"; readonly id: number; readonly url: string };

const STATUS_TONE: Partial<Record<string, string>> = {
  in_progress: "text-sky-600 dark:text-sky-300/90",
  waiting: "text-amber-600 dark:text-amber-300/90",
  review: "text-violet-600 dark:text-violet-300/90",
  done: "text-emerald-600 dark:text-emerald-300/90",
  dropped: "text-zinc-500 dark:text-zinc-400/80",
};

function useTaskStatusLabel() {
  const gt = useGT();
  return (status: string) => {
    switch (status) {
      case "todo":
        return gt("To do", { $context: "task status" });
      case "in_progress":
        return gt("In progress", { $context: "task status" });
      case "waiting":
        return gt("Waiting", { $context: "task status" });
      case "review":
        return gt("In review", { $context: "task status" });
      case "done":
        return gt("Done", { $context: "task status" });
      case "dropped":
        return gt("Dropped", { $context: "task status" });
      default:
        return status;
    }
  };
}

/** The card's content for each state. */
function TaskCardBody({ state }: { state: TaskCardState }) {
  const gt = useGT();
  const statusLabel = useTaskStatusLabel();
  if (state.kind !== "loaded") {
    return (
      <div className="min-w-0">
        <p className="text-2xs text-muted-foreground">#{state.id}</p>
        {state.kind === "loading" ? (
          <p className="mt-1 text-xs text-muted-foreground">{gt("Loading task…")}</p>
        ) : (
          <p className="mt-1 break-all text-xs text-muted-foreground">{state.url}</p>
        )}
      </div>
    );
  }
  const { task } = state;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
        <span className="shrink-0">#{task.id}</span>
        {task.project === "" ? null : (
          <>
            <span aria-hidden>·</span>
            <span className="min-w-0 truncate">{task.project}</span>
          </>
        )}
        <span aria-hidden>·</span>
        <span className={cn("shrink-0 font-medium", STATUS_TONE[task.status])}>
          {statusLabel(task.status)}
        </span>
      </div>
      <p className="mt-1 text-sm font-medium leading-snug text-foreground text-pretty">
        {task.title}
      </p>
      {task.summary === "" ? null : (
        <p className="mt-1.5 line-clamp-4 text-xs leading-relaxed text-muted-foreground text-pretty">
          {task.summary}
        </p>
      )}
    </div>
  );
}
