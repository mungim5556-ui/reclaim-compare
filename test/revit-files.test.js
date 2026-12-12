import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { revitFingerprint } from "../scripts/make_revit_files.mjs";

test("사이트의 pyRevit 다운로드 버전이 revit/ 파일과 같다 (다르면 node scripts/make_revit_files.mjs)", () => {
  const saved = JSON.parse(readFileSync(new URL("../assets/data/revit-files.json", import.meta.url), "utf8"));
  const now = revitFingerprint();
  assert.deepEqual(saved.files, now.files);
  assert.equal(saved.version, now.version);
});
