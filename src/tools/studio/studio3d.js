import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import helvetiker from 'three/examples/fonts/helvetiker_bold.typeface.json';
import optimer from 'three/examples/fonts/optimer_bold.typeface.json';
import gentilis from 'three/examples/fonts/gentilis_bold.typeface.json';
import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-param-reassign */

// ───────────────────────────────────────────────────────────────────────────
// 3D Studio — SVG → 3D + primitives, per-part editing, PBR materials with a
// reusable material library, multi-light rig, environments, camera views,
// orthographic/perspective, project files, PNG/GLB/STL/OBJ + turntable video.
// ───────────────────────────────────────────────────────────────────────────
const SAMPLE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#ff5a5f" d="M50 88 C20 66 6 50 6 32 C6 18 17 8 30 8 C39 8 46 13 50 20 C54 13 61 8 70 8 C83 8 94 18 94 32 C94 50 80 66 50 88Z"/><circle fill="#ffffff" cx="32" cy="30" r="7"/></svg>';
const FONTS = { Helvetiker: helvetiker, Optimer: optimer, Gentilis: gentilis };
const MATP = {
  'Glossy plastic': { roughness: 0.25, metalness: 0, clearcoat: 1, transmission: 0, sheen: 0 },
  'Matte clay': { roughness: 0.92, metalness: 0, clearcoat: 0, transmission: 0, sheen: 0 },
  'Satin (Principled)': { roughness: 0.45, metalness: 0, clearcoat: 0.3, transmission: 0, sheen: 0.2 },
  Gold: { roughness: 0.22, metalness: 1, clearcoat: 0, transmission: 0, sheen: 0, color: '#ffc86b' },
  Chrome: { roughness: 0.04, metalness: 1, clearcoat: 0, transmission: 0, sheen: 0, color: '#ffffff' },
  'Coloured metal': { roughness: 0.3, metalness: 0.9, clearcoat: 0.2, transmission: 0, sheen: 0 },
  'Glass (refraction)': { roughness: 0.02, metalness: 0, clearcoat: 0, transmission: 1, sheen: 0, ior: 1.45, thickness: 1.2 },
  'Frosted glass': { roughness: 0.45, metalness: 0, clearcoat: 0, transmission: 1, sheen: 0, ior: 1.45, thickness: 1.5 },
  'Balloon / inflated': { roughness: 0.35, metalness: 0, clearcoat: 0.6, transmission: 0, sheen: 1 },
  Rubber: { roughness: 0.7, metalness: 0, clearcoat: 0, transmission: 0, sheen: 0.4 },
  Ceramic: { roughness: 0.15, metalness: 0, clearcoat: 1, transmission: 0, sheen: 0 },
  'Neon (emissive)': { roughness: 0.4, metalness: 0, clearcoat: 0, transmission: 0, sheen: 0, emissive: 2 },
  'Cartoon (toon)': { toon: true },
};
const defMat = (color = '#4f8cff', preset = 'Glossy plastic') => ({ preset, color, color2: '#ff6ec7', gradient: false, invert: false, flat: false, ...MATP[preset], emissive: MATP[preset].emissive || 0, ior: MATP[preset].ior || 1.5, thickness: MATP[preset].thickness || 1 });
const inv = (hex) => { const [r, g, b] = U.rgb(hex); return U.hex(255 - r, 255 - g, 255 - b); };

