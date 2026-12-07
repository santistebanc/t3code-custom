/**
 * Query atoms for task link cards.
 *
 * Takes: an environment and a task number. Gives: that server's card for the task, kept for one
 * minute, or null when the server has no task dashboard or cannot read the task.
 */
import { WS_METHODS } from "@t3tools/contracts";
import type { Atom } from "effect/reactivity";

import type { EnvironmentRegistry } from "../connection/registry.ts";
import { createEnvironmentRpcQueryAtomFamily } from "./runtime.ts";

export function createTaskLinkEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  return {
    preview: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:tasks:link-preview",
      tag: WS_METHODS.tasksLinkPreview,
      staleTimeMs: 60_000,
    }),
  };
}
