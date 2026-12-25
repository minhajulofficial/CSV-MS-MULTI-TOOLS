import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { U } from './core';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions */

// 3D Studio: extrude any SVG into a lit 3D object. PBR materials, studio
// lighting, transparent PNG up to 6K, GLB export and a 360° turntable video.
const SAMPLE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#ff5a5f" d="M50 88 C20 66 6 50 6 32 C6 18 17 8 30 8 C39 8 46 13 50 20 C54 13 61 8 70 8 C83 8 94 18 94 32 C94 50 80 66 50 88Z"/></svg>';
const MATS = {
  plastic: { name: 'Glossy plastic', make: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }) },
  clay: { name: 'Matte clay', make: (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0 }) },
  gold: { name: 'Gold metal', make: () => new THREE.MeshStandardMaterial({ color: 0xffc86b, roughness: 0.22, metalness: 1 }) },
  chrome: { name: 'Chrome', make: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 1 }) },
  metal: { name: 'Coloured metal', make: (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.9 }) },
  glass: { name: 'Glass', make: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, transmission: 1, thickness: 1.2, ior: 1.45 }) },
  balloon: { name: 'Balloon / inflated', make: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, sheen: 1, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.6 }) },
  toon: { name: 'Cartoon (toon)', make: (c) => new THREE.MeshToonMaterial({ color: c }) },
};

