import test from "node:test";
import assert from "node:assert/strict";
import { workspaceTitleUpdateValue } from "./workspace-title.ts";

test("workspaceTitleUpdateValue trims project names before saving", () => {
  assert.equal(
    workspaceTitleUpdateValue("Untitled project 3", "  Research paths  "),
    "Research paths",
  );
});

test("workspaceTitleUpdateValue skips empty or unchanged project names", () => {
  assert.equal(workspaceTitleUpdateValue("Untitled project 3", "   "), null);
  assert.equal(
    workspaceTitleUpdateValue("Untitled project 3", " Untitled project 3 "),
    null,
  );
});
