import { describe, expect, it } from "vite-plus/test";

import {
  parseTaskLinkHref,
  shortTaskSummary,
  taskDashboardBase,
  taskLinkPreviewFromRecord,
  taskRecordUrl,
} from "./taskLinks.ts";

const DASHBOARD = "https://tasks.example.com";

describe("taskDashboardBase", () => {
  it("keeps only a plain http(s) address", () => {
    expect(taskDashboardBase(" https://tasks.example.com/ ")).toBe("https://tasks.example.com");
    expect(taskDashboardBase("http://host:8080/board/?x=1#y")).toBe("http://host:8080/board");
    expect(taskDashboardBase("")).toBeNull();
    expect(taskDashboardBase("tasks.example.com")).toBeNull();
    expect(taskDashboardBase("ftp://tasks.example.com")).toBeNull();
    expect(taskDashboardBase("https://user:pw@tasks.example.com")).toBeNull();
  });
});

describe("parseTaskLinkHref", () => {
  it("reads the task number from a dashboard link", () => {
    expect(parseTaskLinkHref("https://tasks.example.com/#task-761", DASHBOARD)).toBe(761);
    expect(parseTaskLinkHref("https://tasks.example.com#task-7", `${DASHBOARD}/`)).toBe(7);
    expect(parseTaskLinkHref("http://host:8080/board/#task-3", "http://host:8080/board")).toBe(3);
  });

  it("ignores other links", () => {
    expect(parseTaskLinkHref("https://tasks.example.com/#task-761", "")).toBeNull();
    expect(parseTaskLinkHref("https://other.example.com/#task-761", DASHBOARD)).toBeNull();
    expect(parseTaskLinkHref("https://tasks.example.com/x#task-761", DASHBOARD)).toBeNull();
    expect(parseTaskLinkHref("https://tasks.example.com/?a=1#task-761", DASHBOARD)).toBeNull();
    expect(parseTaskLinkHref("https://tasks.example.com/#task-0", DASHBOARD)).toBeNull();
    expect(parseTaskLinkHref("https://tasks.example.com/#task-7x", DASHBOARD)).toBeNull();
    expect(parseTaskLinkHref("https://tasks.example.com/#review", DASHBOARD)).toBeNull();
    expect(parseTaskLinkHref("not a url", DASHBOARD)).toBeNull();
  });
});

describe("taskRecordUrl", () => {
  it("builds the read address under the dashboard", () => {
    expect(taskRecordUrl(`${DASHBOARD}/`, 761)).toBe("https://tasks.example.com/api/tasks/761");
    expect(taskRecordUrl("", 761)).toBeNull();
  });
});

describe("shortTaskSummary", () => {
  it("keeps the first two sentences", () => {
    expect(shortTaskSummary("One.  Two!\nThree? Four.")).toBe("One. Two!");
    expect(shortTaskSummary("No end mark")).toBe("No end mark");
    expect(shortTaskSummary("Version 1.2 ships. Then more. Rest.")).toBe(
      "Version 1.2 ships. Then more.",
    );
  });

  it("shows a Markdown link as its label", () => {
    expect(
      shortTaskSummary("See [#761 Save pictures](https://tasks.example.com/#task-761). Done."),
    ).toBe("See #761 Save pictures. Done.");
  });

  it("cuts a long summary", () => {
    const summary = shortTaskSummary("x".repeat(400));
    expect(summary).toHaveLength(280);
    expect(summary.endsWith("…")).toBe(true);
  });
});

describe("taskLinkPreviewFromRecord", () => {
  const record = {
    id: 761,
    project: "roomkit",
    title: "Save the new pictures of 8 tours",
    status: "todo",
    body: "54 pictures changed. Save them. Other text.",
    review: { packet: { summary: "The pictures are saved. It is merged." } },
  };

  it("uses the description for open tasks", () => {
    expect(taskLinkPreviewFromRecord(record)).toEqual({
      id: 761,
      project: "roomkit",
      title: "Save the new pictures of 8 tours",
      status: "todo",
      summary: "54 pictures changed. Save them.",
    });
  });

  it("uses the review summary for a task in review", () => {
    expect(taskLinkPreviewFromRecord({ ...record, status: "review" })?.summary).toBe(
      "The pictures are saved. It is merged.",
    );
    expect(taskLinkPreviewFromRecord({ ...record, status: "review", review: null })?.summary).toBe(
      "54 pictures changed. Save them.",
    );
  });

  it("rejects records without a number, title or status", () => {
    expect(taskLinkPreviewFromRecord(null)).toBeNull();
    expect(taskLinkPreviewFromRecord({ ...record, id: "x" })).toBeNull();
    expect(taskLinkPreviewFromRecord({ ...record, title: " " })).toBeNull();
    expect(taskLinkPreviewFromRecord({ ...record, status: undefined })).toBeNull();
  });
});
