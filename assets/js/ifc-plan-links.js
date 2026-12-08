// 원본과 도면에 맞춰 수정한 IFC를 같은 계획서에 연결한다. 이름이 같은 다른 모델에는 적용하지 않는다.
const sources = [
  {
    caseFile: "01-house.json",
    hashes: ["932494c18be9ca9681ac97b101b9a1c172f1efd7a976a5d73d68dc77e49d986a", "9b532ae6b97a0188fe930f7f401ac1b1ef29532b4a18518908650be8cfc11ad0"],
  }, {
    caseFile: "02-shops.json",
    hashes: ["de0ee7556962d356f80a317b79999a7ba21808488b606bf5769ffde48df54e0e", "8219121afe8de76ad878150d240b20db20ab8db0c883d06ab51b0e905f7eccc4"],
  }, {
    caseFile: "03-multifamily-transfer.json",
    hashes: ["9955b8c35f7769961e315c49ceb6fc3d808df810237e2d744d312a93e91c9f51", "e8e50ff7976afbe87e08368c52076b8569f808b78967080bab9787c4f9baf579"],
  }, {
    caseFile: "04-apartment.json",
    hashes: ["7183f1414672ee0c8bb7f3aad2f07ca4fe31f00c722099531d36b45868cd25ce", "186241935dec4998545704eda0b6aae00d2dfcae4115e0f1dc58249b2c02bcf4"],
  }, {
    caseFile: "05-office-above.json",
    hashes: ["751394708fd409fd752605514aabf4e49b1eac1b3a337d3a71aa8cdf334dcc97", "ef4c6c3ad0b339de001d9a91bc52e027e9cf39dc5b845294deb9995e77e0ede9"],
  }, {
    caseFile: "06-office-below.json",
    hashes: ["38391477cec44a75adc05399b68c22e76cea1ab49a35f5a340804cc42d0081cc", "a456c1f601a33c2bf11033010a2b1df1a1c4f988d46328882c577f898185ffa6"],
  }, {
    caseFile: "07-factory.json",
    hashes: ["db1384a717b94437e38e4d544447fc94f7dd76d0835ea30d19ba6d3e6aba3073", "6e6c8e3031bad15b9ceeec20d43210be11076fff13dc676043fe984ea7b971f2"],
    finishFallbackDisabled: true, serviceAreaExcluded: true,
    comparisonLimit: "계획서 범위에 해당하는 바닥 슬래브와 나머지 IFC 물량을 확인하고 철골 절단·인양 견적을 확보해야 합니다.",
    planReference: {
      wasteTons: { concrete: 25000, mixed: 100, wood: 150, resin: 10 },
      wasteScope: "주1동·부속동 포함 범위 미확인",
      wastePage: 17,
      asbestosArea: { roof: 26752, ceiling: 18750 },
      asbestosPage: 147,
    },
  }, {
    validationId: "noryangjin-67-8", usage: "비주거 RC", applyWorkSchedule: true,
    hashes: ["3978b62f946ea890f42872a89f95d2a280da1473ebf45aaa013174f756022fc3", "6f0d851bec3d7ace13b33902dafcf8900b612f1094329b7e1ddb705e5c64efea"],
  }, {
    validationId: "pungsaeng", usage: "비주거 RC",
    hashes: ["198022df336d198de06e0e7c9a39fb747659364d2e9a0ab912ee15792ccbd325", "0f70d359ce065eb3ef90e307840aca5fc0b4db9dfbd5da989f6924d3388f3394"],
  }, {
    validationId: "gijang-dongbu", usage: "단독주택",
    hashes: ["c7a2df339839f28511f39bc032edd174c4bb53efbe928b61d8cc54d1905a60f4", "eab4ce2f5c9cb706e4a35810fe1f75360c851aeba0c367bf300878522c1b05dd"],
  }, {
    validationId: "jeongseon-post", usage: "단독주택",
    hashes: ["56e606ce50c03131ab5b8e955e8a8b3e6082f3370226013e22142e98fcc967a8", "ef8c9a5b1a8f4ccb3a86586372be3024fbb882c25486c294279c5b08a7a48f45"],
  }, {
    validationId: "seodaesin-474-47", usage: "비주거 RC",
    hashes: ["5149423472c717fc72e4db992187cc7a3f9650164a097389a0d8adfb8a45fea9", "f7e0174e975a6e15d7f8e52f394d7d6248cb32b2ec7d4c22343c223f5d171ac9",
      "1efa590600eabd554be4b75c9a2b6e03a429c7eba94d882f56de2f6784d24aee", "fa4060c21c8d147c5669225f34958af4b16f0efd1dc2f7e629c2c06f9f174043"],
  }, {
    validationId: "myeongdong-2-20", usage: "비주거 RC", restrictPartial: true,
    hashes: ["1018a28b042f0d3f92c5c9c4e3ca688c7f3dfd68f9d639c000a72c3ea5d2ce16", "17b13afb7f98ad367dc3c091d5fbcf7b86e42fce0395b58c4aea97ba95a7e09b"],
  }, {
    validationId: "beomil-830-72", usage: "공동주택", restrictPartial: true,
    hashes: ["e3f77ea809a0dcb4b5fe738638fbdf54919a8eb00e14718f1213d7a8d9bdb513", "02ec3557de3ebe31dea8dcfbe2f3f92648f65b35ad832dcac18814a3be6ec505"],
  }, {
    validationId: "junggu-resource", usage: "비주거 RC", restrictPartial: true,
    hashes: ["8fb86408446e9212435e41aa05d446915a10bff6724f88e4da3e50196c78a534", "57be14ce7ac178ba73badd0fd2567546812d90e1f6ceee7f753845d130e0615d"],
  }, {
    validationId: "pungsaeng-canopy", usage: "비주거 철골", materialsOnly: true,
    hashes: ["da47c74db6efd40b051aeec4cfb59b59ae5f405f86952bc9c6addbde976d0b8d", "a943615f4081fc22e23a6eed21080471f49213bd09952420b8c7f3adb1ac835d"],
  }, {
    validationId: "bupyeong-golf", usage: "비주거 철골", materialsOnly: true,
    hashes: ["652f3d747d8b33492eb870cb8174416b4646f7dcef7b28d9d8166807327c5d17", "356a0c1b3d52831e33350f890793501edf174e22c5ca7f7f9ee64e8f201463df"],
  }, {
    validationId: "nonhyeon-124-1", usage: "비주거 RC",
    hashes: ["5082779404a13f81a1a1cf5a12d0bdb8074e2e43adcdeb8155cbb31a75f6f8a8"],
  },
];

const byHash = new Map(sources.flatMap(({ hashes, ...plan }) => hashes.map(hash => [hash, plan])));

export const uploadedPlanCase = hash => byHash.get(hash);

// 검증표의 계획서 확인값만 실제 IFC의 참고 조건으로 변환한다.
export function validationPlan(row, link) {
  return {
    building: {
      name: row.name,
      wasteUnit: link.usage,
      demolition_area_m2: link.materialsOnly ? undefined : row.area_m2,
      floors_above: link.materialsOnly ? undefined : row.floors,
      height_m: link.materialsOnly ? undefined : row.height_m,
    },
    demolition: {
      scope: row.scope,
      site: row.site,
      equipment: row.equipment,
      method: row.equipment === "mounted" ? "장비 탑재 해체" : undefined,
    },
    source: { document: row.source, validation_id: row.id },
  };
}
