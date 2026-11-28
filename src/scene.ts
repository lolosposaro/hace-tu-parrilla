// Three.js view: rebuilds the whole grill from a Design on every change (cheap at this size).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Design } from './design';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const S = 0.001; // mm -> m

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
    angle: new THREE.MeshStandardMaterial({ color: '#504945', metalness: 0.7, roughness: 0.45 }),
    liso: new THREE.MeshStandardMaterial({ color: '#a89984', metalness: 0.8, roughness: 0.35 }),
    aletado: new THREE.MeshStandardMaterial({ color: '#7c5a44', metalness: 0.5, roughness: 0.8 }),
    inox: new THREE.MeshStandardMaterial({ color: '#e8e8e8', metalness: 1, roughness: 0.12 }),
    chain: new THREE.MeshStandardMaterial({ color: '#928374', metalness: 0.8, roughness: 0.4 }),
    bed: new THREE.MeshStandardMaterial({ color: '#32302f', roughness: 1 }),
    ember: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  };

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); // throws without WebGL
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.background = new THREE.Color('#1d2021');
    this.scene.fog = new THREE.Fog('#1d2021', 3, 9);

    this.scene.add(new THREE.HemisphereLight('#ebdbb2', '#1d2021', 0.6));
    const sun = new THREE.DirectionalLight('#fbf1c7', 1.6);
    sun.position.set(2, 4, 3);
    this.scene.add(sun);
    const glow = new THREE.PointLight('#fe8019', 2, 1.2, 2);
    glow.position.set(0, 0.05, 0);
    this.scene.add(glow);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#282828', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    const grid = new THREE.GridHelper(6, 30, '#3c3836', '#3c3836');
    grid.position.y = 0.001;
    this.scene.add(grid);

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
    this.controls.target.set(0, (d.hb + 150) * S, 0);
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
    const L = p.L, D = p.D, r = p.diametro / 2;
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
    const down = V(0, -1, 0);

    // bastidor
    angle(root, L, A2.w, A2.t, X, V(0, 0, -1), down, V(0, hb, D));
    angle(root, L, A2.w, A2.t, X, Z, down, V(0, hb, 0));
    for (let i = 0; i <= p.hojas; i++) {
      const xb = (i * L) / p.hojas;
      const [x, a] = i === p.hojas ? [L, V(-1, 0, 0)] : i === 0 ? [0, X] : [xb - A2.w / 2, X];
      angle(root, D - 2 * A2.w, A2.w, A2.t, Z, a, down, V(x, hb, A2.w));
    }
    // patas
    for (const lx of d.legsX) for (const lz of d.frontOnly ? [D] : [D, 0]) {
      const [x, a] = lx === L ? [L, V(-1, 0, 0)] : lx === 0 ? [0, X] : [lx - A2.w / 2, X];
      angle(root, legLen, A2.w, A2.t, down, a, lz === D ? V(0, 0, -1) : Z, V(x, legLen, lz));
    }

    // brasa
    const bed = new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, 14, D * 0.85), this.mats.bed);
    bed.position.set(L / 2, 7, D / 2);
    root.add(bed);
    const nEmb = Math.min(400, Math.round((L * D) / 9000));
    this.embers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mats.ember, nEmb);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ember = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < nEmb; i++) {
      const s = 18 + rnd() * 30;
      ember.position.set(L * (0.07 + rnd() * 0.86), 14 + s * 0.3, D * (0.1 + rnd() * 0.8));
      ember.rotation.set(rnd(), rnd() * 3, rnd());
      ember.scale.set(s, s * 0.7, s * 0.8);
      ember.updateMatrix();
      this.embers.setMatrixAt(i, ember.matrix);
      this.embers.setColorAt(i, col.set(['#fe8019', '#fb4934', '#d65d0e', '#fabd2f', '#3c3836'][Math.floor(rnd() * 5)]));
    }
    root.add(this.embers);

    // varillas (instanced cylinders)
    const rodMat = this.mats[p.material];
    const rodGeo = () => new THREE.CylinderGeometry(1, 1, 1, 10);
    const rodMatrix = (a: THREE.Vector3, b: THREE.Vector3, rad: number) => {
      const dir = b.clone().sub(a);
      return new THREE.Matrix4().compose(
        a.clone().add(b).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()),
        V(rad, dir.length(), rad),
      );
    };
    const instanced = (parent: THREE.Object3D, ms: THREE.Matrix4[], mat: THREE.Material) => {
      if (!ms.length) return;
      const im = new THREE.InstancedMesh(rodGeo(), mat, ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m));
      parent.add(im);
    };

    const chainMs: THREE.Matrix4[] = [];
    const chain = (a: THREE.Vector3, b: THREE.Vector3) => {
      const dir = b.clone().sub(a), len = dir.length(), step = 22, n = Math.max(1, Math.floor(len / step));
      const q = new THREE.Quaternion().setFromUnitVectors(X, dir.clone().normalize());
      for (let i = 0; i < n; i++) {
        const spin = new THREE.Quaternion().setFromAxisAngle(X, (i % 2) * Math.PI / 2);
        chainMs.push(new THREE.Matrix4().compose(a.clone().addScaledVector(dir, (i + 0.5) / n), q.clone().multiply(spin), V(1, 1, 1)));
      }
    };

    const lift = THREE.MathUtils.degToRad(p.apertura);
    for (const h of d.hojas) {
      const g = new THREE.Group();
      g.position.set(h.x0, hb, 0);
      g.rotation.x = -lift; // hinge at the back
      root.add(g);
      const w1 = A1.w, pw = h.w;
      angle(g, pw, w1, A1.t, X, V(0, 0, -1), down, V(0, w1, D));
      angle(g, pw, w1, A1.t, X, Z, down, V(0, w1, 0));
      angle(g, D - 2 * w1, w1, A1.t, Z, X, down, V(0, w1, w1));
      angle(g, D - 2 * w1, w1, A1.t, Z, V(-1, 0, 0), down, V(pw, w1, w1));
      if (D >= 700) angle(g, pw - 2 * w1, w1, A1.t, X, Z, down, V(w1, w1, D / 2 - w1 / 2));

      const ms: THREE.Matrix4[] = [];
      for (const z of h.zones) {
        const rej = z.relleno === 'rejilla';
        const yTop = w1 + (rej ? 3 * r : r);
        for (const x of z.rods) ms.push(rodMatrix(V(x, yTop, 5), V(x, yTop, D - 5), r));
        for (const zz of z.cross) ms.push(rodMatrix(V(z.x0, w1 + r, zz), V(z.x1, w1 + r, zz), r));
      }
      // patitas, manija
      const pi = w1 + 8;
      for (const [px, pz] of [[pi, pi], [pw - pi, pi], [pi, D - pi], [pw - pi, D - pi]]) ms.push(rodMatrix(V(px, 0, pz), V(px, -40, pz), r));
      const my = w1 + r, mx = pw / 2;
      ms.push(rodMatrix(V(mx - 60, my, D), V(mx - 60, my, D + 70), r), rodMatrix(V(mx + 60, my, D), V(mx + 60, my, D + 70), r), rodMatrix(V(mx - 60 - r, my, D + 70), V(mx + 60 + r, my, D + 70), r));
      instanced(g, ms, rodMat);
      // bisagras
      instanced(g, [rodMatrix(V(30, w1 / 2, -6), V(80, w1 / 2, -6), 9), rodMatrix(V(pw - 80, w1 / 2, -6), V(pw - 30, w1 / 2, -6), 9)], this.mats.chain);

      // poste + cadena elevadora
      const px = h.x0 + pw / 2 - A2.w / 2;
      angle(root, 600, A2.w, A2.t, Y, X, V(0, 0, -1), V(px, hb, 0));
      g.updateMatrix();
      chain(V(h.x0 + pw / 2, hb + 580, -A2.w / 2), V(pw / 2, w1, D - 10).applyMatrix4(g.matrix));
    }
    if (d.frontOnly) for (const x of [A2.w / 2, L - A2.w / 2]) chain(V(x, hb, A2.w / 2), V(x, hb + 1100, A2.w / 2));

    if (chainMs.length) {
      const im = new THREE.InstancedMesh(new THREE.TorusGeometry(8, 2.2, 6, 12).scale(1.4, 1, 1), this.mats.chain, chainMs.length);
      chainMs.forEach((m, i) => im.setMatrixAt(i, m));
      root.add(im);
    }
    return root;
  }
}
