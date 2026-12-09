"""행정동별 처리시설 운반거리 데이터 생성: assets/data/haul-distance.json

해체 현장 후보(행정동 대표점)에서 영업 중인 건설폐기물 중간처분업체까지의
직선거리 × 우회계수로 도로거리를 추정한다. 업체 목록 자체는 저장소에 넣지 않고
행정동별 거리만 저장한다.

준비물 (저장소 밖 폴더에 둔다)
  1. 행정동 경계 GeoJSON: https://github.com/vuski/admdongkor (예: ver20261001/HangJeongDong_ver20261001.geojson)
  2. 시군구 인구 "시도|시군구|인구" 텍스트: 행정안전부 주민등록 인구통계(jumin.mois.go.kr), 구가 있는 시는 시 합계
  3. 처리업체 좌표 CSV(x5174,y5174): 공공데이터포털 '행정안전부_자원환경_건설폐기물처리업 조회서비스'
     (apis.data.go.kr/1741000/construction_waste_disposal/info)에서 영업상태 01, 업종 '중간처분업(건설폐기물)'이고
     좌표가 있는 업체. --fetch 옵션은 환경변수 DATA_GO_KR_KEY의 인증키로 직접 받는다.

실행
  pip install pyproj shapely scipy numpy
  python3 scripts/make_haul_distance.py DONG.geojson POP.txt FACILITIES.csv [--fetch]
"""
import csv, json, os, re, sys, urllib.parse, urllib.request
from datetime import date
import numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import shape

DETOUR = 1.3        # 직선거리 → 도로거리 우회계수 (민감도 1.2~1.4)
NEAREST_K = 3       # 대표값: 가까운 처리시설 3곳까지 평균 거리
API = "https://apis.data.go.kr/1741000/construction_waste_disposal/info"


def fetch_facilities(path):
    key = os.environ["DATA_GO_KR_KEY"]
    rows, page = [], 1
    while True:
        query = urllib.parse.urlencode({"serviceKey": key, "pageNo": page, "numOfRows": 100, "returnType": "json",
                                        "cond[SALS_STTS_CD::EQ]": "01"})
        body = json.load(urllib.request.urlopen(f"{API}?{query}"))["response"]["body"]
        items = (body.get("items") or {}).get("item") or []
        rows += items
        if len(items) < 100 or len(rows) >= body["totalCount"]:
            break
        page += 1
    keep = [r for r in rows if "중간처분업(건설폐기물)" in (r.get("WASTE_PRCSBIZ_SE_NM") or "")
            and r.get("CRD_INFO_X") and r.get("CRD_INFO_Y")]
    with open(path, "w", newline="") as f:
        w = csv.writer(f); w.writerow(["x5174", "y5174"])
        for r in keep:
            w.writerow([round(float(r["CRD_INFO_X"])), round(float(r["CRD_INFO_Y"]))])
    print(f"영업 중 {len(rows)}건 중 중간처분업(좌표 있음) {len(keep)}건", file=sys.stderr)


def weighted_quantiles(values, weights, qs=(0.1, 0.25, 0.5, 0.75, 0.9)):
    order = np.argsort(values)
    cum = np.cumsum(weights[order]) / weights.sum()
    return {f"p{int(q * 100)}": round(float(np.interp(q, cum, values[order])), 1) for q in qs}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dong_path, pop_path, fac_path = args
    if "--fetch" in sys.argv:
        fetch_facilities(fac_path)

    to5179 = Transformer.from_crs(4326, 5179, always_xy=True)
    fac5174 = np.array([[float(r["x5174"]), float(r["y5174"])] for r in csv.DictReader(open(fac_path))])
    fx, fy = Transformer.from_crs(5174, 5179, always_xy=True).transform(fac5174[:, 0], fac5174[:, 1])
    sites = np.unique(np.round(np.c_[fx, fy], -1), axis=0)  # 같은 위치의 여러 허가는 한 곳으로

    pop = {}
    for line in open(pop_path, encoding="utf-8"):
        sido, sgg, n = line.strip().split("|")
        pop[(sido, sgg)] = int(n)

    def city(p):  # 구가 있는 시는 시 단위로 인구를 맞춘다 (수원시장안구 → 수원시)
        m = re.match(r"^(.+?시)(.+구)$", p["sggnm"])
        return (p["sidonm"], m.group(1) if m else p["sggnm"])

    points = []
    for f in json.load(open(dong_path, encoding="utf-8"))["features"]:
        p = f["properties"]
        pt = shape(f["geometry"]).representative_point()
        x, y = to5179.transform(pt.x, pt.y)
        points.append({"sido": p["sidonm"], "sgg": p["sggnm"], "city": city(p), "dong": p["adm_nm"].split(" ")[-1],
                       "code": p["adm_cd2"], "lat": pt.y, "lon": pt.x, "x": x, "y": y})
    per_city = {}
    for pt in points:
        per_city[pt["city"]] = per_city.get(pt["city"], 0) + 1
    missing = sorted({pt["city"] for pt in points if pt["city"] not in pop})
    if missing:
        sys.exit(f"인구 자료와 이름이 맞지 않는 시군구: {missing}")

    xy = np.array([[pt["x"], pt["y"]] for pt in points])
    weight = np.array([pop[pt["city"]] / per_city[pt["city"]] for pt in points])
    dist, _ = cKDTree(sites).query(xy, k=NEAREST_K)
    nearest = dist[:, 0] / 1000 * DETOUR
    mean_k = dist.mean(axis=1) / 1000 * DETOUR

    regions = {}
    for pt, n1, nk in zip(points, nearest, mean_k):
        regions.setdefault(pt["sido"], {}).setdefault(pt["sgg"], []).append(
            [pt["dong"], pt["code"], round(pt["lat"], 4), round(pt["lon"], 4), round(float(n1), 1), round(float(nk), 1)])

    summary = {
        "nearest": {"mean": round(float(np.average(nearest, weights=weight)), 1), **weighted_quantiles(nearest, weight)},
        f"mean{NEAREST_K}": {"mean": round(float(np.average(mean_k, weights=weight)), 1), **weighted_quantiles(mean_k, weight)},
    }
    out = {
        "generated": date.today().isoformat(),
        "method": f"행정동 대표점에서 영업 중인 건설폐기물 중간처분업체까지 직선거리 × {DETOUR}. "
                  f"대표값은 가까운 {NEAREST_K}곳 평균. 분포는 시군구 주민등록 인구 가중.",
        "detour": DETOUR, "k": NEAREST_K, "facilities": int(len(sites)), "dongs": len(points),
        "population": int(weight.sum()), "summary": summary,
        "columns": ["dong", "code", "lat", "lon", "nearest_km", f"mean{NEAREST_K}_km"],
        "regions": regions,
    }
    target = os.path.join(os.path.dirname(__file__), "..", "assets", "data", "haul-distance.json")
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    open(target, "w", encoding="utf-8").write(text)
    print(f"{len(points)}개 행정동, 처리시설 {len(sites)}곳, {len(text) / 1024:.0f} KB", file=sys.stderr)
    print(json.dumps(summary, ensure_ascii=False), file=sys.stderr)


if __name__ == "__main__":
    main()
