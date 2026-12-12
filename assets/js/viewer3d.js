// IFC 형상을 색으로 구분해 보여주는 3D 화면 (three.js). 부재를 누르면 onPick(expressID)를 부른다.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { demolitionEffects } from "./demolition-effects.js?v=breaker-playback-20261209";

export function createViewer(container, model, colorOf, onPick, options = {}) {
  const w = options.width ?? (container.clientWidth || 800), h = options.height ?? 440;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.localClippingEnabled = options.demolition === true;
  renderer.setPixelRatio(options.pixelRatio ?? Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h);
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const [W, H, D] = model.size;
  const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 2000);
  const d = Math.max(H * 1.4, Math.max(W, D) * 1.1);
  camera.position.set(d, H * 0.9 + d * 0.35, d * 1.1);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, H / 2, 0);
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(30, 50, 20);
  scene.add(sun);
  const grid = new THREE.GridHelper(Math.ceil(Math.max(W, D) * 2), 20, 0x8a8f99, 0x8a8f99);
  grid.material.transparent = true; grid.material.opacity = 0.25;
  if (options.grid !== false) scene.add(grid);

  const meshes = [];
  const paint = (mesh, c) => {
    mesh.visible = c != null;
    if (c == null) return;
    const [color, opacity] = Array.isArray(c) ? c : [c, 1];
    const mat = mesh.material;
    mat.color.set(color);
    mat.opacity = opacity;
    if (mat.transparent !== (opacity < 1)) mat.needsUpdate = true;
    mat.transparent = opacity < 1;
    mat.depthWrite = opacity === 1;
  };
  for (const m of model.meshes) {
    const c = colorOf(m.expressID); // 색, 또는 [색, 불투명도]
    if (c == null && !options.keepHidden) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
    g.setIndex(new THREE.BufferAttribute(m.index, 1));
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }));
    paint(mesh, c);
    mesh.userData.expressID = m.expressID;
    scene.add(mesh);
    meshes.push(mesh);
  }
  const motion = options.demolition ? demolitionEffects(scene, meshes, model.size) : null;
  let focusId = null, previousView = null;

  function focusGeometry(key, includes, padding) {
    if (key === focusId) return;
    if (key === null) {
      focusId = null;
      if (previousView) {
        camera.position.copy(previousView.position);
        controls.target.copy(previousView.target);
        previousView = null;
      }
      return;
    }
    const bounds = new THREE.Box3();
    for (const mesh of meshes) if (includes(mesh.userData.expressID)) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      bounds.union(mesh.geometry.boundingBox);
    }
    if (bounds.isEmpty()) return;
    focusId = key;
    previousView ??= { position: camera.position.clone(), target: controls.target.clone() };
    const direction = previousView.position.clone().sub(previousView.target).normalize();
    const range = bounds.getSize(new THREE.Vector3()).length() * 0.5 + Math.max(W, H, D) * padding;
    const halfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
    const fit = Math.min(halfAngle, Math.atan(Math.tan(halfAngle) * camera.aspect));
    bounds.getCenter(controls.target);
    camera.position.copy(controls.target).addScaledVector(direction, range / Math.sin(fit));
  }

  const ray = new THREE.Raycaster(), pt = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || !onPick) return; // 끌어서 돌린 것은 선택이 아니다
    const r = renderer.domElement.getBoundingClientRect();
    pt.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pt, camera);
    const hit = ray.intersectObjects(meshes.filter(m => m.visible))[0];
    onPick(hit ? hit.object.userData.expressID : null);
  });

  let alive = options.animate !== false;
  controls.update();
  (function tick() {
    if (!alive) return;
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  })();

  return {
    // 색을 다시 칠한다 (null이면 숨김). 장면을 새로 만들지 않는다.
    recolor(nextColorOf) {
      motion?.clear();
      for (const mesh of meshes) paint(mesh, nextColorOf(mesh.userData.expressID));
    },
    demolitionFrame(methodFor, progress) { motion?.frame(methodFor, progress); },
    focusDemolition(id = null, method) { focusGeometry(id, target => target === id, method === "opening" ? 0.1 : 0.065); },
    focusFloor(level, ids) { focusGeometry(`floor:${level}`, id => ids.has(id), 0.015); },
    // Navisworks·영상용 보조 (팀 기능 호환)
    canvas: renderer.domElement,
    renderNow() { controls.update(); renderer.render(scene, camera); },
    setAutoRotate(on, speed = 1.2) { controls.autoRotate = on; controls.autoRotateSpeed = speed; },
    // 보고서용 그림: 한 번 그린 직후 캔버스를 PNG로 읽는다.
    snapshot() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    },
    // 영상용: 한 번 그린 직후 2D 캔버스에 옮긴다(같은 작업 안이라 WebGL 버퍼가 남아 있다).
    drawTo(ctx, x = 0, y = 0, width = ctx.canvas.width, height = ctx.canvas.height) {
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, x, y, width, height);
    },
    dispose() {
      alive = false;
      motion?.clear();
      controls.dispose();
      for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
