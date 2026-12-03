import test from "node:test";
import assert from "node:assert/strict";
import { createIfcPreview } from "../assets/js/ifc-preview.js";

function triangle(expressID, x, y) {
  return {
    expressID,
    positions: Float32Array.of(x, y, 0, x + 4, y, 0, x, y, 3),
    index: Uint32Array.of(0, 1, 2),
  };
}
const imageText = src => decodeURIComponent(src.split(",").slice(1).join(","));

test("IFC preview projects moved and stacked mesh geometry; only actual selected faces are accented", () => {
  const model = { meshes: [triangle(1, 0, 0), triangle(2, 9, 4)] };
  const neutral = imageText(createIfcPreview(model));
  assert.equal(neutral.match(/M\d+ \d+L/g).length, 2);
  assert.notEqual(neutral, imageText(createIfcPreview({ meshes: [triangle(1, 0, 0), triangle(2, 5, 9)] })));
  const selection = createIfcPreview(model, { highlightedIds: new Set([2]) });
  assert.match(imageText(selection), /data-layer="selection"/);
  assert.equal(selection, createIfcPreview(model, { highlightedIds: new Set([2]) }));
  const scope = imageText(createIfcPreview(model, { visibleIds: new Set([1]), highlightedIds: new Set([2]) }));
  assert.equal(scope.match(/M\d+ \d+L/g).length, 1);
  assert.doesNotMatch(scope, /data-layer="selection"/);
  assert.equal(createIfcPreview(model, { visibleIds: new Set() }), null);
});

test("a large model's projection quota still keeps scoped and highlighted small parts", () => {
  const meshes = Array.from({ length: 4001 }, (_, i) => triangle(i + 1, i % 50, 0));
  const small = triangle(4010, 0, 0);
  small.positions = small.positions.map(value => value / 10);
  const model = { meshes: [...meshes, small] };
  const selected = { highlightedIds: new Set([4010]) };
  assert.match(imageText(createIfcPreview(model, selected)), /data-layer="selection"/);
  const scoped = imageText(createIfcPreview(model, { ...selected, visibleIds: selected.highlightedIds }));
  assert.equal(scoped.match(/M\d+ \d+L/g).length, 2);
});

test("IFC floor and opening outlines come from geometry without flat-face triangulation", () => {
  const panel = {
    expressID: 2,
    positions: Float32Array.of(2, 1, 0, 3, 1, 0, 3, 2, 0, 2, 2, 0),
    index: Uint32Array.of(0, 1, 2, 0, 2, 3),
  };
  const model = { meshes: [triangle(1, 0, 0), panel] };
  const neutral = imageText(createIfcPreview(model));
  assert.doesNotMatch(neutral, /data-layer=/);
  const layers = { floorEdgeIds: new Set([1]), openingIds: new Set([2]), highlightedIds: new Set([1]) };
  const image = imageText(createIfcPreview(model, layers));
  const opening = image.match(/data-layer="openings" d="([^"]+)"/)?.[1];
  assert.equal(opening?.match(/M/g)?.length, 4);
  assert.match(image, /data-layer="floor-edges"/);
  assert.match(image, /data-layer="selection" fill="#ff6e28"/);
  const scoped = imageText(createIfcPreview(model, { visibleIds: new Set([1]), ...layers }));
  assert.doesNotMatch(scoped, /data-layer="openings"/);
});
