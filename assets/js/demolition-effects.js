import * as THREE from "three";
import { breakerTool, crusherTool, disposeEffect, rubbleEffect, sawEffect } from "./demolition-tools.js?v=breaker-playback-20261209";

const ease = (start, end, value) => THREE.MathUtils.smoothstep(value, start, end);

export function demolitionEffects(scene, meshes, size) {
  const extent = Math.max(...size);
  let selection = null;
  let active = [];

  function clear() {
    for (const { mesh, copy, opacity, transparent, effects } of active) {
      mesh.position.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      Object.assign(mesh.material, { opacity, transparent, depthWrite: !transparent, clippingPlanes: null, needsUpdate: true });
      if (copy) {
        scene.remove(copy);
        copy.material.dispose();
      }
      for (const effect of effects) disposeEffect(scene, effect.root);
    }
    selection = null;
    active = [];
  }

  function setup(methodFor) {
    clear();
    selection = methodFor;
    let sawAdded = false, breakerAdded = false, crusherAdded = false, rubbleCount = 0;
    for (const mesh of meshes) {
      const method = mesh.visible && methodFor(mesh.userData.expressID);
      if (!method) continue;
      mesh.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
      const bounds = mesh.geometry.boundingBox;
      const dimensions = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const part = { mesh, method, bounds, dimensions, center, opacity: mesh.material.opacity, transparent: mesh.material.transparent, effects: [] };
      if (method === "cut") {
        part.axis = dimensions.y > Math.max(dimensions.x, dimensions.z) ? "y" : dimensions.x >= dimensions.z ? "x" : "z";
        const normal = new THREE.Vector3();
        normal[part.axis] = 1;
        part.planes = [new THREE.Plane(normal), new THREE.Plane(normal.clone().negate())];
        part.copy = new THREE.Mesh(mesh.geometry, mesh.material.clone());
        mesh.material.clippingPlanes = [part.planes[0]];
        part.copy.material.clippingPlanes = [part.planes[1]];
        part.copy.material.color.lerp(new THREE.Color("#ceecff"), 0.42);
        scene.add(part.copy);
        if (!sawAdded) {
          part.effects.push(sawEffect(scene, part, extent));
          sawAdded = true;
        }
      } else if ((method === "crush" || method === "mech") && rubbleCount < 12) {
        part.rubble = rubbleEffect(scene, part, extent);
        part.effects.push(part.rubble);
        rubbleCount++;
        if (method === "crush" && !crusherAdded) { part.effects.push(crusherTool(scene, part, extent)); crusherAdded = true; }
        if (method === "mech" && !breakerAdded) { part.effects.push(breakerTool(scene, part, extent)); breakerAdded = true; }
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
    const fade = 1 - ease(0.82, 1, progress);
    for (const { mesh, method, bounds, dimensions, center, opacity, axis, planes, copy, rubble, effects } of active) {
      mesh.material.opacity = opacity * fade;
      if (method === "cut") {
        const gap = Math.min(Math.max(dimensions[axis] * 0.2, extent * 0.018), extent * 0.12) * ease(0.60, 0.86, progress);
        mesh.position[axis] = gap;
        copy.position[axis] = -gap;
        planes[0].constant = -center[axis] - gap;
        planes[1].constant = center[axis] - gap;
        copy.material.opacity = opacity * fade;
      } else if (method === "mech") {
        mesh.position.y = Math.sin(progress * 110) * extent * 0.004 * ease(0.17, 0.34, progress);
        if (rubble) mesh.material.opacity *= 1 - ease(0.48, 0.63, progress);
        else mesh.scale.y = 1 - 0.75 * ease(0.55, 0.95, progress);
      } else if (method === "crush" || method === "together") {
        const compressed = rubble ? 0.24 * ease(0.34, 0.54, progress) : 0.84 * moving;
        mesh.scale.y = 1 - compressed;
        const drop = Math.min(Math.max(0, bounds.min.y), extent * 0.022);
        mesh.position.y = bounds.min.y * compressed - drop * (rubble ? 0 : moving);
        if (rubble) {
          mesh.material.opacity *= 1 - ease(0.48, 0.60, progress);
          mesh.position.x = Math.sin(progress * 125) * extent * 0.004 * ease(0.34, 0.46, progress);
        }
      } else if (["opening", "services", "metal", "finish"].includes(method)) {
        const outward = dimensions.x < dimensions.z ? "x" : "z";
        mesh.position[outward] = (Math.sign(center[outward]) || 1) * extent * 0.10 * moving;
        mesh.position.y = extent * 0.012 * moving;
      }
      for (const effect of effects) effect.frame(progress);
    }
  }
  return { clear, frame };
}