export function mount(root) {
  root.innerHTML = `<div class="split"><div><div class="card dz"></div><div class="card col ctrls">
    ${U.range('depth', 'Depth', 1, 80, 1, 18)}${U.range('bevel', 'Bevel size', 0, 6, 0.1, 1.6)}${U.range('bseg', 'Bevel smoothness', 1, 12, 1, 6)}
    <label>Material<select data-k="mat">${Object.entries(MATS).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join('')}</select></label>
    <div class="row"><label class="chk"><input type="checkbox" data-k="useSvg" checked> Use SVG colours</label><label>Colour<input type="color" data-k="color" value="#4f8cff"></label></div>
    ${U.range('rx', 'Tilt X°', -90, 90, 1, -18)}${U.range('ry', 'Turn Y°', -180, 180, 1, 24)}${U.range('light', 'Light intensity', 0.2, 3, 0.05, 1.2)}
    <div class="row"><label>Background<input type="color" data-k="bg" value="#eef1f6"></label><label class="chk"><input type="checkbox" data-k="transp"> Transparent</label><label class="chk"><input type="checkbox" data-k="shadow" checked> Ground shadow</label></div>
    <label class="chk"><input type="checkbox" data-k="spin"> Auto-rotate preview</label></div>
    <div class="card col"><div class="row"><label>Still size<select data-k="out"><option>2000</option><option selected>4000</option><option>6000</option></select></label><button data-a="png">PNG</button><button class="sec" data-a="glb">GLB (3D file)</button></div>
    <div class="row"><label>Turntable<select data-k="tt"><option value="4">4 s</option><option value="6" selected>6 s</option><option value="10">10 s</option></select></label><button class="sec" data-a="vid">● 360° video</button></div>
    <div class="small muted st">Drag to orbit, scroll to zoom. SVGs need filled shapes (strokes-only artwork has nothing to extrude).</div></div></div>
    <div class="preview" style="padding:0;min-height:520px;overflow:hidden"><div class="vp" style="width:100%;height:560px"></div></div></div>`;
  const ctr = U.$('.ctrls', root); U.bindShow(ctr);
  const vp = U.$('.vp', root);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  vp.append(renderer.domElement); renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;max-height:none';
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100); camera.position.set(0, 0.4, 6.2);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
  const key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(3, 5, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); scene.add(key);
  const fill = new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.6); scene.add(fill);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.18 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const holder = new THREE.Group(); scene.add(holder);
  let svgText = SAMPLE; let group = null;

  const build = () => {
    const v = U.vals(ctr);
    if (group) { holder.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    group = new THREE.Group();
    let data; try { data = new SVGLoader().parse(svgText); } catch (e) { U.$('.st', root).textContent = 'Could not read this SVG.'; return; }
    let count = 0;
    data.paths.forEach((path, pi) => {
      const fillCol = path.userData?.style?.fill;
      if (fillCol === 'none' && !path.subPaths.length) return;
      const shapes = SVGLoader.createShapes(path);
      const col = v.useSvg && fillCol && fillCol !== 'none' ? new THREE.Color().setStyle(fillCol) : new THREE.Color(v.color);
      const mat = MATS[v.mat].make(col);
      shapes.forEach((sh) => {
        const geo = new THREE.ExtrudeGeometry(sh, { depth: v.depth, bevelEnabled: v.bevel > 0, bevelThickness: v.bevel, bevelSize: v.bevel, bevelSegments: v.bseg, curveSegments: 32 });
        const m = new THREE.Mesh(geo, mat); m.position.z = pi * 0.02; m.castShadow = true; m.receiveShadow = true; group.add(m); count += 1;
      });
    });
    if (!count) { U.$('.st', root).textContent = 'This SVG has no filled shapes to extrude.'; return; }
    const box0 = new THREE.Box3().setFromObject(group); const sz = box0.getSize(new THREE.Vector3());
    const s = 2.6 / Math.max(sz.x, sz.y); group.scale.set(s, -s, s);
    const box = new THREE.Box3().setFromObject(group); const c = box.getCenter(new THREE.Vector3()); group.position.sub(c);
    holder.add(group);
    const b2 = new THREE.Box3().setFromObject(holder); ground.position.y = b2.min.y - 0.02;
    U.$('.st', root).textContent = `${count} shapes extruded.`;
  };
  const apply = () => {
    const v = U.vals(ctr);
    holder.rotation.set(THREE.MathUtils.degToRad(v.rx), THREE.MathUtils.degToRad(v.ry), 0);
    key.intensity = 2 * v.light; fill.intensity = 0.6 * v.light;
    renderer.setClearColor(v.bg, v.transp ? 0 : 1); ground.visible = v.shadow;
    const b2 = new THREE.Box3().setFromObject(holder); if (isFinite(b2.min.y)) ground.position.y = b2.min.y - 0.02;
  };
  const resize = () => { const w = vp.clientWidth || 800; const h = vp.clientHeight || 560; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  build(); apply(); resize();
  let raf = 0; let busy = false;
  const tick = () => { if (!busy) { if (U.vals(ctr).spin) holder.rotation.y += 0.01; controls.update(); renderer.render(scene, camera); } raf = requestAnimationFrame(tick); };
  tick();
  const ro = new ResizeObserver(resize); ro.observe(vp);
  ctr.addEventListener('input', U.debounce((e) => { if (['depth', 'bevel', 'bseg', 'mat', 'useSvg', 'color'].includes(e.target.dataset.k)) build(); apply(); }, 120));
  U.$('.dz', root).append(U.drop({ accept: '.svg,image/svg+xml', label: 'Drop an SVG (logo, icon, lettering…) — a heart is loaded as an example', onFiles: async (f) => { svgText = new XMLSerializer().serializeToString(U.sanitizeSVG(await f[0].text())); build(); apply(); } }));

  const renderAt = (w, h) => { busy = true; const old = renderer.getSize(new THREE.Vector2()); const pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.render(scene, camera); return () => { renderer.setPixelRatio(pr); renderer.setSize(old.x, old.y, false); camera.aspect = old.x / old.y; camera.updateProjectionMatrix(); busy = false; }; };
  U.$('[data-a="png"]', root).onclick = async () => { const n = +U.vals(root).out; const asp = vp.clientWidth / vp.clientHeight; const w = asp >= 1 ? n : Math.round(n * asp); const h = asp >= 1 ? Math.round(n / asp) : n; const restore = renderAt(w, h); const blob = await U.canvasBlob(renderer.domElement, 'image/png'); restore(); U.download(blob, `3d_${w}x${h}.png`); };
  U.$('[data-a="glb"]', root).onclick = () => { new GLTFExporter().parse(holder, (res) => U.download(new Blob([res], { type: 'model/gltf-binary' }), 'model.glb'), (err) => U.toast(err.message), { binary: true }); };
  U.$('[data-a="vid"]', root).onclick = async (e) => {
    const dur = +U.vals(root).tt; e.target.disabled = true; const start = holder.rotation.y; const restore = renderAt(1920, 1080);
    try { const r = await U.record(renderer.domElement, { fps: 30, dur, draw: (t) => { holder.rotation.y = start + (t / dur) * Math.PI * 2; renderer.render(scene, camera); } }); U.download(r.blob, `turntable.${r.ext}`); } catch (err) { U.toast(err.message); }
    holder.rotation.y = start; restore(); e.target.disabled = false;
  };
  return () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); pmrem.dispose(); };
}
