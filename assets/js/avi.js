// JPEG 프레임을 모아 MJPEG .avi(RIFF AVI 1.0)로 묶는다. 윈도우 기본 플레이어, VLC, 곰플레이어에서 열린다.
// 프레임 데이터는 Blob 그대로 이어 붙여서 큰 영상도 메모리에 한 번 더 복사하지 않는다.
const fourcc = (view, at, text) => { for (let i = 0; i < 4; i++) view.setUint8(at + i, text.charCodeAt(i)); };

export function createAviWriter({ width, height, fps }) {
  const frames = []; // { blob, size }
  let maxSize = 0;

  function add(blob) {
    frames.push(blob);
    maxSize = Math.max(maxSize, blob.size);
  }

  function finish() {
    const count = frames.length;
    // movi: '00dc' 청크(8바이트 머리 + 데이터 + 짝수 맞춤)
    const parts = [];
    const index = new DataView(new ArrayBuffer(8 + count * 16));
    fourcc(index, 0, "idx1");
    index.setUint32(4, count * 16, true);
    let moviSize = 4; // 'movi'
    frames.forEach((blob, i) => {
      const head = new DataView(new ArrayBuffer(8));
      fourcc(head, 0, "00dc");
      head.setUint32(4, blob.size, true);
      const at = 8 + i * 16;
      fourcc(index, at, "00dc");
      index.setUint32(at + 4, 0x10, true);   // 키프레임
      index.setUint32(at + 8, moviSize, true); // 'movi' 글자 위치부터 센 오프셋
      index.setUint32(at + 12, blob.size, true);
      parts.push(head.buffer, blob);
      moviSize += 8 + blob.size;
      if (blob.size % 2) { parts.push(new Uint8Array(1)); moviSize += 1; }
    });

    const hdrlSize = 4 + (8 + 56) + (8 + 4 + (8 + 56) + (8 + 40));
    const headerSize = 12 + 8 + hdrlSize + 12;
    const header = new DataView(new ArrayBuffer(headerSize));
    let p = 0;
    const tag = text => { fourcc(header, p, text); p += 4; };
    const u32 = value => { header.setUint32(p, value >>> 0, true); p += 4; };
    const u16 = value => { header.setUint16(p, value, true); p += 2; };
    const riffSize = 4 + (8 + hdrlSize) + (8 + moviSize) + index.byteLength;

    tag("RIFF"); u32(riffSize); tag("AVI ");
    tag("LIST"); u32(hdrlSize); tag("hdrl");
    tag("avih"); u32(56);
    u32(Math.round(1e6 / fps)); u32(maxSize * fps); u32(0); u32(0x10); // AVIF_HASINDEX
    u32(count); u32(0); u32(1); u32(maxSize); u32(width); u32(height); u32(0); u32(0); u32(0); u32(0);
    tag("LIST"); u32(4 + (8 + 56) + (8 + 40)); tag("strl");
    tag("strh"); u32(56);
    tag("vids"); tag("MJPG"); u32(0); u16(0); u16(0); u32(0);
    u32(1); u32(fps); u32(0); u32(count); u32(maxSize); u32(0xffffffff); u32(0);
    u16(0); u16(0); u16(width); u16(height);
    tag("strf"); u32(40);
    u32(40); u32(width); u32(height); u16(1); u16(24); tag("MJPG"); u32(width * height * 3); u32(0); u32(0); u32(0); u32(0);
    tag("LIST"); u32(moviSize); tag("movi");

    return new Blob([header.buffer, ...parts, index.buffer], { type: "video/x-msvideo" });
  }

  return { add, finish, get count() { return frames.length; } };
}