export function mount(root) {
  let items = []; let sel = null; let uid = 0; let lights = []; let matLib = U.store.get('matLib', {});
  root.innerHTML = `<div class="split" style="grid-template-columns:360px minmax(0,1fr)"><div>
    <div class="card col"><h3>➕ Add</h3>
      <div class="dz"></div>
      <div class="row">${['Cube', 'Sphere', 'Cylinder', 'Torus', 'Cone', 'Rounded Card', 'Plane', 'Backdrop'].map((p) => `<button class="sec small" data-prim="${p}">${p}</button>`).join('')}</div>
      <div class="row"><input class="txt" placeholder="3D text…" value="HELLO" style="flex:1"><select class="tfont">${Object.keys(FONTS).map((f) => `<option>${f}</option>`).join('')}</select><button class="small" data-a="addText">Add text</button></div></div>
    <div class="card col"><h3>🧩 Objects <span class="small muted">(click a part in the viewport too)</span></h3><div class="list col" style="gap:4px;max-height:220px;overflow:auto"></div></div>
    <div class="card col insp"></div>
    <div class="card col"><h3>💡 Lights</h3><div class="lts col"></div><div class="row"><button class="sec small" data-addl="dir">+ Directional</button><button class="sec small" data-addl="point">+ Point</button><button class="sec small" data-addl="spot">+ Spot</button></div></div>
    <div class="card col envc"><h3>🌅 Environment & camera</h3>
      <div class="row"><label style="flex:1">Environment<select data-e="env"><option>Studio</option><option>Soft white</option><option>Sunset</option><option>Night</option><option>None</option></select></label><label>Env strength<input type="range" data-e="envI" min="0" max="3" step="0.05" value="1"></label></div>
      <div class="row"><label>Background<input type="color" data-e="bg" value="#eef1f6"></label><label>Gradient to<input type="color" data-e="bg2" value="#d5dbe6"></label><label class="chk"><input type="checkbox" data-e="bgGrad" checked> Gradient</label><label class="chk"><input type="checkbox" data-e="transp"> Transparent</label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-e="ground" checked> Ground shadow</label><label>Shadow<input type="range" data-e="shOp" min="0" max="0.6" step="0.01" value="0.2"></label><label>Exposure<input type="range" data-e="expo" min="0.3" max="2.5" step="0.01" value="1"></label></div>
      <div class="row"><label style="flex:1">Projection<select data-e="proj"><option>Perspective</option><option>Orthographic</option></select></label><label>FOV<input type="range" data-e="fov" min="10" max="80" step="1" value="32"></label></div>
      <div class="row">${['Front', 'Back', 'Left', 'Right', 'Top', 'Bottom', 'Camera'].map((v) => `<button class="sec small" data-view="${v}">${v}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" data-e="spin"> Auto-rotate preview</label></div>
    <div class="card col"><h3>💾 Project & export</h3>
      <div class="row"><button class="sec small" data-a="save">Save .3dstudio</button><label class="small">Open<input type="file" class="projIn" accept=".3dstudio,.json" style="width:120px"></label><button class="sec small" data-a="clear">New</button></div>
      <div class="row"><label>Frame<select data-x="frame"><option value="1920x1080">1920×1080</option><option value="3840x2160">3840×2160 (4K)</option><option value="4000x4000" selected>4000×4000</option><option value="6000x4000">6000×4000 (stock)</option><option value="1080x1920">1080×1920</option><option value="2000x2000">2000×2000</option></select></label><button data-a="png">PNG</button></div>
      <div class="row"><button class="sec small" data-a="glb">GLB</button><button class="sec small" data-a="stl">STL (3D print)</button><button class="sec small" data-a="obj">OBJ</button></div>
      <div class="row"><label>Turntable<select data-x="tt"><option value="4">4 s</option><option value="6" selected>6 s</option><option value="10">10 s</option></select></label><label>Video<select data-x="vsize"><option value="1920x1080">1080p</option><option value="1080x1080">Square</option><option value="1080x1920">Vertical</option><option value="3840x2160">4K</option></select></label><button class="sec" data-a="vid">● 360° video</button></div>
      <div class="progress"><div></div></div><div class="small muted st">Drag = orbit · right-drag / Shift+drag = pan · scroll = zoom · click = select</div></div>
  </div><div class="preview" style="padding:0;min-height:560px;overflow:hidden;position:sticky;top:70px"><div class="vp" style="width:100%;height:620px"></div></div></div>`;
  const $ = (s) => U.$(s, root); const vp = $('.vp'); const st = $('.st'); const bar = $('.progress div');
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  vp.append(renderer.domElement); renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;max-height:none';
  const scene = new THREE.Scene(); const pmrem = new THREE.PMREMGenerator(renderer);
  const persp = new THREE.PerspectiveCamera(32, 1, 0.05, 200); persp.position.set(0, 0.6, 6.5);
  const ortho = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.05, 200); ortho.position.copy(persp.position);
  let camera = persp; let controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
  const world = new THREE.Group(); scene.add(world);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.position.y = -1.4; scene.add(ground);
  const helper = new THREE.BoxHelper(undefined, 0x10b981); helper.visible = false; scene.add(helper);
  const env = () => Object.fromEntries(U.$$('[data-e]', root).map((el) => [el.dataset.e, el.type === 'checkbox' ? el.checked : el.value]));
  const font = (n) => new FontLoader().parse(FONTS[n] || helvetiker);

  // ── materials ──
  function buildMat(m) {
    const col = m.invert ? inv(m.color) : m.color;
    if (m.toon) return new THREE.MeshToonMaterial({ color: m.gradient ? '#ffffff' : col, vertexColors: m.gradient, flatShading: m.flat });
    return new THREE.MeshPhysicalMaterial({ color: m.gradient ? '#ffffff' : col, vertexColors: m.gradient, roughness: m.roughness, metalness: m.metalness, clearcoat: m.clearcoat, clearcoatRoughness: 0.1, transmission: m.transmission, thickness: m.thickness, ior: m.ior, sheen: m.sheen, sheenColor: new THREE.Color('#ffffff'), emissive: new THREE.Color(col), emissiveIntensity: m.emissive || 0, flatShading: m.flat, side: THREE.DoubleSide, envMapIntensity: +env().envI });
  }
  function gradColors(mesh, m) {
    const g = mesh.geometry; if (!m.gradient) { g.deleteAttribute && g.deleteAttribute('color'); return; } g.computeBoundingBox(); const b = g.boundingBox; const c1 = new THREE.Color(m.invert ? inv(m.color) : m.color); const c2 = new THREE.Color(m.invert ? inv(m.color2) : m.color2);
    const pos = g.attributes.position; const arr = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i += 1) { const t = (pos.getY(i) - b.min.y) / ((b.max.y - b.min.y) || 1); const c = c1.clone().lerp(c2, t); arr.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  function applyMat(it) { const meshes = []; it.obj.traverse((o) => { if (o.isMesh) meshes.push(o); }); meshes.forEach((ms) => { if (ms.material) ms.material.dispose(); ms.material = buildMat(it.mat); ms.castShadow = true; ms.receiveShadow = true; gradColors(ms, it.mat); }); }

  // ── geometry builders ──
  function primGeo(type, g) {
    const s = g.size; const seg = g.seg;
    switch (type) {
      case 'Cube': return new RoundedBoxGeometry(s, s, s, 4, g.round * s * 0.2);
      case 'Sphere': return new THREE.SphereGeometry(s * 0.6, seg * 2, seg);
      case 'Cylinder': return new THREE.CylinderGeometry(s * 0.5, s * 0.5, s * 1.2, seg * 2);
      case 'Torus': return new THREE.TorusGeometry(s * 0.5, s * 0.18, seg, seg * 3);
      case 'Cone': return new THREE.ConeGeometry(s * 0.55, s * 1.2, seg * 2);
      case 'Rounded Card': return new RoundedBoxGeometry(s * 1.6, s, s * 0.08, 6, Math.min(s * 0.04, g.round * s * 0.15 + 0.01));
      case 'Plane': return new THREE.PlaneGeometry(s * 2, s * 2, 1, 1);
      case 'Backdrop': { const geo = new THREE.PlaneGeometry(s * 6, 1, 1, 60); const p = geo.attributes.position; const r = s * 0.8; const fl = s * 2; const wl = s * 3; const tot = fl + Math.PI * r / 2 + wl; for (let i = 0; i < p.count; i += 1) { const u = (p.getY(i) + 0.5) * tot; let y; let z; if (u < fl) { y = 0; z = fl - u; } else if (u < fl + Math.PI * r / 2) { const a = (u - fl) / r; y = r - Math.cos(a) * r; z = -Math.sin(a) * r; } else { y = r + (u - fl - Math.PI * r / 2); z = -r; } p.setXYZ(i, p.getX(i), y, z); } geo.computeVertexNormals(); return geo; }
      default: return new THREE.BoxGeometry(s, s, s);
    }
  }
  function svgParts(svgText, g) {
    const data = new SVGLoader().parse(svgText); const parts = [];
    data.paths.forEach((path, pi) => {
      const fill = path.userData?.style?.fill; const stroke = path.userData?.style?.stroke; const shapes = SVGLoader.createShapes(path); const grp = new THREE.Group();
      shapes.forEach((sh) => { const geo = new THREE.ExtrudeGeometry(sh, { depth: g.depth, bevelEnabled: g.bevel > 0, bevelThickness: g.bthick, bevelSize: g.bevel, bevelSegments: g.bseg, curveSegments: g.curve }); grp.add(new THREE.Mesh(geo)); });
      if (!shapes.length && stroke && stroke !== 'none') { path.subPaths.forEach((sp) => { const sg = SVGLoader.pointsToStroke(sp.getPoints(), { ...SVGLoader.getStrokeStyle(path.userData.style.strokeWidth || 2, stroke) }); if (sg) grp.add(new THREE.Mesh(sg)); }); }
      if (grp.children.length) parts.push({ grp, color: fill && fill !== 'none' ? fill : stroke && stroke !== 'none' ? stroke : '#888888', name: path.userData?.node?.id || `Path ${pi + 1}` });
    });
    return parts;
  }
  const fitGroup = (grp, size = 2.6) => { grp.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(grp); const sz = b.getSize(new THREE.Vector3()); return size / Math.max(sz.x, sz.y, 1e-6); };

  function addSVG(svgText, name = 'SVG', state) {
    const id = (uid += 1); const grp = new THREE.Group(); const geo = state?.geo || { depth: 18, bevel: 1.6, bthick: 1.6, bseg: 6, curve: 32 };
    const it = { id, kind: 'svg', name, obj: grp, geo, svgText, tf: state?.tf || { px: 0, py: 0, pz: 0, rx: -10, ry: 20, rz: 0, s: 1 }, visible: true };
    items.push(it); rebuildSVG(it, state?.parts); return it;
  }
  function rebuildSVG(it, partStates) {
    const old = items.filter((x) => x.parent === it.id); const oldStates = partStates || old.map((p) => ({ mat: p.mat, tf: p.tf, visible: p.visible, name: p.name }));
    old.forEach((p) => { p.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }); items = items.filter((x) => x.parent !== it.id);
    const par = it.obj.parent; if (par) par.remove(it.obj); it.obj.position.set(0, 0, 0); it.obj.rotation.set(0, 0, 0); it.obj.scale.set(1, 1, 1); it.obj.updateMatrixWorld(true);
    while (it.obj.children.length) it.obj.remove(it.obj.children[0]);
    const inner = new THREE.Group(); it.obj.add(inner); const parts = svgParts(it.svgText, it.geo);
    const pits = parts.map((p, i) => { const ps = oldStates[i]; const pit = { id: (uid += 1), kind: 'part', parent: it.id, zi: i, name: ps?.name || p.name, obj: p.grp, mat: ps?.mat || defMat(p.color), tf: ps?.tf || { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, visible: ps?.visible ?? true }; p.grp.position.z = i * 0.02; inner.add(p.grp); items.push(pit); applyMat(pit); return pit; });
    inner.scale.set(1, -1, 1); const s = fitGroup(inner); inner.scale.set(s, -s, s); inner.position.set(0, 0, 0); inner.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(inner); const c = b.getCenter(new THREE.Vector3()); inner.position.sub(c);
    (par || world).add(it.obj); it.inner = inner; it.scaleK = s; pits.forEach(applyTf); applyTf(it); if (!parts.length) st.textContent = 'This SVG has no filled shapes or strokes to extrude.';
  }
  function addPrim(type, state) { const geo = state?.geo || { size: 1.6, seg: 32, round: 0.4 }; const mesh = new THREE.Mesh(primGeo(type, geo)); const it = { id: (uid += 1), kind: 'prim', type, name: state?.name || type, obj: mesh, geo, mat: state?.mat || defMat(type === 'Backdrop' || type === 'Plane' ? '#e5e7eb' : U.hsl2hex(Math.random() * 360, 65, 58), type === 'Backdrop' ? 'Matte clay' : 'Glossy plastic'), tf: state?.tf || { px: 0, py: type === 'Backdrop' ? -1.4 : 0, pz: type === 'Backdrop' ? 1 : 0, rx: type === 'Plane' ? -90 : 0, ry: 0, rz: 0, s: 1 }, visible: true }; items.push(it); world.add(mesh); applyMat(it); applyTf(it); return it; }
  function textGeo(g) { const geo = new TextGeometry(g.text || ' ', { font: font(g.font), size: g.size, depth: g.depth, curveSegments: 10, bevelEnabled: g.bevel > 0, bevelThickness: g.bevel, bevelSize: g.bevel * 0.6, bevelSegments: 4 }); geo.center(); return geo; }
  function addText(text, fnt, state) { const geo = state?.geo || { text, font: fnt, size: 0.9, depth: 0.35, bevel: 0.04 }; const mesh = new THREE.Mesh(textGeo(geo)); const it = { id: (uid += 1), kind: 'text', name: state?.name || `Text "${geo.text}"`, obj: mesh, geo, mat: state?.mat || defMat('#facc15', 'Gold'), tf: state?.tf || { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, visible: true }; items.push(it); world.add(mesh); applyMat(it); applyTf(it); return it; }
  function applyTf(it) { const t = it.tf; const o = it.obj;
    if (it.kind === 'part') { const k = items.find((x) => x.id === it.parent)?.scaleK || 1; o.position.set(t.px / k, -t.py / k, t.pz / k + (it.zi || 0) * 0.02); } else o.position.set(t.px, t.py, t.pz);
    o.rotation.set(THREE.MathUtils.degToRad(t.rx), THREE.MathUtils.degToRad(t.ry), THREE.MathUtils.degToRad(t.rz)); o.scale.setScalar(t.s); o.visible = it.visible; if (sel === it) helper.setFromObject(o); }

  // ── lights ──
  function syncLights() {
    scene.children.filter((o) => o.userData.rig).forEach((o) => { scene.remove(o); if (o.target) scene.remove(o.target); o.dispose && o.dispose(); });
    lights.forEach((l) => { const L = l.type === 'dir' ? new THREE.DirectionalLight(l.color, l.int) : l.type === 'point' ? new THREE.PointLight(l.color, l.int * 30, 0, 2) : new THREE.SpotLight(l.color, l.int * 40, 0, Math.PI / 6, 0.4, 2); const az = THREE.MathUtils.degToRad(l.az); const el = THREE.MathUtils.degToRad(l.el); const r = 6;
      L.position.set(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r); L.castShadow = l.shadow; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -0.0005; if (L.shadow.camera.isOrthographicCamera) Object.assign(L.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); L.shadow.radius = 6; L.userData.rig = true; scene.add(L); if (L.target) { L.target.position.set(0, 0, 0); scene.add(L.target); } });
    const amb = new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.25); amb.userData.rig = true; scene.add(amb);
  }
  function drawLights() {
    $('.lts').innerHTML = lights.map((l, i) => `<div class="card" style="margin:0;padding:8px" data-li="${i}"><div class="row" style="align-items:center"><b class="small" style="flex:1">${{ dir: 'Directional', point: 'Point', spot: 'Spot' }[l.type]} ${i + 1}</b><input type="color" data-lp="color" value="${l.color}"><label class="chk small"><input type="checkbox" data-lp="shadow" ${l.shadow ? 'checked' : ''}> Shadow</label><button class="sec small" data-lrm>✕</button></div>
      <div class="row">${[['az', 'Azimuth', -180, 180, 1], ['el', 'Elevation', -10, 90, 1], ['int', 'Intensity', 0, 6, 0.05]].map(([k, n, a, b, s]) => `<label style="flex:1">${n} <b>${l[k]}</b><input type="range" data-lp="${k}" min="${a}" max="${b}" step="${s}" value="${l[k]}"></label>`).join('')}</div></div>`).join('');
  }
  $('.lts').addEventListener('input', (e) => { const c = e.target.closest('[data-li]'); if (!c) return; const l = lights[+c.dataset.li]; const k = e.target.dataset.lp; l[k] = k === 'shadow' ? e.target.checked : k === 'color' ? e.target.value : +e.target.value; if (e.target.type === 'range') e.target.previousElementSibling.textContent = e.target.value; syncLights(); });
  $('.lts').addEventListener('click', (e) => { if (e.target.dataset.lrm == null) return; lights.splice(+e.target.closest('[data-li]').dataset.li, 1); drawLights(); syncLights(); });
  U.$$('[data-addl]', root).forEach((b) => { b.onclick = () => { lights.push({ type: b.dataset.addl, az: Math.round(Math.random() * 300 - 150), el: 35, int: b.dataset.addl === 'dir' ? 1.5 : 1, color: '#ffffff', shadow: b.dataset.addl !== 'point' }); drawLights(); syncLights(); }; });

  // ── environment / background / camera ──
  let envTex = null;
  function gradEnv(a, b, c) { const cv = U.canvas(512, 256); const x = cv.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, 512, 256); const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return pmrem.fromEquirectangular(t).texture; }
  function syncEnv() {
    const e = env(); if (envTex) envTex.dispose();
    envTex = { Studio: () => pmrem.fromScene(new RoomEnvironment(), 0.04).texture, 'Soft white': () => gradEnv('#ffffff', '#f1f5f9', '#cbd5e1'), Sunset: () => gradEnv('#1e1b4b', '#fb923c', '#7c2d12'), Night: () => gradEnv('#020617', '#1e3a8a', '#000000'), None: () => null }[e.env]();
    scene.environment = envTex; renderer.toneMappingExposure = +e.expo; ground.visible = e.ground; ground.material.opacity = +e.shOp;
    if (e.transp) { scene.background = null; renderer.setClearColor(0x000000, 0); } else if (e.bgGrad) { const cv = U.canvas(4, 256); const x = cv.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, e.bg); g.addColorStop(1, e.bg2); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; scene.background = t; } else scene.background = new THREE.Color(e.bg);
    items.filter((it) => it.mat).forEach((it) => it.obj.traverse((o) => { if (o.isMesh && o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = +e.envI; }));
    const want = e.proj === 'Orthographic' ? ortho : persp; if (want !== camera) { want.position.copy(camera.position); const tgt = controls.target.clone(); controls.dispose(); camera = want; controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.target.copy(tgt); }
    persp.fov = +e.fov; resize(); updateGround();
  }
  $('.envc').addEventListener('input', U.debounce(syncEnv, 60));
  const VIEWS = { Front: [0, 0, 1], Back: [0, 0, -1], Left: [-1, 0, 0], Right: [1, 0, 0], Top: [0, 1, 0.0001], Bottom: [0, -1, 0.0001], Camera: [0.35, 0.25, 1] };
  U.$$('[data-view]', root).forEach((b) => { b.onclick = () => { const d = new THREE.Vector3(...VIEWS[b.dataset.view]).normalize(); const dist = camera.position.distanceTo(controls.target) || 6.5; camera.position.copy(controls.target).addScaledVector(d, dist); camera.lookAt(controls.target); controls.update(); }; });
  window.addEventListener('keydown', onKey); function onKey(e) { if (e.target.closest && e.target.closest('input,textarea,select')) return; const m = { 1: 'Front', 3: 'Right', 7: 'Top', 0: 'Camera' }[e.key]; if (m && root.isConnected) U.$(`[data-view="${m}"]`, root).click(); }
  function updateGround() { const b = new THREE.Box3().setFromObject(world); if (isFinite(b.min.y)) { const hasBackdrop = items.some((it) => it.type === 'Backdrop' || it.type === 'Plane'); ground.position.y = b.min.y - 0.01; ground.visible = env().ground && !hasBackdrop; } }

  // ── object list & inspector ──
  function drawList() {
    $('.list').innerHTML = items.filter((it) => it.kind !== 'part' || true).map((it) => `<div class="row" style="align-items:center;gap:6px;padding:4px 6px;border-radius:8px;cursor:pointer;${sel === it ? 'background:var(--sf-panel2);outline:2px solid var(--sf-acc)' : ''};${it.kind === 'part' ? 'margin-left:18px' : ''}" data-sel="${it.id}"><span style="flex:1" class="small">${it.kind === 'svg' ? '🖼' : it.kind === 'part' ? '◦' : it.kind === 'text' ? '🔤' : '⬛'} ${U.esc(it.name)}</span><button class="sec small" data-vis="${it.id}">${it.visible ? '👁' : '🙈'}</button>${it.kind !== 'part' ? `<button class="sec small" data-dup="${it.id}">⧉</button><button class="sec small" data-del="${it.id}">✕</button>` : ''}</div>`).join('') || '<div class="small muted">Empty scene — add an SVG, a primitive or text.</div>';
  }
  const R = (k, n, a, b, s, v) => `<label style="flex:1;min-width:90px">${n} <b>${v}</b><input type="range" data-ip="${k}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`;
  function drawInspector() {
    const it = sel; const el = $('.insp'); if (!it) { el.innerHTML = '<h3>🔧 Inspector</h3><div class="small muted">Select an object or part.</div>'; return; }
    const t = it.tf; let html = `<h3>🔧 ${U.esc(it.name)}</h3><div class="row"><label style="flex:1">Name<input data-ip="name" value="${U.esc(it.name)}"></label></div><div class="small muted">Transform</div><div class="row">${R('tf.px', 'X', -5, 5, 0.01, t.px)}${R('tf.py', 'Y', -5, 5, 0.01, t.py)}${R('tf.pz', 'Z', -5, 5, 0.01, t.pz)}</div><div class="row">${R('tf.rx', 'Rot X', -180, 180, 1, t.rx)}${R('tf.ry', 'Rot Y', -180, 180, 1, t.ry)}${R('tf.rz', 'Rot Z', -180, 180, 1, t.rz)}</div><div class="row">${R('tf.s', 'Scale', 0.05, 4, 0.01, t.s)}</div>`;
    if (it.kind === 'svg') html += `<div class="small muted">Geometry</div><div class="row">${R('geo.depth', 'Extrude depth', 0.5, 120, 0.5, it.geo.depth)}${R('geo.bevel', 'Bevel size', 0, 10, 0.1, it.geo.bevel)}</div><div class="row">${R('geo.bthick', 'Bevel depth', 0, 10, 0.1, it.geo.bthick)}${R('geo.bseg', 'Bevel sides', 1, 16, 1, it.geo.bseg)}${R('geo.curve', 'Curve smooth', 4, 96, 1, it.geo.curve)}</div><div class="row"><button class="sec small" data-a="allMat">Apply first part's material to all parts</button></div>`;
    if (it.kind === 'prim') html += `<div class="small muted">Geometry</div><div class="row">${R('geo.size', 'Size', 0.2, 6, 0.05, it.geo.size)}${R('geo.seg', 'Segments', 6, 96, 1, it.geo.seg)}${R('geo.round', 'Roundness', 0, 1, 0.01, it.geo.round)}</div>`;
    if (it.kind === 'text') html += `<div class="small muted">Text</div><div class="row"><label style="flex:1">Text<input data-ip="geo.text" value="${U.esc(it.geo.text)}"></label><label>Font<select data-ip="geo.font">${Object.keys(FONTS).map((f) => `<option ${f === it.geo.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label></div><div class="row">${R('geo.size', 'Size', 0.1, 3, 0.01, it.geo.size)}${R('geo.depth', 'Depth', 0.01, 2, 0.01, it.geo.depth)}${R('geo.bevel', 'Bevel', 0, 0.2, 0.005, it.geo.bevel)}</div>`;
    if (it.mat) { const m = it.mat; html += `<div class="small muted">Material</div><div class="row"><label style="flex:1">Preset<select data-ip="mat.preset">${Object.keys(MATP).map((p) => `<option ${p === m.preset ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label>Colour<input type="color" data-ip="mat.color" value="${m.color}"></label><label>Colour 2<input type="color" data-ip="mat.color2" value="${m.color2}"></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-ip="mat.gradient" ${m.gradient ? 'checked' : ''}> Gradient</label><label class="chk"><input type="checkbox" data-ip="mat.invert" ${m.invert ? 'checked' : ''}> Invert</label><label class="chk"><input type="checkbox" data-ip="mat.flat" ${m.flat ? 'checked' : ''}> Flat shading</label></div>
      ${m.toon ? '' : `<div class="row">${R('mat.roughness', 'Roughness', 0, 1, 0.01, m.roughness)}${R('mat.metalness', 'Metalness', 0, 1, 0.01, m.metalness)}${R('mat.clearcoat', 'Clearcoat', 0, 1, 0.01, m.clearcoat)}</div><div class="row">${R('mat.transmission', 'Transmission', 0, 1, 0.01, m.transmission)}${R('mat.ior', 'IOR', 1, 2.4, 0.01, m.ior)}${R('mat.thickness', 'Thickness', 0, 5, 0.05, m.thickness)}</div><div class="row">${R('mat.sheen', 'Sheen', 0, 1, 0.01, m.sheen)}${R('mat.emissive', 'Emission', 0, 5, 0.05, m.emissive)}</div>`}
      <div class="row"><select class="libSel" style="flex:1"><option value="">Material library (${Object.keys(matLib).length})…</option>${Object.keys(matLib).map((k) => `<option>${U.esc(k)}</option>`).join('')}</select><button class="sec small" data-a="libApply">Apply</button><button class="sec small" data-a="libSave">Save</button></div>
      <div class="row"><button class="sec small" data-a="libExport">Export .3dmat</button><label class="small">Import .3dmat<input type="file" class="libIn" accept=".3dmat,.json" style="width:110px"></label></div>`; }
    el.innerHTML = html;
  }
  const select = (it) => { sel = it; helper.visible = !!it; if (it) helper.setFromObject(it.obj); drawList(); drawInspector(); };
  $('.list').addEventListener('click', (e) => {
    const id = +(e.target.dataset.vis || e.target.dataset.dup || e.target.dataset.del || e.target.closest('[data-sel]')?.dataset.sel); const it = items.find((x) => x.id === id); if (!it) return;
    if (e.target.dataset.vis) { it.visible = !it.visible; applyTf(it); drawList(); return; }
    if (e.target.dataset.del) { removeItem(it); return; }
    if (e.target.dataset.dup) { const s = serialize(it); s.tf = { ...s.tf, px: s.tf.px + 0.6 }; restore(s); drawList(); return; }
    select(it);
  });
  function removeItem(it) { items.filter((x) => x.parent === it.id).forEach((p) => p.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); })); items = items.filter((x) => x !== it && x.parent !== it.id); world.remove(it.obj); it.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); if (sel === it || sel?.parent === it.id) select(null); drawList(); updateGround(); }
  $('.insp').addEventListener('input', U.debounce((e) => {
    const k = e.target.dataset.ip; if (!k || !sel) return; const it = sel; const val = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
    if (e.target.type === 'range') e.target.previousElementSibling.textContent = e.target.value;
    if (k === 'name') { it.name = val; drawList(); return; }
    const [grp, key] = k.split('.'); it[grp][key] = val;
    if (grp === 'tf') applyTf(it);
    if (grp === 'geo') { if (it.kind === 'svg') rebuildSVG(it); if (it.kind === 'prim') { it.obj.geometry.dispose(); it.obj.geometry = primGeo(it.type, it.geo); gradColors(it.obj, it.mat); } if (it.kind === 'text') { it.obj.geometry.dispose(); it.obj.geometry = textGeo(it.geo); gradColors(it.obj, it.mat); if (key === 'text') { it.name = `Text "${val}"`; drawList(); } } helper.setFromObject(it.obj); updateGround(); }
    if (grp === 'mat') { if (key === 'preset') { Object.assign(it.mat, defMat(MATP[val].color || it.mat.color, val), { color2: it.mat.color2, gradient: it.mat.gradient, invert: it.mat.invert, flat: it.mat.flat }); applyMat(it); drawInspector(); return; } applyMat(it); }
  }, 30));
  $('.insp').addEventListener('click', (e) => {
    const a = e.target.dataset.a; if (!a || !sel) return; const it = sel;
    if (a === 'allMat') { const parts = items.filter((x) => x.parent === it.id); parts.forEach((p) => { p.mat = { ...parts[0].mat }; applyMat(p); }); }
    if (a === 'libSave') { const n = prompt('Material name', `${it.mat.preset} ${it.mat.color}`); if (n) { matLib[n] = { ...it.mat }; U.store.set('matLib', matLib); drawInspector(); } }
    if (a === 'libApply') { const n = U.$('.libSel', root).value; if (n && matLib[n]) { it.mat = { ...matLib[n] }; applyMat(it); drawInspector(); } }
    if (a === 'libExport') U.text(JSON.stringify(Object.keys(matLib).length ? matLib : { [it.mat.preset]: it.mat }, null, 2), 'materials.3dmat', 'application/json');
  });
  $('.insp').addEventListener('change', async (e) => { if (!e.target.classList.contains('libIn')) return; try { const j = JSON.parse(await e.target.files[0].text()); matLib = { ...matLib, ...j }; U.store.set('matLib', matLib); drawInspector(); U.toast(`${Object.keys(j).length} materials imported`); } catch { U.toast('Not a valid .3dmat file'); } });

  // ── picking ──
  const ray = new THREE.Raycaster(); let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera); const hit = ray.intersectObjects(world.children, true)[0]; if (!hit) { select(null); return; } let o = hit.object; let found = null; while (o && !found) { found = items.find((it) => it.obj === o && it.kind !== 'svg'); o = o.parent; } select(found || null); });

  // ── project files ──
  function serialize(it) { const base = { kind: it.kind, name: it.name, tf: { ...it.tf }, visible: it.visible }; if (it.kind === 'svg') return { ...base, svgText: it.svgText, geo: { ...it.geo }, parts: items.filter((x) => x.parent === it.id).map((p) => ({ name: p.name, mat: { ...p.mat }, tf: { ...p.tf }, visible: p.visible })) }; if (it.kind === 'prim') return { ...base, type: it.type, geo: { ...it.geo }, mat: { ...it.mat } }; return { ...base, geo: { ...it.geo }, mat: { ...it.mat } }; }
  function restore(s) { let it; if (s.kind === 'svg') it = addSVG(s.svgText, s.name, s); else if (s.kind === 'prim') it = addPrim(s.type, s); else if (s.kind === 'text') it = addText(s.geo.text, s.geo.font, s); if (it) { it.tf = s.tf; it.visible = s.visible !== false; applyTf(it); } return it; }
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  B('save').onclick = () => U.text(JSON.stringify({ version: 1, items: items.filter((it) => it.kind !== 'part').map(serialize), lights, env: env(), camera: { pos: camera.position.toArray(), target: controls.target.toArray() } }, null, 1), 'scene.3dstudio', 'application/json');
  $('.projIn').onchange = async (e) => { try { const j = JSON.parse(await e.target.files[0].text()); clearScene(); (j.items || []).forEach(restore); lights = j.lights || lights; U.$$('[data-e]', root).forEach((el) => { if (j.env && j.env[el.dataset.e] !== undefined) { if (el.type === 'checkbox') el.checked = j.env[el.dataset.e]; else el.value = j.env[el.dataset.e]; } }); syncEnv(); drawLights(); syncLights(); if (j.camera) { camera.position.fromArray(j.camera.pos); controls.target.fromArray(j.camera.target); } drawList(); updateGround(); } catch (err) { U.toast(`Could not open: ${err.message}`); } };
  function clearScene() { [...items.filter((it) => it.kind !== 'part')].forEach(removeItem); }
  B('clear').onclick = () => { clearScene(); };

  // ── add buttons ──
  $('.dz').append(U.drop({ accept: '.svg,image/svg+xml', label: 'Drop an SVG (logo, icon, lettering). Each path becomes an editable part.', onFiles: async (f) => { const txt = new XMLSerializer().serializeToString(U.sanitizeSVG(await f[0].text())); const it = addSVG(txt, U.base(f[0].name)); select(it); updateGround(); } }));
  U.$$('[data-prim]', root).forEach((b) => { b.onclick = () => { const it = addPrim(b.dataset.prim); select(it); updateGround(); }; });
  B('addText').onclick = () => { const it = addText($('.txt').value || 'Text', $('.tfont').value); select(it); updateGround(); };

  // ── render loop / export ──
  const resize = () => { const w = vp.clientWidth || 800; const h = vp.clientHeight || 600; renderer.setSize(w, h, false); persp.aspect = w / h; persp.updateProjectionMatrix(); const s = 3.2; ortho.left = -s * (w / h); ortho.right = s * (w / h); ortho.top = s; ortho.bottom = -s; ortho.updateProjectionMatrix(); };
  let raf = 0; let busy = false;
  const tick = () => { if (!busy) { if (env().spin) world.rotation.y += 0.008; controls.update(); if (sel) helper.setFromObject(sel.obj); renderer.render(scene, camera); } raf = requestAnimationFrame(tick); };
  const ro = new ResizeObserver(resize); ro.observe(vp);
  lights = [{ type: 'dir', az: 35, el: 50, int: 2, color: '#ffffff', shadow: true }, { type: 'dir', az: -120, el: 25, int: 0.6, color: '#dbeafe', shadow: false }];
  drawLights(); syncLights(); syncEnv(); select(addSVG(SAMPLE, 'Heart (example)')); updateGround(); tick();
  const renderAt = (w, h) => { busy = true; helper.visible = false; const old = renderer.getSize(new THREE.Vector2()); const pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(w, h, false); persp.aspect = w / h; persp.updateProjectionMatrix(); const s = 3.2; Object.assign(ortho, { left: -s * (w / h), right: s * (w / h), top: s, bottom: -s }); ortho.updateProjectionMatrix(); renderer.render(scene, camera);
    return () => { renderer.setPixelRatio(pr); renderer.setSize(old.x, old.y, false); resize(); helper.visible = !!sel; busy = false; }; };
  B('png').onclick = async () => { const [w, h] = { ...U.vals(root), ...Object.fromEntries(U.$$('[data-x]', root).filter((el) => el.tagName !== 'BUTTON').map((el) => [el.dataset.x, el.type === 'checkbox' ? el.checked : el.value])) }.frame.split('x').map(Number); const max = renderer.capabilities.maxTextureSize; if (Math.max(w, h) > max) { U.toast(`This GPU supports up to ${max}px`); return; } const restore = renderAt(w, h); const blob = await U.canvasBlob(renderer.domElement, 'image/png'); restore(); U.download(blob, `3d_${w}x${h}.png`); };
  const exportRoot = () => { const g = new THREE.Group(); world.children.forEach((c) => { if (c.visible) g.add(c.clone(true)); }); g.rotation.copy(world.rotation); return g; };
  B('glb').onclick = () => new GLTFExporter().parse(exportRoot(), (res) => U.download(new Blob([res], { type: 'model/gltf-binary' }), 'model.glb'), (err) => U.toast(err.message), { binary: true });
  B('stl').onclick = () => U.download(new Blob([new STLExporter().parse(exportRoot(), { binary: true })], { type: 'model/stl' }), 'model.stl');
  B('obj').onclick = () => U.text(new OBJExporter().parse(exportRoot()), 'model.obj');
  B('vid').onclick = async (e) => {
    const v = { ...U.vals(root), ...Object.fromEntries(U.$$('[data-x]', root).filter((el) => el.tagName !== 'BUTTON').map((el) => [el.dataset.x, el.type === 'checkbox' ? el.checked : el.value])) }; const dur = +v.tt; const [w, h] = v.vsize.split('x').map(Number); e.target.disabled = true; const start = world.rotation.y; const restore = renderAt(w, h);
    try { const r = await U.encodeVideo(renderer.domElement, { fps: 30, duration: dur, draw: (t) => { world.rotation.y = start + (t / dur) * Math.PI * 2; renderer.render(scene, camera); }, onProgress: (p) => { bar.style.width = `${p * 100}%`; } }); U.download(r.blob, `turntable_${w}x${h}.${r.ext}`); st.textContent = 'Video saved ✓ (loops seamlessly)'; } catch (err) { U.toast(err.message); }
    world.rotation.y = start; restore(); e.target.disabled = false; bar.style.width = '0';
  };
  return () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); pmrem.dispose(); window.removeEventListener('keydown', onKey); };
}
