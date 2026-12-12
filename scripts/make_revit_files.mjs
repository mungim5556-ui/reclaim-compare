// revit/ 폴더의 pyRevit 파일 지문을 assets/data/revit-files.json에 기록한다.
// 사이트의 'pyRevit 설치 파일' 버튼은 이 버전으로 파일을 받아서, 스크립트가 바뀌면 바로 새 파일이 내려간다.
// 사용: node scripts/make_revit_files.mjs   (GitHub Actions가 revit/ 변경 때마다 자동 실행)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

export const REVIT_SOURCES = ["write_results.py", "ReClaim_SharedParams.txt", "ReClaim_IFC_UserPsets.txt"];
const OUT = new URL("../assets/data/revit-files.json", import.meta.url);

export function revitFingerprint(root = new URL("../revit/", import.meta.url)) {
  const files = Object.fromEntries(REVIT_SOURCES.map(name => [name, createHash("sha256").update(readFileSync(new URL(name, root))).digest("hex").slice(0, 16)]));
  const version = createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 10);
  return { version, files };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const next = revitFingerprint();
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  if (prev?.version === next.version) {
    console.log(`revit-files.json 그대로: ${next.version}`);
  } else {
    const updated = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
    writeFileSync(OUT, JSON.stringify({ version: next.version, updated, files: next.files }, null, 2) + "\n");
    console.log(`revit-files.json 갱신: ${next.version} (${updated})`);
  }
}
