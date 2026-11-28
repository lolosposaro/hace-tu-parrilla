// Three.js view: rebuilds the whole grill from a Design on every change (cheap at this size).
// Modelled after Uruguayan parrillas: dark steel, rim-up angle frame, back higher than front,
// optionally hung from the ceiling at the back; coals spread on a brick hearth.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Design } from './design';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), DOWN = V(0, -1, 0);
const S = 0.001; // mm -> m
const CEILING = 1400; // mm above the grill where hanging chains are anchored (visual only)

/** One expanded-metal cell as an alpha mask; UVs are scaled so one tile = one 50×24 mm rhombus. */
function rhombusTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class GrillView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.01, 50);
  private controls: OrbitControls;
  private root: THREE.Group | null = null;
  private embers: THREE.InstancedMesh | null = null;
  private framed = false;
  private last: Design | null = null;
  private mats = {
    angle: new THREE.MeshStandardMaterial({ color: '#1c1b1a', metalness: 0.55, roughness: 0.6 }),
    liso: new THREE.MeshStandardMaterial({ color: '#2a2827', metalness: 0.6, roughness: 0.5 }),
    aletado: new THREE.MeshStandardMaterial({ color: '#2e2520', metalness: 0.4, roughness: 0.85 }),
    inox: new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 1, roughness: 0.15 }),
    chain: new THREE.MeshStandardMaterial({ color: '#3a3836', metalness: 0.7, roughness: 0.5 }),
    hearth: new THREE.MeshStandardMaterial({ color: '#3a2620', roughness: 0.95 }),
    ash: new THREE.MeshStandardMaterial({ color: '#3f3b38', roughness: 1 }),
    ember: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    desplegado: new THREE.MeshStandardMaterial({ color: '#242220', metalness: 0.55, roughness: 0.6, alphaMap: rhombusTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
  };

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); // throws without WebGL
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.background = new THREE.Color('#1d2021');
    this.scene.fog = new THREE.Fog('#1d2021', 3, 9);

    this.scene.add(new THREE.HemisphereLight('#ebdbb2', '#1d2021', 0.7));
    const sun = new THREE.DirectionalLight('#fbf1c7', 1.8);
    sun.position.set(2, 4, 3);
    this.scene.add(sun);
    const glow = new THREE.PointLight('#fe8019', 1.6, 1.5, 2);
    glow.position.set(0, 0.04, 0);
    this.scene.add(glow);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#282828', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.002;
    this.scene.add(ground);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 0.3;
    this.controls.maxDistance = 6;

    new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (!this.framed && this.last) { this.frame(); this.framed = true; }
    }).observe(host);

    this.renderer.setAnimationLoop(t => {
      this.controls.update();
      if (this.embers) (this.embers.material as THREE.MeshBasicMaterial).color.setScalar(0.85 + 0.15 * Math.sin(t / 300));
      this.renderer.render(this.scene, this.camera);
    });
  }

  frame() {
    const d = this.last;
    if (!d) return;
    const r = Math.max(d.p.L, d.p.D, d.hb + 700) * S * Math.max(1, 1.3 / this.camera.aspect); // back off on portrait screens
    this.controls.target.set(0, (d.hb + 100) * S, 0);
    this.camera.position.set(r * 0.75, r * 0.75 + d.hb * S, r * 1.25);
  }

  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', 0.85);
  }

  update(d: Design) {
    this.last = d;
    if (this.root) {
      this.scene.remove(this.root);
      this.root.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    this.root = this.build(d);
    this.scene.add(this.root);
    if (!this.framed && this.camera.aspect !== 1) { this.frame(); this.framed = true; } // else the ResizeObserver frames it
  }

  private build(d: Design): THREE.Group {
    const { p, A1, A2, hb, legLen } = d;
    const L = p.L, D = p.D, r = p.diametro / 2, incl = p.inclinacion;
    const root = new THREE.Group();
    root.scale.setScalar(S);
    root.position.set((-L / 2) * S, 0, (-D / 2) * S);

    // L-shaped angle: flange 1 is w along a / t along b, flange 2 is t along a / w along b.
    const angle = (parent: THREE.Object3D, len: number, w: number, t: number, axis: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, o: THREE.Vector3) => {
      for (const [sa, sb] of [[w, t], [t, w]]) {
        const size = axis.clone().multiplyScalar(len).add(a.clone().multiplyScalar(sa)).add(b.clone().multiplyScalar(sb));
        const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)), this.mats.angle);
        m.position.copy(o).addScaledVector(size, 0.5);
        parent.add(m);
      }
    };
    const rodMatrix = (a: THREE.Vector3, b: THREE.Vector3, rad: number) => {
      const dir = b.clone().sub(a);
      return new THREE.Matrix4().compose(
        a.clone().add(b).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()),
        V(rad, dir.length(), rad),
      );
    };
    const instanced = (parent: THREE.Object3D, geo: THREE.BufferGeometry, ms: THREE.Matrix4[], mat: THREE.Material) => {
      if (!ms.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m));
      parent.add(im);
      return im;
    };
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    // --- hearth: brick floor, ash and spread embers (no coal bed) ---
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(L + 700, 30, D + 400), this.mats.hearth);
    hearth.position.set(L / 2, -15, D / 2);
    root.add(hearth);
    const ashMs: THREE.Matrix4[] = [], emberMs: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    for (let i = 0; i < 40; i++) {
      const s = 80 + rnd() * 160;
      o.position.set(L * (0.05 + rnd() * 0.9), 1, D * (0.08 + rnd() * 0.84));
      o.rotation.set(0, rnd() * 3, 0);
      o.scale.set(s, 1 + rnd() * 2, s * (0.6 + rnd() * 0.6));
      o.updateMatrix(); ashMs.push(o.matrix.clone());
    }
    instanced(root, new THREE.CylinderGeometry(0.5, 0.5, 1, 9), ashMs, this.mats.ash);
    const nEmb = Math.min(500, Math.round((L * D) / 3000));
    const cols: string[] = [];
    for (let i = 0; i < nEmb; i++) {
      const s = 10 + rnd() * 28;
      o.position.set(L * (0.04 + rnd() * 0.92), 3 + s * 0.25, D * (0.06 + rnd() * 0.88));
      o.rotation.set(rnd(), rnd() * 3, rnd());
      o.scale.set(s, s * 0.55, s * 0.8);
      o.updateMatrix(); emberMs.push(o.matrix.clone());
      cols.push(['#fe8019', '#fb4934', '#d65d0e', '#fabd2f', '#3c3836', '#504945'][Math.floor(rnd() * 6)]);
    }
    this.embers = instanced(root, new THREE.BoxGeometry(1, 1, 1), emberMs, this.mats.ember);
    const col = new THREE.Color();
    cols.forEach((c, i) => this.embers!.setColorAt(i, col.set(c)));

    // --- grill = bastidor + hojas, tilted so the back sits `incl` higher (pivot at front-top of legs) ---
    const tilt = Math.atan2(incl, D);
    const grill = new THREE.Group();
    grill.position.set(0, legLen, D);
    grill.rotation.x = tilt;
    const g0 = new THREE.Group(); // grill-local coords: x 0..L, y from floor, z 0 (back) .. D (front)
    g0.position.set(0, -legLen, -D);
    grill.add(g0);
    root.add(grill);

    // bastidor: top flange flat (hojas sit on it), vertical flange down
    angle(g0, L, A2.w, A2.t, X, V(0, 0, -1), DOWN, V(0, hb, D));
    angle(g0, L, A2.w, A2.t, X, Z, DOWN, V(0, hb, 0));
    for (let i = 0; i <= p.hojas; i++) {
      const xb = (i * L) / p.hojas;
      const [x, a] = i === p.hojas ? [L, V(-1, 0, 0)] : i === 0 ? [0, X] : [xb - A2.w / 2, X];
      angle(g0, D - 2 * A2.w, A2.w, A2.t, Z, a, DOWN, V(x, hb, A2.w));
    }

    // hojas: 90° angle, flat face up and flange hanging outside (┌ ┐), rods welded under the top face; hinge at the back
    const rodMat = this.mats[p.material];
    const lift = THREE.MathUtils.degToRad(p.apertura);
    for (const h of d.hojas) {
      const g = new THREE.Group();
      g.position.set(h.x0, hb, 0);
      g.rotation.x = -lift;
      g0.add(g);
      const w1 = A1.w, t1 = A1.t, pw = h.w;
      angle(g, pw, w1, t1, X, V(0, 0, -1), DOWN, V(0, w1, D));
      angle(g, pw, w1, t1, X, Z, DOWN, V(0, w1, 0));
      angle(g, D - 2 * w1, w1, t1, Z, X, DOWN, V(0, w1, w1));
      angle(g, D - 2 * w1, w1, t1, Z, V(-1, 0, 0), DOWN, V(pw, w1, w1));
      if (D >= 700) angle(g, pw - 2 * w1, w1, t1, X, Z, DOWN, V(w1, w1, D / 2 - w1 / 2));

      const ms: THREE.Matrix4[] = [];
      for (const z of h.zones) {
        const y = w1 - t1 - r; // rods touch the underside of the top face
        for (const x of z.rods) ms.push(rodMatrix(V(x, y, 5), V(x, y, D - 5), r));
        if (z.relleno === 'rejilla') {
          const w = z.x1 - z.x0, h = d.rodLen, ys = w1 - t1 - 1.6;
          const geo = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
          const uv = geo.attributes.uv as THREE.BufferAttribute;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 50, (uv.getY(i) * h) / 24);
          const sheet = new THREE.Mesh(geo, this.mats.desplegado);
          sheet.position.set((z.x0 + z.x1) / 2, ys, 5 + h / 2);
          g.add(sheet);
          for (const zz of z.cross) ms.push(rodMatrix(V(z.x0, ys - 1.6 - r, zz), V(z.x1, ys - 1.6 - r, zz), r)); // supports under the sheet
        }
      }
      // patitas (locators under the hoja) and front handle
      const pi = w1 + 8;
      for (const [px, pz] of [[pi, pi], [pw - pi, pi], [pi, D - pi], [pw - pi, D - pi]]) ms.push(rodMatrix(V(px, 0, pz), V(px, -40, pz), r));
      const my = w1 * 0.6, mx = pw / 2;
      ms.push(rodMatrix(V(mx - 60, my, D), V(mx - 60, my, D + 70), r), rodMatrix(V(mx + 60, my, D), V(mx + 60, my, D + 70), r),
        rodMatrix(V(mx - 60 - r, my, D + 70), V(mx + 60 + r, my, D + 70), r));
      instanced(g, new THREE.CylinderGeometry(1, 1, 1, 10), ms, rodMat);
      instanced(g, new THREE.CylinderGeometry(1, 1, 1, 10),
        [rodMatrix(V(30, w1 / 2, -6), V(80, w1 / 2, -6), 9), rodMatrix(V(pw - 80, w1 / 2, -6), V(pw - 30, w1 / 2, -6), 9)], this.mats.chain);
    }

    // --- legs: vertical, outside the tilted group. Back legs longer by `incl` (shortcut: ignores the tiny z shift of the tilt) ---
    for (const lx of d.legsX) for (const [lz, len] of d.frontOnly ? [[D, legLen]] : [[D, legLen], [0, legLen + incl]]) {
      const [x, a] = lx === L ? [L, V(-1, 0, 0)] : lx === 0 ? [0, X] : [lx - A2.w / 2, X];
      angle(root, len, A2.w, A2.t, DOWN, a, lz === D ? V(0, 0, -1) : Z, V(x, len, lz));
    }

    // --- hanging chains: ceiling/hood down to the back corners of the bastidor ---
    if (d.frontOnly) {
      grill.updateMatrix(); g0.updateMatrix();
      const chainMs: THREE.Matrix4[] = [];
      for (const x of [A2.w / 2, L - A2.w / 2]) {
        const a = V(x, hb, A2.w / 2).applyMatrix4(g0.matrix).applyMatrix4(grill.matrix);
        const b = V(a.x, hb + incl + CEILING, a.z);
        const dir = b.clone().sub(a), n = Math.max(1, Math.floor(dir.length() / 22));
        const q = new THREE.Quaternion().setFromUnitVectors(X, dir.clone().normalize());
        for (let i = 0; i < n; i++) {
          const spin = new THREE.Quaternion().setFromAxisAngle(X, (i % 2) * Math.PI / 2);
          chainMs.push(new THREE.Matrix4().compose(a.clone().addScaledVector(dir, (i + 0.5) / n), q.clone().multiply(spin), V(1, 1, 1)));
        }
      }
      instanced(root, new THREE.TorusGeometry(8, 2.2, 6, 12).scale(1.4, 1, 1), chainMs, this.mats.chain);
    }
    return root;
  }
}
