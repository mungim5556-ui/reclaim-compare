import test from "node:test";
import assert from "node:assert/strict";
import { limitedIfcResults } from "../assets/js/limited-ifc-results.js";
import { identifyIfcServices } from "../assets/js/service-salvage.js";

const part = (stream, tons) => ({ stream, tons });

test("groups model quantities without counting excluded material or inventing a floor", () => {
  const storeys = [{ name: "같은 이름" }, { name: "같은 이름" }];
  const quantities = limitedIfcResults([
    { category: "wall", storeyIndex: 1, parts: [part("concrete", 10), part("concrete", 2), part("board", 1)] },
    { category: "wall", storeyIndex: 2, guessed: true, parts: [part("masonry", 8)] },
    { category: "slab", floor: 1, storeyIndex: null, parts: [part("concrete", 5), part("excluded", 12)] },
    { category: "window", storeyIndex: 1, parts: [part("glass", 0)] },
    { category: "other", storeyIndex: 1, parts: [part("excluded", 6)] },
  ], storeys);

  assert.equal(quantities.totalTons, 26);
  assert.equal(quantities.quantifiedElements, 3);
  assert.equal(quantities.unquantifiedElements, 1);
  assert.equal(quantities.estimatedElements, 1);
  assert.equal(quantities.excludedElements, 1);
  assert.deepEqual(quantities.materials.map(({ key, tons, count }) => [key, tons, count]),
    [["concrete", 17, 2], ["masonry", 8, 1], ["board", 1, 1]]);
  assert.deepEqual(quantities.categories.map(({ key, tons, count }) => [key, tons, count]),
    [["wall", 21, 2], ["slab", 5, 1]]);
  assert.deepEqual(quantities.levels.map(({ label, tons }) => [label, tons]),
    [["같은 이름 (레벨 1)", 13], ["같은 이름 (레벨 2)", 8], ["층 미지정", 5]]);
});

test("counts modeled cable once and leaves unknown service masses unresolved", () => {
  const services = [
    { expressID: 1, category: "pipe", floor: 2, kind: "cable", tons: 3, replaces: [2] },
    { expressID: 3, category: "pipe", floor: 2, kind: "copperPipe", tons: null },
    { expressID: 4, category: "pipe", floor: 1, kind: "cable", tons: null },
  ];
  const classified = identifyIfcServices([
    { expressID: 2, category: "pipe", parts: [part("copper", 5)] },
    { expressID: 3, category: "pipe", parts: [part("copper", 7)] },
  ], services);
  const quantities = limitedIfcResults(classified, [{ name: "1층" }, { name: "2층" }], services);

  assert.equal(quantities.totalTons, 3);
  assert.equal(quantities.quantifiedElements, 1);
  assert.equal(quantities.unquantifiedElements, 2);
  assert.equal(quantities.unknownServiceElements, 2);
  assert.deepEqual(quantities.materials, [{ key: "cable", label: "피복 폐전선", tons: 3, count: 1 }]);
  assert.deepEqual(quantities.levels, [{ key: "2", label: "2층", tons: 3, count: 1 }]);
});

test("distinguishes missing mass from explicitly modeled zero service mass", () => {
  const missing = limitedIfcResults([{ category: "wall", parts: [part("concrete", NaN)] }]);
  assert.equal(missing.totalTons, null);
  assert.equal(missing.unquantifiedElements, 1);
  assert.deepEqual(missing.materials, []);
  assert.equal(limitedIfcResults([]).totalTons, null);

  const services = [{ expressID: 1, category: "pipe", kind: "cable", tons: 0 }];
  const knownZero = limitedIfcResults(identifyIfcServices([], services), [], services);
  assert.equal(knownZero.totalTons, 0);
  assert.equal(knownZero.quantifiedElements, 1);
  assert.equal(knownZero.materials[0].tons, 0);
});
