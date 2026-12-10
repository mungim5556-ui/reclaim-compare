import assert from "node:assert/strict";
import test from "node:test";
import { crc32, makeZip } from "../assets/js/zip.js";

test("CRC32는 표준 값과 같다", () => {
  assert.equal(crc32(new TextEncoder().encode("hello")), 0x3610a686);
});

test("ZIP에 한글 폴더 이름과 파일 내용이 그대로 들어간다", () => {
  const zip = makeZip([{ name: "ReClaim.extension/해체분석.panel/script.py", data: "print(1)\n" }, { name: "a.txt", data: new Uint8Array([1, 2]) }]);
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2);
  const text = new TextDecoder().decode(zip);
  assert.ok(text.includes("해체분석.panel/script.py") && text.includes("print(1)"));
});
