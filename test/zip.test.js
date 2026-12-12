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

test("AVI는 RIFF 머리, 프레임 수, idx1 색인을 갖는다", async () => {
  const { createAviWriter } = await import("../assets/js/avi.js");
  const w = createAviWriter({ width: 4, height: 2, fps: 24 });
  w.add(new Blob([new Uint8Array([0xff, 0xd8, 1, 0xff, 0xd9])])); // 홀수 길이 → 짝수 맞춤
  w.add(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])]));
  const bytes = new Uint8Array(await w.finish().arrayBuffer());
  const text = new TextDecoder("latin1").decode(bytes);
  const view = new DataView(bytes.buffer);
  assert.equal(text.slice(0, 4), "RIFF");
  assert.equal(view.getUint32(4, true), bytes.length - 8);
  assert.equal(text.slice(8, 12), "AVI ");
  assert.equal(view.getUint32(text.indexOf("avih") + 8 + 16, true), 2); // dwTotalFrames
  assert.ok(text.includes("MJPG") && text.includes("movi") && text.endsWith(text.slice(-16)));
  const idx = text.lastIndexOf("idx1");
  assert.equal(view.getUint32(idx + 4, true), 32);
  assert.equal(view.getUint32(idx + 8 + 16 + 8, true), 4 + 8 + 6); // 두 번째 프레임 오프셋(짝수 맞춤 포함)
});
