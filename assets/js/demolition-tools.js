import * as THREE from "three";

const axes = ["x", "y", "z"];
const axisVector = axis => new THREE.Vector3().setComponent(axes.indexOf(axis), 1);
const ease = (start, end, value) => THREE.MathUtils.smoothstep(value, start, end);
const metal = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.35, ...extra });

function box(parent, material, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  parent.add(mesh);
}

export function disposeEffect(scene, root) {
  const geometries = new Set(), materials = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  scene.remove(root);
}

export function sawEffect(scene, { axis, bounds, center, dimensions }, extent) {
  const [travel, face] = axes.filter(name => name !== axis).sort((a, b) => dimensions[b] - dimensions[a]);
  const radius = THREE.MathUtils.clamp(dimensions[travel] * 0.23, extent * 0.027, extent * 0.060);
  const root = new THREE.Group();
  const tool = new THREE.Group();
  tool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axisVector(axis));
  tool.scale.setScalar(radius);
  root.add(tool);

  const teeth = new THREE.Shape();
  for (let i = 0; i < 72; i++) {
    const r = i % 3 === 0 ? 1 : 0.88;
    const angle = i * Math.PI / 36;
    if (i === 0) teeth.moveTo(r, 0);
    else teeth.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  teeth.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(teeth, { depth: 0.09, bevelEnabled: false }), metal("#cad9e5"));
  blade.position.z = 0.43;
  tool.add(blade);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.63, 16), metal("#2a3c4e"));
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.29;
  tool.add(hub);
  box(tool, metal("#e6ac35"), [0.66, 0.44, 0.58], [0, 0.53, -0.05]);
  box(tool, metal("#273544"), [0.48, 0.12, 0.24], [0, 0.81, -0.06]);

  const seam = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.052, radius * 0.052, 1, 6),
    new THREE.MeshBasicMaterial({ color: "#a6eaff", depthTest: false, depthWrite: false }));
  seam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisVector(travel));
  seam.renderOrder = 8;
  root.add(seam);
  scene.add(root);

  return {
    root,
    frame(progress) {
      const amount = ease(0.07, 0.6, progress);
      const start = bounds.max[travel], finish = bounds.min[travel];
      const at = THREE.MathUtils.lerp(start, finish, amount);
      tool.visible = progress < 0.68;
      tool.position.copy(center);
      tool.position[travel] = at;
      tool.position[face] = bounds.max[face] + radius * (0.35 + 1.5 * ease(0.6, 0.7, progress));
      blade.rotation.z = -progress * Math.PI * 22;
      seam.visible = amount > 0 && progress < 0.68;
      seam.position.copy(center);
      seam.position[face] = bounds.max[face] + radius * 0.04;
      seam.position[travel] = (start + at) / 2;
      seam.scale.y = Math.max(0.001, start - at);
    },
  };
}

export function crusherTool(scene, { bounds, center, dimensions }, extent) {
  const face = dimensions.x < dimensions.z ? "x" : "z";
  const lateral = face === "x" ? "z" : "x";
  const radius = THREE.MathUtils.clamp(Math.max(dimensions[lateral], dimensions.y) * 0.22, extent * 0.032, extent * 0.075);
  const root = new THREE.Group();
  root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axisVector(face));
  root.scale.setScalar(radius);
  box(root, metal("#d4a02d"), [1.12, 0.52, 0.6], [0, 0.62, 0]);
  const joint = metal("#465464");
  box(root, joint, [0.42, 0.78, 0.38], [0, 1.12, 0]);
  for (const x of [-0.36, 0.36]) box(root, joint, [0.28, 0.55, 0.32], [x, 0.19, 0]);
  const profile = new THREE.Shape();
  const points = [[0, 0], [0.23, -0.05], [0.40, -0.65], [0.33, -1.09], [0.12, -1.42], [-0.15, -1.42], [0.07, -0.94], [-0.10, -0.38]];
  profile.moveTo(...points[0]);
  for (const point of points.slice(1)) profile.lineTo(...point);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: 0.27, bevelEnabled: false }).translate(0, 0, -0.14);
  const jawMat = metal("#687784");
  const right = new THREE.Mesh(geometry, jawMat);
  const left = new THREE.Mesh(geometry, jawMat);
  right.position.x = 0.36;
  left.position.x = -0.36;
  left.scale.x = -1;
  root.add(right, left);
  scene.add(root);
  return {
    root,
    frame(progress) {
      const approach = ease(0.02, 0.39, progress);
      const close = ease(0.30, 0.52, progress);
      root.visible = progress < 0.82;
      root.position.copy(center);
      root.position.y += radius * (0.46 + (1 - approach) * 0.9 + ease(0.6, 0.82, progress));
      root.position[face] = bounds.max[face] + radius * (0.45 + (1 - approach) * 1.65);
      right.rotation.z = 0.56 - close * 0.74;
      left.rotation.z = -right.rotation.z;
    },
  };
}

