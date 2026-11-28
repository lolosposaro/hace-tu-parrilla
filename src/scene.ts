// Three.js view: rebuilds the whole grill from a Design on every change (cheap at this size).
// Modelled after Uruguayan parrillas: dark steel, 90° angle frames mitered like picture frames, rods/desplegado
// welded underneath; legs on the achurera end and chains on the fire end; coals spread on a brick hearth.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GANCHO_U, type Design } from './design';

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
  private framed = false;
  private flames: THREE.Mesh[] = [];
  private last: Design | null = null;
  private mats = {
    angle: new THREE.MeshStandardMaterial({ color: '#1c1b1a', metalness: 0.55, roughness: 0.6 }),
    liso: new THREE.MeshStandardMaterial({ color: '#2a2827', metalness: 0.6, roughness: 0.5 }),
    aletado: new THREE.MeshStandardMaterial({ color: '#2e2520', metalness: 0.4, roughness: 0.85 }),
    inox: new THREE.MeshStandardMaterial({ color: '#d8d8d8', metalness: 1, roughness: 0.15 }),
    chain: new THREE.MeshStandardMaterial({ color: '#3a3836', metalness: 0.7, roughness: 0.5 }),
    hearth: new THREE.MeshStandardMaterial({ color: '#3a2620', roughness: 0.95 }),
    ash: new THREE.MeshStandardMaterial({ color: '#3f3b38', roughness: 1 }),
    log: new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 1 }),
    ember: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    flame: new THREE.MeshBasicMaterial({ color: '#fe8019', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    flameCore: new THREE.MeshBasicMaterial({ color: '#fabd2f', transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }),
    endgrain: new THREE.MeshStandardMaterial({ color: '#9c7a52', roughness: 1 }),
    miter: new THREE.LineBasicMaterial({ color: '#7c6f64' }),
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
      this.mats.ember.color.setScalar(0.85 + 0.15 * Math.sin(t / 300));
      for (const f of this.flames) {
        const ph = f.userData.phase as number;
        f.scale.set(1 + 0.06 * Math.sin(t / 260 + ph), 1 + 0.14 * Math.sin(t / 190 + ph * 1.7), 1 + 0.06 * Math.cos(t / 240 + ph));
        f.rotation.set(0.07 * Math.sin(t / 410 + ph), 0, 0.09 * Math.sin(t / 330 + ph * 0.6));
      }
      this.renderer.render(this.scene, this.camera);
    });
  }

  frame() {
    const d = this.last;
    if (!d) return;
    const r = Math.max(d.p.L + 600, d.p.D, d.top + 700) * S * Math.max(1, 1.3 / this.camera.aspect); // back off on portrait screens
    this.controls.target.set(0, (d.top + 100) * S, 0);
    this.camera.position.set(r * 0.55, r * 0.7 + d.top * S, r * 1.2);
  }

  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', 0.85);
  }

  update(d: Design) {
    this.last = d;
    if (this.root) {
      this.scene.remove(this.root);
      this.root.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose(); });
    }
    this.root = this.build(d);
    this.scene.add(this.root);
    if (!this.framed && this.camera.aspect !== 1) { this.frame(); this.framed = true; } // else the ResizeObserver frames it
  }

  private build(d: Design): THREE.Group {
    const { p, legLen } = d;
    const L = p.L, D = p.D, r = p.diametro / 2, incl = d.incl;
    const root = new THREE.Group();
    // fire on the right = mirror the whole model (achurera always opposite the fire)
    const mirror = p.ladoFuego === 'der';
    root.scale.set(mirror ? -S : S, S, S);
    root.position.set((mirror ? L / 2 : -L / 2) * S, 0, (-D / 2) * S);

    const box = (parent: THREE.Object3D, sx: number, sy: number, sz: number, c: THREE.Vector3, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.copy(c);
      parent.add(m);
    };
    // straight L angle: flange 1 is w along a / t along b, flange 2 is t along a / w along b
    const angle = (parent: THREE.Object3D, len: number, w: number, t: number, axis: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, o: THREE.Vector3) => {
      for (const [sa, sb] of [[w, t], [t, w]]) {
        const size = axis.clone().multiplyScalar(len).add(a.clone().multiplyScalar(sa)).add(b.clone().multiplyScalar(sb));
        box(parent, Math.abs(size.x), Math.abs(size.y), Math.abs(size.z), o.clone().addScaledVector(size, 0.5), this.mats.angle);
      }
    };
    // picture-frame rectangle of 90° angles: flat top face made of 45° trapezoids, flange hanging outside, seams marked
    const miterFrame = (parent: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, yTop: number, w: number, t: number) => {
      const sides: [number, number][][] = [
        [[x0, z1], [x1, z1], [x1 - w, z1 - w], [x0 + w, z1 - w]],
        [[x0, z0], [x1, z0], [x1 - w, z0 + w], [x0 + w, z0 + w]],
        [[x0, z0], [x0, z1], [x0 + w, z1 - w], [x0 + w, z0 + w]],
        [[x1, z0], [x1, z1], [x1 - w, z1 - w], [x1 - w, z0 + w]],
      ];
      for (const pts of sides) {
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth: t, bevelEnabled: false })
          .rotateX(Math.PI / 2).translate(0, yTop, 0); // shape y -> world z, extrusion goes down from yTop
        parent.add(new THREE.Mesh(geo, this.mats.angle));
      }
      const h = yTop - w / 2;
      box(parent, x1 - x0, w, t, V((x0 + x1) / 2, h, z1 - t / 2), this.mats.angle);
      box(parent, x1 - x0, w, t, V((x0 + x1) / 2, h, z0 + t / 2), this.mats.angle);
      box(parent, t, w, z1 - z0, V(x0 + t / 2, h, (z0 + z1) / 2), this.mats.angle);
      box(parent, t, w, z1 - z0, V(x1 - t / 2, h, (z0 + z1) / 2), this.mats.angle);
      const yl = yTop + 0.3, seams: number[] = [];
      for (const [cx, cz, ix, iz] of [[x0, z0, x0 + w, z0 + w], [x1, z0, x1 - w, z0 + w], [x0, z1, x0 + w, z1 - w], [x1, z1, x1 - w, z1 - w]])
        seams.push(cx, yl, cz, ix, yl, iz, cx, yl, cz, cx, yTop - w, cz);
      parent.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seams, 3)), this.mats.miter));
    };
    const rodMatrix = (a: THREE.Vector3, b: THREE.Vector3, rad: number) => {
      const dir = b.clone().sub(a);
      return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()), V(rad, dir.length(), rad));
    };
    const instanced = (parent: THREE.Object3D, geo: THREE.BufferGeometry, ms: THREE.Matrix4[], mat: THREE.Material) => {
      if (!ms.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m));
      parent.add(im);
      return im;
    };
    const cyl = () => new THREE.CylinderGeometry(1, 1, 1, 10);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    // --- hearth: brick floor, ash and spread embers, denser toward the fire end (x = 0) ---
    box(root, L + 1100, 30, D + 400, V(L / 2 - 200, -15, D / 2), this.mats.hearth);
    const ashMs: THREE.Matrix4[] = [], emberMs: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    for (let i = 0; i < 40; i++) {
      const s = 80 + rnd() * 160;
      o.position.set(L * (0.05 + rnd() * 0.9), 1, D * (0.08 + rnd() * 0.84));
      o.rotation.set(0, rnd() * 3, 0);
      o.scale.set(s, 1 + rnd() * 2, s * (0.6 + rnd() * 0.6));
      o.updateMatrix(); ashMs.push(o.matrix.clone());
    }
    instanced(root, cyl(), ashMs, this.mats.ash);
    const nEmb = Math.min(500, Math.round((L * D) / 3000));
    const cols: string[] = [];
    for (let i = 0; i < nEmb; i++) {
      const s = 10 + rnd() * 28;
      o.position.set(L * (0.02 + 0.9 * rnd() ** 1.6), 3 + s * 0.25, D * (0.06 + rnd() * 0.88)); // skewed to the fire end
      o.rotation.set(rnd(), rnd() * 3, rnd());
      o.scale.set(s, s * 0.55, s * 0.8);
      o.updateMatrix(); emberMs.push(o.matrix.clone());
      cols.push(['#fe8019', '#fb4934', '#d65d0e', '#fabd2f', '#3c3836', '#504945'][Math.floor(rnd() * 6)]);
    }
    const embers = instanced(root, new THREE.BoxGeometry(1, 1, 1), emberMs, this.mats.ember);
    const col = new THREE.Color();
    cols.forEach((c, i) => embers!.setColorAt(i, col.set(c)));
    const glow = new THREE.PointLight('#fe8019', 1.6, 1.5, 2);
    glow.position.set(L * 0.3, 40, D / 2);
    root.add(glow);

    // --- frames: parrilla (fire end, x = 0) + achurera (x = L). With chains the parrilla is hinged to the
    //     achurera and its free end hangs from two chains, lifted `incl` mm. ---
    const { A, top } = d, w = A.w, t = A.t;
    const rodMat = this.mats[p.material];
    const hingeY = top - w / 2;
    const drawFrame = (f: Design['frames'][number], parent: THREE.Object3D, xOff: number) => {
      miterFrame(parent, xOff, 0, xOff + f.w, D, top, w, t);
      if (f.kind === 'parrilla' && D >= 700) angle(parent, f.w - 2 * w, w, t, X, Z, DOWN, V(xOff + w, top, D / 2 - w / 2));
      const ms: THREE.Matrix4[] = [];
      const z = f.zone, yRod = top - t - r; // rods touch the underside of the top face
      for (const x of z.rods) ms.push(rodMatrix(V(xOff + x, yRod, 5), V(xOff + x, yRod, D - 5), r));
      if (z.sheet) {
        const [sx0, sx1, sz0, sz1] = z.sheet, sw = sx1 - sx0, sh = sz1 - sz0, ys = top - t - 1.6;
        const geo = new THREE.PlaneGeometry(sw, sh).rotateX(-Math.PI / 2);
        const uv = geo.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * sw) / 50, (uv.getY(i) * sh) / 24);
        const sheet = new THREE.Mesh(geo, this.mats.desplegado);
        sheet.position.set(xOff + (sx0 + sx1) / 2, ys, (sz0 + sz1) / 2);
        parent.add(sheet);
        for (const zz of z.cross) ms.push(rodMatrix(V(xOff + z.x0, ys - 1.6 - r, zz), V(xOff + z.x1, ys - 1.6 - r, zz), r));
      }
      instanced(parent, cyl(), ms, rodMat);
    };

    const [par, ach] = d.frames;
    // parrilla group pivots on the hinge line (along z) when hung; otherwise it just sits in place
    const pivotX = d.hingeX ?? par.w;
    const parG = new THREE.Group(), parIn = new THREE.Group();
    parG.position.set(pivotX, hingeY, 0);
    parIn.position.set(-pivotX, -hingeY, 0);
    parG.rotation.z = -THREE.MathUtils.degToRad(incl);
    parG.add(parIn);
    root.add(parG);
    drawFrame(par, parIn, par.x0);
    if (ach) drawFrame(ach, root, ach.x0);

    // hinges between the frames: barrels along z, near front and back
    if (d.chains) instanced(root, cyl(), [60, D - 110].map(z => rodMatrix(V(pivotX, hingeY, z), V(pivotX, hingeY, z + 50), 8)), this.mats.chain);

    // --- legs (vertical, 90° angle) under their frame corners ---
    for (const l of d.legs) {
      const [lx, a] = l.x >= L ? [L, V(-1, 0, 0)] : l.x <= 0 ? [0, X] : (ach && l.x === ach.x0) ? [l.x, X] : [l.x - w / 2, X];
      angle(root, legLen, w, t, DOWN, a, l.z >= D ? V(0, 0, -1) : Z, V(lx, legLen, l.z));
    }

    // --- U hooks welded on top of the free-end angle + chains up to the ceiling/hood ---
    if (d.chains) {
      const { r: hr, leg } = GANCHO_U;
      const hookZ = p.cadenas === 1 ? [D / 2] : [w + 40, D - w - 40];
      const hookMs: THREE.Matrix4[] = [], chainMs: THREE.Matrix4[] = [];
      parG.updateMatrix(); parIn.updateMatrix();
      const world = (v: THREE.Vector3) => v.applyMatrix4(parIn.matrix).applyMatrix4(parG.matrix);
      for (const z of hookZ) {
        hookMs.push(rodMatrix(V(w / 2, top, z - hr), V(w / 2, top + leg, z - hr), r), rodMatrix(V(w / 2, top, z + hr), V(w / 2, top + leg, z + hr), r));
        const arc = new THREE.Mesh(new THREE.TorusGeometry(hr, r, 6, 16, Math.PI).rotateY(Math.PI / 2), rodMat);
        arc.position.set(w / 2, top + leg, z);
        parIn.add(arc);
        const a = world(V(w / 2, top + leg + hr, z));
        const b = V(a.x, top + 300 + CEILING, a.z);
        const dir = b.clone().sub(a), n = Math.max(1, Math.floor(dir.length() / 22));
        const q = new THREE.Quaternion().setFromUnitVectors(X, dir.clone().normalize());
        for (let i = 0; i < n; i++) {
          const spin = new THREE.Quaternion().setFromAxisAngle(X, (i % 2) * Math.PI / 2);
          chainMs.push(new THREE.Matrix4().compose(a.clone().addScaledVector(dir, (i + 0.5) / n), q.clone().multiply(spin), V(1, 1, 1)));
        }
      }
      instanced(parIn, cyl(), hookMs, rodMat);
      instanced(root, new THREE.TorusGeometry(8, 2.2, 6, 12).scale(1.4, 1, 1), chainMs, this.mats.chain);
    }

    // --- quemador (symbolic, not in the cut list yet) on the fire end, open to the front (+z) ---
    this.flames = [];
    if (p.quemador) {
      const qx0 = -460, qx1 = -120, qz0 = D / 2 - 230, qz1 = D / 2 + 230, base = 140, qtop = 520, rq = 7, step = 45;
      const ms: THREE.Matrix4[] = [];
      for (const [x, z] of [[qx0, qz0], [qx1, qz0], [qx0, qz1], [qx1, qz1]]) ms.push(rodMatrix(V(x, 0, z), V(x, base, z), rq)); // legs
      if (p.quemadorTipo === 'U') {
        // back + two sides of vertical bars, front open; floor bars run front-back so logs sit lengthwise
        for (let x = qx0; x <= qx1 + 1; x += step) ms.push(rodMatrix(V(x, base, qz0), V(x, qtop, qz0), rq));
        for (let z = qz0 + step; z <= qz1 + 1; z += step) for (const x of [qx0, qx1]) ms.push(rodMatrix(V(x, base, z), V(x, qtop, z), rq));
        for (let x = qx0; x <= qx1 + 1; x += step) ms.push(rodMatrix(V(x, base, qz0), V(x, base, qz1), rq));
        for (const y of [base, qtop]) ms.push(rodMatrix(V(qx0, y, qz1), V(qx0, y, qz0), rq), rodMatrix(V(qx0, y, qz0), V(qx1, y, qz0), rq), rodMatrix(V(qx1, y, qz0), V(qx1, y, qz1), rq));
      } else {
        // V cradle: slanted bars from a narrow bottom out to the top rails, repeated front to back
        const cx = (qx0 + qx1) / 2, half = 45;
        for (let z = qz0; z <= qz1 + 1; z += step) ms.push(rodMatrix(V(cx - half, base, z), V(qx0, qtop, z), rq), rodMatrix(V(cx + half, base, z), V(qx1, qtop, z), rq));
        for (const x of [cx - half, cx + half, qx0, qx1]) ms.push(rodMatrix(V(x, x === qx0 || x === qx1 ? qtop : base, qz0), V(x, x === qx0 || x === qx1 ? qtop : base, qz1), rq));
        for (const x of [qx0, qx1]) for (const z of [qz0, qz1]) ms.push(rodMatrix(V(x, base, z), V(x, qtop, z), rq)); // corner posts
      }
      instanced(root, cyl(), ms, this.mats.angle);

      // logs lying lengthwise (front-back): you see the end grain from the front
      const logMats = [this.mats.log, this.mats.endgrain, this.mats.endgrain];
      const span = qx1 - qx0 - 80, nLogs = 4;
      for (let i = 0; i < nLogs; i++) {
        const rl = 34 + rnd() * 10, row = i < 3 ? 0 : 1;
        const lx = row === 0 ? qx0 + 40 + rl + (i * (span - 2 * rl)) / 2 : (qx0 + qx1) / 2;
        const lg = new THREE.Mesh(new THREE.CylinderGeometry(rl, rl + 4, 380, 10).rotateX(Math.PI / 2).rotateY(rnd() * 0.15 - 0.075), logMats);
        lg.position.set(lx, base + rq + rl + row * 70, (qz0 + qz1) / 2 + 20);
        root.add(lg);
      }
      // flowy flames: soft teardrops (outer orange, inner yellow), additive, swaying in the render loop
      const prof = (R: number, H: number) => Array.from({ length: 14 }, (_, i) => {
        const k = i / 13;
        return new THREE.Vector2(R * Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.8 * (1 - k) ** 0.45 + 0.01, k * H);
      });
      for (let i = 0; i < 6; i++) {
        const R = 55 + rnd() * 35, H = 260 + rnd() * 200;
        const fx = qx0 + 70 + rnd() * (qx1 - qx0 - 140), fz = qz0 + 90 + rnd() * (qz1 - qz0 - 180);
        for (const [mat, k] of [[this.mats.flame, 1], [this.mats.flameCore, 0.55]] as const) {
          const fl = new THREE.Mesh(new THREE.LatheGeometry(prof(R * k, H * k), 18), mat);
          fl.position.set(fx, base + 70, fz);
          fl.userData.phase = rnd() * 6.28;
          root.add(fl);
          this.flames.push(fl);
        }
      }
      const fire = new THREE.PointLight('#fe8019', 3, 2.5, 2);
      fire.position.set((qx0 + qx1) / 2, 380, D / 2);
      root.add(fire);
    }
    return root;
  }
}
