import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findDong, locateIfcSite, matchAddress, nearestDong, sggDistance, sggLabel, sidoNames } from "../assets/js/haul-site.js";
import { compoundAngle, ifcSiteLocation, postalAddressText } from "../assets/js/ifc.js";

const data = JSON.parse(readFileSync(new URL("../assets/data/haul-distance.json", import.meta.url)));
const rates = JSON.parse(readFileSync(new URL("../assets/data/rates.json", import.meta.url)));

test("운반거리 데이터는 전국 행정동을 담고 기본 거리와 맞는다", () => {
  assert.equal(sidoNames(data).length, 17 - 1); // 2026-07 광주·전남 통합으로 16개 시도
  const count = Object.values(data.regions).flatMap(sggs => Object.values(sggs)).reduce((n, rows) => n + rows.length, 0);
  assert.equal(count, data.dongs);
  assert.ok(count > 3500);
  // 행정동마다 3곳 평균 ≥ 최근접, 업체 정보(이름·주소)는 담지 않는다
  for (const rows of Object.values(data.regions).flatMap(sggs => Object.values(sggs))) {
    for (const row of rows) {
      assert.equal(row.length, data.columns.length);
      assert.ok(row[5] >= row[4] && row[4] >= 0);
    }
  }
  const def = rates.params.haul_km_default;
  assert.equal(def.value, Math.round(data.summary.mean3.p50));
  assert.equal(def.min, data.summary.mean3.p10);
  assert.equal(def.max, data.summary.mean3.p90);
});

test("행정동 코드와 위경도로 운반거리를 찾는다", () => {
  const jongno = findDong(data, "1111053000");
  assert.equal(jongno.sido, "서울특별시");
  assert.equal(jongno.dong, "사직동");
  assert.ok(jongno.km >= jongno.nearestKm);
  const near = nearestDong(data, jongno.lat, jongno.lon);
  assert.equal(near.code, jongno.code);
  assert.equal(near.offsetKm, 0);
  assert.equal(nearestDong(data, 0, 0), null); // 미입력 좌표
  assert.equal(nearestDong(data, 42.36, -71.06), null); // 국외(Revit 기본 위치 등)
  assert.equal(nearestDong(data, 34.0, 127.5), null); // 국내 범위지만 바다 한가운데
});

test("주소 문자열에서 시도·시군구·행정동을 찾는다", () => {
  assert.equal(matchAddress(data, "서울특별시 종로구 사직동 123").code, "1111053000");
  const suwon = matchAddress(data, "경기 수원시 장안구 정자동");
  assert.equal(suwon.sgg, "수원시장안구");
  // 시군구까지만 맞으면 시군구 평균
  const sgg = matchAddress(data, "부산광역시 해운대구");
  assert.deepEqual(sgg, sggDistance(data, "부산광역시", "해운대구"));
  assert.equal(sgg.code, "");
  // 옛 이름: 광주광역시 → 통합특별시, '경기도 광주시'는 경기도로
  assert.equal(matchAddress(data, "광주광역시 북구").sido, "전남광주통합특별시");
  assert.equal(matchAddress(data, "경기도 광주시").sido, "경기도");
  assert.equal(matchAddress(data, ""), null);
  assert.equal(matchAddress(data, "Somewhere 123"), null);
  assert.equal(sggLabel("수원시장안구"), "수원시 장안구");
});

test("IFC IfcSite 좌표와 주소를 읽고 좌표를 우선한다", () => {
  assert.ok(Math.abs(compoundAngle([37, 34, 24, 240000]) - (37 + 34 / 60 + 24.24 / 3600)) < 1e-12);
  assert.ok(compoundAngle([{ value: -71 }, { value: -3 }, { value: 0 }]) < 0);
  assert.equal(compoundAngle(null), null);
  // web-ifc가 실제로 주는 모양 {value: [...], type: 10}
  assert.equal(compoundAngle({ value: [37, 30, 0, 0], type: 10 }), 37.5);
  assert.equal(postalAddressText({ Region: { value: "서울특별시" }, Town: "종로구", AddressLines: [{ value: "사직동 123" }] }), "서울특별시 종로구 사직동 123");
  assert.equal(ifcSiteLocation({ site: { RefLatitude: [0, 0, 0], RefLongitude: [0, 0, 0] } }), null);

  const jongno = findDong(data, "1111053000");
  const toDms = deg => { const d = Math.floor(deg), m = Math.floor((deg - d) * 60), s = (deg - d - m / 60) * 3600; return [d, m, Math.floor(s), Math.round((s % 1) * 1e6)]; };
  const coord = ifcSiteLocation({ site: { RefLatitude: toDms(jongno.lat), RefLongitude: toDms(jongno.lon) }, siteAddress: { Town: "부산광역시 해운대구" } });
  assert.equal(locateIfcSite(data, coord).code, jongno.code);
  assert.equal(locateIfcSite(data, coord).from, "ifc-coord");
  const addressOnly = ifcSiteLocation({ site: {}, buildingAddress: { AddressLines: ["부산광역시 해운대구"] } });
  assert.equal(addressOnly.lat, null);
  assert.equal(locateIfcSite(data, addressOnly).from, "ifc-address");
  assert.equal(locateIfcSite(data, null), null);
});