export function breakerTool(scene, { bounds, center, dimensions }, extent) {
  const [face, wide, long] = [...axes].sort((a, b) => dimensions[a] - dimensions[b]);
  const radius = THREE.MathUtils.clamp(dimensions[long] * 0.29, extent * 0.029, extent * 0.070);
  const root = new THREE.Group();
  const tool = new THREE.Group();
  tool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisVector(face));
  tool.scale.setScalar(radius);
  root.add(tool);

  const steel = metal("#35495b"), amber = metal("#e3b641");
  box(tool, amber, [0.53, 0.90, 0.54], [0, 0.47, 0]);
  box(tool, steel, [0.34, 0.52, 0.35], [0, 1.04, 0]);
  box(tool, steel, [0.50, 0.16, 0.49], [0, 0.11, 0]);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.027, 0.62, 7), metal("#a7bbcd"));
  tool.add(tip);

  const point = (x, y) => {
    const p = center.clone();
    p[face] = bounds.max[face] + radius * 0.025;
    p[wide] += x * dimensions[wide];
    p[long] += y * dimensions[long];
    return p;
  };
  const origin = point(0, 0);
  const vertices = [
    origin, point(0.08, 0.12), point(0.08, 0.12), point(-0.02, 0.25),
    point(-0.02, 0.25), point(0.15, 0.42), point(0.08, 0.12), point(0.31, 0.21),
    origin, point(-0.09, -0.14), point(-0.09, -0.14), point(0.04, -0.29),
    point(0.04, -0.29), point(-0.14, -0.44), point(-0.09, -0.14), point(-0.31, -0.23),
  ];
  const crack = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(vertices),
    new THREE.LineBasicMaterial({ color: "#fff0a9", depthTest: false, depthWrite: false, transparent: true }));
  crack.renderOrder = 9;
  root.add(crack);
  scene.add(root);

  return {
    root,
    frame(progress) {
      const approach = ease(0, 0.22, progress);
      const retreat = ease(0.62, 0.85, progress);
      const pulse = progress > 0.17 && progress < 0.62 ? Math.abs(Math.sin(progress * 19 * Math.PI)) ** 3 : 0;
      tool.visible = progress < 0.86;
      tool.position.copy(center);
      tool.position[face] = bounds.max[face] + radius * (0.51 + (1 - approach) * 1.3 + retreat * 1.4 - 0.11 * pulse);
      tip.position.y = -0.21 - 0.07 * pulse;
      crack.visible = progress >= 0.22 && progress < 0.69;
      crack.geometry.setDrawRange(0, 2 * Math.ceil(ease(0.21, 0.48, progress) * vertices.length / 2));
      crack.material.opacity = 1 - ease(0.52, 0.69, progress);
    },
  };
}

export function rubbleEffect(scene, { mesh, bounds, center, dimensions }, extent) {
  const ordered = [...axes].sort((a, b) => dimensions[b] - dimensions[a]);
  const [long, wide, thin] = ordered;
  const tiles = dimensions[wide] > dimensions[long] * 0.18 ? [4, 3] : [6, 1];
  const root = new THREE.Group();
  const geometry = new THREE.DodecahedronGeometry(1, 0);
  const materials = [0.52, 0.77, 1].map(value => metal(mesh.material.color.clone().multiplyScalar(value), { transparent: true }));
  const pieces = [];
  for (let i = 0; i < tiles[0]; i++) for (let j = 0; j < tiles[1]; j++) {
    const index = pieces.length;
    const initial = center.clone();
    initial[long] = bounds.min[long] + dimensions[long] * (i + 0.5) / tiles[0];
    initial[wide] = bounds.min[wide] + dimensions[wide] * (j + 0.5) / tiles[1];
    const piece = new THREE.Mesh(geometry, materials[index % materials.length]);
    const irregularity = 0.78 + (index * 13 % 9) * 0.025;
    piece.scale[long] = dimensions[long] / tiles[0] * 0.53 * irregularity;
    piece.scale[wide] = dimensions[wide] / tiles[1] * 0.53 * irregularity;
    piece.scale[thin] = Math.max(dimensions[thin] * 0.68 * irregularity, extent * 0.003);
    root.add(piece);
    pieces.push({ piece, initial });
  }
  scene.add(root);
  const spread = extent * 0.05;
  const floor = Math.max(0, bounds.min.y - extent * 0.042);
  return {
    root,
    frame(progress) {
      const travel = THREE.MathUtils.clamp((progress - 0.48) / 0.45, 0, 1);
      root.visible = travel > 0;
      for (const material of materials) material.opacity = 1 - ease(0.82, 1, progress);
      pieces.forEach(({ piece, initial }, i) => {
        piece.position.set(initial.x + Math.sin(i * 2.3) * spread * travel,
          Math.max(floor + piece.scale.y, initial.y + spread * 0.5 * travel - extent * 0.09 * travel ** 2),
          initial.z + Math.cos(i * 2.3) * spread * travel);
        piece.rotation.set(i * 0.5 * travel, i * -0.37 * travel, (i - 2) * 0.54 * travel);
      });
    },
  };
}
