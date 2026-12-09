// 해체 현장 위치 → 처리장 운반거리. 데이터: assets/data/haul-distance.json (scripts/make_haul_distance.py)
// 행정동마다 [이름, 코드, 위도, 경도, 최근접 km, 가까운 3곳 평균 km]를 담고 있다. 업체 목록은 담지 않는다.

export const KOREA_BOUNDS = { latMin: 33, latMax: 38.7, lonMin: 124.5, lonMax: 131.9 };
const COL = { name: 0, code: 1, lat: 2, lon: 3, nearest: 4, mean: 5 };

// 옛 이름·약칭 → 현재 시도 이름
const SIDO_ALIASES = [
  ["서울", "서울특별시"], ["부산", "부산광역시"], ["대구", "대구광역시"], ["인천", "인천광역시"], ["대전", "대전광역시"],
  ["울산", "울산광역시"], ["세종", "세종특별자치시"], ["경기", "경기도"], ["강원", "강원특별자치도"],
  ["충청북도", "충청북도"], ["충북", "충청북도"], ["충청남도", "충청남도"], ["충남", "충청남도"],
  ["전라북도", "전북특별자치도"], ["전북", "전북특별자치도"], ["전라남도", "전남광주통합특별시"], ["전남", "전남광주통합특별시"],
  ["광주", "전남광주통합특별시"], ["경상북도", "경상북도"], ["경북", "경상북도"], ["경상남도", "경상남도"], ["경남", "경상남도"],
  ["제주", "제주특별자치도"],
];

// "수원시장안구" → "수원시 장안구"
export const sggLabel = name => name.replace(/^(.+?시)(.+구)$/, "$1 $2");

export function sidoNames(data) { return Object.keys(data?.regions ?? {}); }
export function sggNames(data, sido) { return Object.keys(data?.regions?.[sido] ?? {}); }
export function dongRows(data, sido, sgg) { return data?.regions?.[sido]?.[sgg] ?? []; }

function entry(sido, sgg, row) {
  return { sido, sgg, dong: row[COL.name], code: row[COL.code], lat: row[COL.lat], lon: row[COL.lon],
    nearestKm: row[COL.nearest], km: row[COL.mean] };
}

export function findDong(data, code) {
  if (!code) return null;
  for (const [sido, sggs] of Object.entries(data?.regions ?? {})) {
    for (const [sgg, rows] of Object.entries(sggs)) {
      const row = rows.find(r => r[COL.code] === code);
      if (row) return entry(sido, sgg, row);
    }
  }
  return null;
}

// 시군구만 알 때: 그 안 행정동 값의 평균
export function sggDistance(data, sido, sgg) {
  const rows = dongRows(data, sido, sgg);
  if (!rows.length) return null;
  const avg = col => Math.round(rows.reduce((s, r) => s + r[col], 0) / rows.length * 10) / 10;
  return { sido, sgg, dong: "", code: "", km: avg(COL.mean), nearestKm: avg(COL.nearest) };
}

export const inKorea = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon)
  && lat >= KOREA_BOUNDS.latMin && lat <= KOREA_BOUNDS.latMax && lon >= KOREA_BOUNDS.lonMin && lon <= KOREA_BOUNDS.lonMax;

// 위경도에서 가장 가까운 행정동 대표점 (국내 범위 밖이거나 15km보다 멀면 null)
export function nearestDong(data, lat, lon, maxKm = 15) {
  if (!inKorea(lat, lon)) return null;
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
  let best = null, bestD = Infinity;
  for (const [sido, sggs] of Object.entries(data?.regions ?? {})) {
    for (const [sgg, rows] of Object.entries(sggs)) {
      for (const row of rows) {
        const d = Math.hypot((row[COL.lon] - lon) * kx, (row[COL.lat] - lat) * ky);
        if (d < bestD) { bestD = d; best = [sido, sgg, row]; }
      }
    }
  }
  return best && bestD <= maxKm ? { ...entry(...best), offsetKm: Math.round(bestD * 10) / 10 } : null;
}

// 주소 문자열에서 시도·시군구·행정동 이름을 찾는다. 행정동까지 맞으면 그 값, 시군구까지만 맞으면 시군구 평균.
export function matchAddress(data, text) {
  const s = String(text ?? "").replace(/\s+/g, " ");
  if (!s.trim()) return null;
  const compact = s.replace(/\s/g, "");
  const sidos = sidoNames(data);
  let sido = sidos.find(name => compact.includes(name));
  if (!sido) {
    const alias = SIDO_ALIASES.find(([short]) => compact.includes(short));
    sido = alias?.[1];
  }
  const candidates = sido ? [sido] : sidos;
  let match = null;
  for (const sd of candidates) {
    for (const sgg of sggNames(data, sd)) {
      const parts = sggLabel(sgg).split(" ");
      // "수원시 장안구"는 둘 다, "종로구"는 그 이름이 있어야 한다. 시도를 모르면 2글자 이름(중구 등)은 건너뛴다.
      const hit = parts.every(part => compact.includes(part)) && (sido || sgg.length > 2);
      if (hit && (!match || sgg.length > match.sgg.length)) match = { sido: sd, sgg };
    }
  }
  if (!match) return null;
  const dong = dongRows(data, match.sido, match.sgg).filter(r => compact.includes(r[COL.name]))
    .sort((a, b) => b[COL.name].length - a[COL.name].length)[0];
  return dong ? entry(match.sido, match.sgg, dong) : sggDistance(data, match.sido, match.sgg);
}

// IFC에서 읽은 현장 정보(위경도·주소)로 위치를 정한다. 좌표가 우선이고, 없으면 주소.
export function locateIfcSite(data, site) {
  if (!site) return null;
  const byCoord = nearestDong(data, site.lat, site.lon);
  if (byCoord) return { ...byCoord, from: "ifc-coord" };
  const byAddress = matchAddress(data, site.address);
  return byAddress ? { ...byAddress, from: "ifc-address" } : null;
}

let cache = null;
export function loadHaulData(url) {
  cache ??= fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { cache = null; throw e; });
  return cache;
}
