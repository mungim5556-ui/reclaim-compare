import * as THREE from "three";

const ease = (start, end, value) => THREE.MathUtils.smoothstep(value, start, end);

export function demolitionEffects(scene, meshes, size) {
  const extent = Math.max(...size);
  let selection = null;
  let active = [];

  function clear() {
    for (const { mesh, copy, opacity, transparent } of active) {
      mesh.position.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      Object.assign(mesh.material, { opacity, transparent, depthWrite: !transparent, clippingPlanes: null, needsUpdate: true });
      if (copy) {
        scene.remove(copy);
        copy.material.dispose();
      }
    }
    selection = null;
    active = [];
  }

  function setup(methodFor) {
    clear();
    selection = methodFor;
    for (const mesh of meshes) {
      const method = mesh.visible && methodFor(mesh.userData.expressID);
      if (!method) continue;
      mesh.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
      const bounds = mesh.geometry.boundingBox;
      const dimensions = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const part = { mesh, method, bounds, dimensions, center, opacity: mesh.material.opacity, transparent: mesh.material.transparent };
      if (method === "cut") {
        part.axis = dimensions.y > Math.max(dimensions.x, dimensions.z) ? "y" : dimensions.x >= dimensions.z ? "x" : "z";
        const normal = new THREE.Vector3();
        normal[part.axis] = 1;
        part.planes = [new THREE.Plane(normal), new THREE.Plane(normal.clone().negate())];
        part.copy = new THREE.Mesh(mesh.geometry, mesh.material.clone());
        mesh.material.clippingPlanes = [part.planes[0]];
        part.copy.material.clippingPlanes = [part.planes[1]];
        part.copy.material.color.lerp(new THREE.Color("#ffe098"), 0.55);
        scene.add(part.copy);
      }
      for (const target of [mesh, part.copy].filter(Boolean)) {
        Object.assign(target.material, { transparent: true, depthWrite: false, needsUpdate: true });
      }
      active.push(part);
    }
  }

  function frame(methodFor, progress) {
    if (!methodFor) { clear(); return; }
    if (selection !== methodFor) setup(methodFor);
    const moving = ease(0.15, 0.82, progress);
    const fade = 1 - ease(0.68, 1, progress);
    for (const { mesh, method, bounds, dimensions, center, opacity, axis, planes, copy } of active) {
      mesh.material.opacity = opacity * fade;
      if (method === "cut") {
        const gap = Math.min(Math.max(dimensions[axis] * 0.2, extent * 0.018), extent * 0.12) * moving;
        mesh.position[axis] = gap;
        copy.position[axis] = -gap;
        planes[0].constant = -center[axis] - gap;
        planes[1].constant = center[axis] - gap;
        copy.material.opacity = opacity * fade;
      } else if (method === "crush" || method === "together") {
        mesh.scale.y = 1 - 0.84 * moving;
        const drop = Math.min(Math.max(0, bounds.min.y), extent * 0.022);
        mesh.position.y = bounds.min.y * (1 - mesh.scale.y) - drop * moving;
      } else if (["opening", "services", "metal", "finish"].includes(method)) {
        const outward = dimensions.x < dimensions.z ? "x" : "z";
        mesh.position[outward] = (Math.sign(center[outward]) || 1) * extent * 0.10 * moving;
        mesh.position.y = extent * 0.012 * moving;
      }
    }
  }
  return { clear, frame };
}
