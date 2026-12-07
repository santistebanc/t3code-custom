import { createTaskLinkEnvironmentAtoms } from "@t3tools/client-runtime/state/task-links";

import { connectionAtomRuntime } from "../connection/runtime";

export const taskLinkEnvironment = createTaskLinkEnvironmentAtoms(connectionAtomRuntime);
