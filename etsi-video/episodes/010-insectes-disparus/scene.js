// Épisode 010 – Et si tous les insectes disparaissaient ? Style classic photoréaliste
// (base : bibliothèque des épisodes 003 à 009 : ciel, forêt, prairie, fumées, oiseaux ; ajouts : fleurs, abeilles, guêpe, papillons, coccinelle, bocage, étal, chocolat, cacaoyer, nid, litière, pâturage, vaches, bouses, bousier, blé, assiette).
export async function build(E) {
  const { THREE, V3, clamp, ease, easeIO, easeBack, lerp, rand } = E;
  const scene = E.scene, cam = E.camera;
  E.mood('space');
  scene.background = new THREE.Color(0x000000);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const NOISE = `
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++){ s += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
    float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a * noise(p); p = p * 2.07 + vec3(4.7, 1.2, 8.1); a *= 0.5; } return s / 0.875; }
    vec3 bumpN(vec3 pos, vec3 n, float h, float k){ vec3 sx = dFdx(pos), sy = dFdy(pos); vec3 r1 = cross(sy, n), r2 = cross(n, sx);
      float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(h) * k * r1 + dFdy(h) * k * r2); return normalize(abs(det) * n - g); }`;
  const VS = `varying vec3 vP; varying vec3 vN; varying vec3 vW;
    void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  // éclairage extérieur partagé par tous les shaders « terrain »
  const ENV = { uL: { value: V3(0.6, 0.25, 0.75).normalize() }, uLC: { value: new THREE.Color(1.3, 1.1, 0.9) }, uAmb: { value: new THREE.Color(0.3, 0.36, 0.45) },
    uFog: { value: new THREE.Color(0.6, 0.66, 0.75) }, uFogD: { value: new THREE.Vector2(200, 1100) }, uT: { value: 0 } };
  const ENVG = `uniform vec3 uL; uniform vec3 uLC; uniform vec3 uAmb; uniform vec3 uFog; uniform vec2 uFogD; uniform float uT;
    varying vec3 vP; varying vec3 vN; varying vec3 vW;
    vec3 fogit(vec3 c){ float d = length(cameraPosition - vW); return mix(c, uFog, smoothstep(uFogD.x, uFogD.y, d)); }`;
  const L = E.lights;
  const lightsOff = () => { L.key.intensity = 0; L.hemi.intensity = 0; L.rim.intensity = 0; };
  const setEnv = (o) => { if (o.L) ENV.uL.value.copy(o.L).normalize(); if (o.LC) ENV.uLC.value.setRGB(...o.LC); if (o.amb) ENV.uAmb.value.setRGB(...o.amb); if (o.fog) ENV.uFog.value.setRGB(...o.fog); if (o.fogD) ENV.uFogD.value.set(...o.fogD);
    lightsOff(); L.key.position.copy(ENV.uL.value).multiplyScalar(200); L.key.color.setRGB(ENV.uLC.value.r, ENV.uLC.value.g, ENV.uLC.value.b); L.key.intensity = o.key ?? 1.6;
    L.hemi.color.setRGB(ENV.uAmb.value.r * 2, ENV.uAmb.value.g * 2, ENV.uAmb.value.b * 2); L.hemi.groundColor.setRGB(0.12, 0.12, 0.13); L.hemi.intensity = o.hemi ?? 0.8; };

  // ======================= ciel (dôme + étoiles) =======================
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uDay: { value: 0 }, uSpace: { value: 1 }, uSun: { value: V3(0.6, 0.25, 0.75).normalize() }, uMilky: { value: 0.6 }, uWarm: { value: 0 }, uHaze: { value: new THREE.Color(0.75, 0.8, 0.86) }, uAur: { value: 0 }, uAT: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uDay; uniform float uSpace; uniform vec3 uSun; uniform float uMilky; uniform float uWarm; uniform vec3 uHaze; uniform float uAur; uniform float uAT; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float y = d.y;
        vec3 night = mix(vec3(0.010, 0.016, 0.034), vec3(0.0015, 0.003, 0.009), smoothstep(-0.05, 0.6, y));
        vec3 day = mix(uHaze, vec3(0.07, 0.20, 0.50), smoothstep(-0.02, 0.45, y));
        float sd = max(dot(d, normalize(uSun)), 0.0);
        day += vec3(1.0, 0.75, 0.45) * pow(sd, 10.0) * 0.3 + vec3(1.0, 0.9, 0.7) * pow(sd, 600.0) * 1.2;
        vec3 warm = vec3(0.95, 0.45, 0.16) * pow(1.0 - clamp(y, 0.0, 1.0), 5.0) * uWarm * (0.5 + 0.5 * pow(sd, 2.0));
        vec3 c = mix(night, day, uDay) + warm;
        float cl = smoothstep(0.55, 0.8, fbm(vec3(d.xz / max(y, 0.06) * 0.8, 1.0))) * smoothstep(0.0, 0.15, y) * uDay;
        c = mix(c, mix(vec3(0.8, 0.82, 0.86), vec3(1.0, 0.8, 0.6), uWarm) * (0.6 + 0.5 * sd), cl * 0.5);
        vec3 bn = normalize(vec3(0.3, 0.55, -0.78)); float band = exp(-pow(dot(d, bn), 2.0) * 22.0);
        float mw = band * (0.35 + fbm(d * 6.0)) * smoothstep(0.35, 0.75, fbm(d * 3.0 + 5.0) + 0.25);
        c += vec3(0.10, 0.095, 0.115) * mw * uMilky * (1.0 - uDay);
        if (uAur > 0.001) { float az = atan(d.z, d.x); float cx = az * 3.0 + fbm(vec3(az * 2.0, uAT * 0.15, 1.0)) * 3.0;
          float ray = pow(fbm3(vec3(cx * 5.0, 0.0, uAT * 0.4)), 2.2); float base = 0.10 + 0.07 * sin(az * 2.0 + uAT * 0.25) + 0.04 * fbm(vec3(az * 6.0, uAT * 0.3, 2.0)); float hh = y - base;
          float cur = smoothstep(0.0, 0.025, hh) * exp(-max(hh, 0.0) * 6.0) * ray * smoothstep(0.35, 0.65, fbm(vec3(az * 1.3, 3.0, uAT * 0.08)));
          c += mix(vec3(0.08, 0.95, 0.42), vec3(0.55, 0.2, 0.85), smoothstep(0.04, 0.3, hh)) * cur * uAur * 0.55; }
        c = mix(c, vec3(0.11, 0.10, 0.13) * mw * uMilky + vec3(0.008, 0.005, 0.016) * fbm(d * 2.5), uSpace);
        gl_FragColor = vec4(max(c, 0.0), 1.0); }`,
    side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), skyMat); sky.renderOrder = -10; scene.add(sky);
  const starGrp = new THREE.Group(); scene.add(starGrp);
  const mkStars = (n, size, seed, R) => {
    const g = new THREE.BufferGeometry(), pos = [], col = [];
    for (let i = 0; i < n; i++) {
      const u = rand(i * 3.1 + seed) * 2 - 1, a = rand(i * 7.3 + seed + 1) * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos.push(Math.cos(a) * s * R, u * R, Math.sin(a) * s * R);
      const k = 0.35 + 0.65 * Math.pow(rand(i + seed * 3), 3), tint = rand(i * 1.7 + seed);
      const c = new THREE.Color().setRGB(tint < 0.3 ? 1 : 0.8, 0.85, tint > 0.75 ? 1 : 0.85).multiplyScalar(k); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false });
    const pts = new THREE.Points(g, m); pts.renderOrder = -9; starGrp.add(pts); return pts;
  };
  const starsS = mkStars(5000, 1.3, 1, 950), starsB = mkStars(500, 2.4, 9, 950);
  const setStars = k => { starsS.material.opacity = clamp(k); starsB.material.opacity = clamp(k); starGrp.visible = k > 0.01; };
  const followSky = () => { sky.position.copy(cam.position); starGrp.position.copy(cam.position); };
  const setSky = (o) => { const u = skyMat.uniforms; u.uAur.value = o.aur ?? 0; u.uDay.value = o.day ?? 0; u.uSpace.value = o.space ?? 0; u.uMilky.value = o.milky ?? 0.5; u.uWarm.value = o.warm ?? 0;
    u.uSun.value.copy(o.sun ?? ENV.uL.value); if (o.haze) u.uHaze.value.setRGB(...o.haze); };

  // ======================= textures canvas =======================
  const canvasTex = (w, h, draw, rep = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; };
  const woodTex = canvasTex(1024, 1024, (g, w, h) => { for (let i = 0; i < 8; i++) { const y = i * h / 8; g.fillStyle = ['#4a3020', '#55372a', '#43291b', '#5a3b26'][i % 4]; g.fillRect(0, y, w, h / 8);
      for (let k = 0; k < 160; k++) { g.globalAlpha = 0.12; g.fillStyle = rand(i * 100 + k) > 0.5 ? '#2a170c' : '#7a5236'; g.fillRect(0, y + rand(i * 50 + k * 3) * h / 8, w, 1 + rand(k) * 2); }
      g.globalAlpha = 1; g.fillStyle = '#1a0f08'; g.fillRect(0, y, w, 3); g.fillRect(rand(i * 7) * w, y, 3, h / 8); } }, 3);

  // ======================= bruit JS =======================
  const n2 = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    const h = (a, b) => rand(a * 57.3 + b * 131.7 + 7.1); return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v); };
  const f2 = (x, z) => { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * n2(x, z); x = x * 2.02 + 3.1; z = z * 2.02 + 1.7; a *= 0.5; } return s / 0.97; };
  const ridge = (x, z) => { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * (1 - Math.abs(2 * n2(x, z) - 1)); x = x * 2.03 + 5.1; z = z * 2.03 + 2.7; a *= 0.5; } return s / 0.97; };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
  const heightGeo = (w, d, nx, nz, cx, cz, fn) => { const g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getX(i), p.getZ(i))); g.computeVertexNormals(); return g; };
  // ======================= FOREST : forêt de conifères et prairie (1 u = 1 m) =======================
  const FOREST = new THREE.Group(); scene.add(FOREST); FOREST.position.set(0, 0, -6000);
  const FO = FOREST.position;
  const fH = (x, z) => 8 * (f2(x / 160 + 3, z / 160) - 0.5) + 30 * Math.max(0, f2(x / 400 + 9, z / 400) - 0.45) * (z < -150 ? 1 : 0.2) + Math.max(0, -z - 200) * 0.12;
  const fUni = { uDead: { value: 0 }, uSnow: { value: 0 }, uOff: { value: FO.clone() }, uWind: { value: 0 } };
  const fGroundMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...fUni }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uDead; uniform float uSnow;
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; float det = fbm(vec3(q * 0.15, 1.0)); float fine = noise(vec3(q * 3.0, 2.0)); float big = fbm(vec3(q * 0.01, 4.0));
        vec3 grass = mix(vec3(0.085, 0.12, 0.035), vec3(0.17, 0.18, 0.06), det) * (0.75 + 0.4 * fine);
        vec3 dry = mix(vec3(0.17, 0.12, 0.06), vec3(0.24, 0.19, 0.11), det) * (0.75 + 0.4 * fine);
        vec3 col = mix(grass, dry, clamp(uDead * (0.75 + 0.5 * big), 0.0, 1.0)); col = mix(col, vec3(0.08, 0.065, 0.05), smoothstep(0.6, 0.75, big) * 0.6);
        float sn = uSnow * smoothstep(0.35, 0.65, det + uSnow * 0.5 - 0.25); col = mix(col, vec3(0.7, 0.74, 0.8) * (0.9 + 0.15 * fine), clamp(sn, 0.0, 1.0));
        vec3 Nb = bumpN(vW, N, det * 0.6 + fine * 0.15, 0.6); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 1.2 + uLC * ndl); c += uLC * pow(max(dot(reflect(-normalize(cameraPosition - vW), Nb), uL), 0.0), 40.0) * 0.08 * sn;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  { const g = heightGeo(2400, 2400, 300, 300, 0, -400, fH); FOREST.add(new THREE.Mesh(g, fGroundMat)); }
  // conifère : tronc + étages de branches irréguliers
  const coniferGeo = (() => { const prof = []; const tiers = 15; prof.push([0, 0]);
    for (let i = 0; i < tiers; i++) { const y0 = 0.1 + i / tiers * 0.86; const w = (0.36 * (1 - i / tiers) + 0.035) * (0.85 + 0.3 * rand(i * 3.3)); prof.push([w * 0.45, y0 + 0.03], [w, y0 - 0.015], [w * 0.4, y0 + 0.055]); }
    prof.push([0.01, 1.0]); const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 14); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x); const k = 1 + 0.6 * (f2(a * 2.5 + y * 9, y * 7) - 0.5); p.setXYZ(i, x * k, y + 0.02 * (f2(a * 3, y * 11) - 0.5), z * k); }
    g.computeVertexNormals(); return g; })();
  const treeMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...fUni },
    vertexShader: `attribute float aId; uniform float uWind; uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vId; varying float vH;
      void main(){ vP = position; vId = aId; vH = position.y; mat4 m = modelMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); float hh = length(m[1].xyz); w.x += uWind * position.y * position.y * hh * 0.5 * (0.85 + 0.15 * sin(uT * 9.0 + aId * 40.0 + w.z * 0.05)); w.y -= uWind * position.y * position.y * position.y * hh * 0.06; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG.replace('varying vec3 vP; varying vec3 vN; varying vec3 vW;', 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vId; varying float vH;') + `uniform float uDead; uniform float uSnow;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N; vec3 w = vW * 3.0; float nd = fbm(w); float fine = noise(w * 4.0);
        vec3 green = mix(vec3(0.018, 0.04, 0.02), vec3(0.05, 0.085, 0.035), nd) * (0.6 + 0.7 * fine) * (0.85 + 0.3 * vId);
        vec3 brown = mix(vec3(0.12, 0.07, 0.03), vec3(0.2, 0.13, 0.06), nd) * (0.6 + 0.7 * fine);
        float die = clamp(uDead * 1.4 - vId * 0.5, 0.0, 1.0); vec3 col = mix(green, brown, die * 0.8);
        float sn = uSnow * smoothstep(0.1, 0.6, N.y + (nd - 0.5) * 0.8); col = mix(col, vec3(0.72, 0.76, 0.82) * (0.85 + 0.2 * fine), clamp(sn, 0.0, 1.0));
        float ao = 0.35 + 0.65 * smoothstep(0.0, 0.45, vH) * (0.6 + 0.4 * smoothstep(-0.2, 0.6, N.y));
        vec3 Nb = bumpN(vW, N, nd * 0.5 + fine * 0.3, 0.4); float ndl = max(dot(Nb, uL), 0.0); float wrap = clamp(dot(Nb, uL) * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = col * (uAmb * 1.1 + uLC * (ndl * 0.8 + wrap * 0.25)) * ao;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  const TREES = []; for (let i = 0; i < 4200; i++) { const x = (rand(i * 1.7) - 0.5) * 1400, z = -40 - rand(i * 2.9) * 900; if ((Math.abs(x) < 40 && z > -120) || (Math.abs(x) < 170 && z > -360)) continue; if (f2(x / 120, z / 120) < 0.42) continue;
    const big = rand(i * 4.1); TREES.push({ x, z, h: 10 + big * big * 22, id: rand(i * 6.3) }); }
  // grands arbres au premier plan (plan « les grands arbres »)
  [[-95, -80, 30], [108, -112, 33], [-125, -170, 36]].forEach(([x, z, h], i) => TREES.push({ x, z, h, id: 0.2 + 0.05 * i }));
  const treeI = new THREE.InstancedMesh(coniferGeo, treeMat, TREES.length); { const ids = new Float32Array(TREES.length);
    TREES.forEach((tr, i) => { EU.set(0, rand(i) * 6.28, 0); Q.setFromEuler(EU); M.compose(V3(tr.x, fH(tr.x, tr.z) - 0.3, tr.z), Q, V3(tr.h * 0.62, tr.h, tr.h * 0.62)); treeI.setMatrixAt(i, M); ids[i] = tr.id; });
    coniferGeo.setAttribute('aId', new THREE.InstancedBufferAttribute(ids, 1)); } FOREST.add(treeI);
  const trunkI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.9, 1, 8).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.95 }), TREES.length);
  TREES.forEach((tr, i) => { M.compose(V3(tr.x, fH(tr.x, tr.z) - 0.3, tr.z), Q.identity(), V3(tr.h * 0.022, tr.h * 0.22, tr.h * 0.022)); trunkI.setMatrixAt(i, M); }); FOREST.add(trunkI);
  // prairie : brins d'herbe instanciés autour de la caméra du plan « plantes »
  const bladeGeo = (() => { const g = new THREE.PlaneGeometry(0.035, 0.45, 1, 4); g.translate(0, 0.225, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y / 0.47)); p.setZ(i, y * y * 0.5); } g.computeVertexNormals(); return g; })();
  const grassMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...fUni }, side: THREE.DoubleSide,
    vertexShader: `attribute float aId; uniform float uT; uniform float uWind; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vId; varying float vH;
      void main(){ vP = position; vId = aId; vH = position.y / 0.45; vec3 p = position; p.x += sin(uT * 1.3 + aId * 20.0) * 0.03 * vH * vH; mat4 m = modelMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 w = m * vec4(p, 1.0); w.x += uWind * vH * vH * 0.35 * (0.8 + 0.2 * sin(uT * 14.0 + aId * 50.0)); w.y -= uWind * vH * vH * 0.15; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG.replace('varying vec3 vP; varying vec3 vN; varying vec3 vW;', 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vId; varying float vH;') + `uniform float uDead; uniform float uSnow;
      void main(){ vec3 green = mix(vec3(0.05, 0.12, 0.025), vec3(0.14, 0.2, 0.05), vId); vec3 dry = mix(vec3(0.22, 0.16, 0.07), vec3(0.32, 0.25, 0.13), vId);
        float d = clamp(uDead * 1.3 - vId * 0.3 + (1.0 - vH) * 0.0, 0.0, 1.0); vec3 col = mix(green, dry, d) * (0.35 + 0.65 * vH);
        col = mix(col, vec3(0.78, 0.82, 0.88), uSnow * smoothstep(0.3, 1.0, vH) * 0.8);
        vec3 N = normalize(vN); float ndl = abs(dot(N, uL)); vec3 c = col * (uAmb * 1.3 + uLC * (0.35 + 0.65 * ndl));
        c += uLC * 0.4 * pow(clamp(dot(normalize(cameraPosition - vW), -uL), 0.0, 1.0), 4.0) * vH * (1.0 - uSnow) * col * 6.0;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  grassMat.uniforms.uT = ENV.uT; treeMat.uniforms.uT = ENV.uT;
  const GR = { x: 0, z: 0 }; const NB = 26000;
  const grassI = new THREE.InstancedMesh(bladeGeo, grassMat, NB); { const ids = new Float32Array(NB);
    for (let i = 0; i < NB; i++) { const r = Math.sqrt(rand(i * 1.1)) * 9, a = rand(i * 2.3) * 6.283; const x = GR.x + Math.cos(a) * r * 1.4, z = GR.z - 3 + Math.sin(a) * r;
      EU.set((rand(i * 3.3) - 0.5) * 0.5, rand(i * 4.4) * 6.28, (rand(i * 5.5) - 0.5) * 0.5); Q.setFromEuler(EU); const s = 0.6 + rand(i * 6.6) * 0.9; M.compose(V3(x, fH(x, z) - 0.02, z), Q, V3(s, s * (0.7 + rand(i * 7.7) * 0.8), s)); grassI.setMatrixAt(i, M); ids[i] = rand(i * 8.8); }
    bladeGeo.setAttribute('aId', new THREE.InstancedBufferAttribute(ids, 1)); } FOREST.add(grassI);
  const forestLook = (dead, snow, mode = 'night') => { E.renderer.toneMappingExposure = 1.0; fUni.uDead.value = dead; fUni.uSnow.value = snow;
    if (mode === 'last') { setEnv({ L: V3(-0.5, 0.18, -0.85), LC: [1.5, 0.95, 0.6], amb: [0.22, 0.26, 0.34], fog: [0.55, 0.5, 0.5], fogD: [80, 900] }); setSky({ day: 0.8, warm: 1.0, haze: [0.8, 0.62, 0.52] }); setStars(0); }
    else { setEnv({ L: V3(0.35, 0.55, -0.75), LC: [0.30, 0.36, 0.52], amb: [0.055, 0.068, 0.1], fog: [0.025, 0.032, 0.055], fogD: [60, 700] }); setSky({ day: 0, milky: 1.0 }); setStars(1); }
    followSky(); };
  const label = (x, y, s, a = 1, size = 30, col = '#ffffff') => { if (a <= 0) return; y = y > 1240 && y < 1430 ? (y < 1335 ? 1240 : 1430) : y; const o = E.o; o.save(); o.font = `600 ${size}px Inter`; o.textAlign = 'center'; o.textBaseline = 'middle';
    { const w0 = o.measureText(s).width; const g = o.createRadialGradient(x, y, 0, x, y, w0 * 0.75 + 40); g.addColorStop(0, `rgba(0,0,0,${0.22 * clamp(a)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); o.fillStyle = g; o.save(); o.translate(x, y); o.scale(1, (size * 2.6) / (w0 * 1.5 + 80)); o.translate(-x, -y); o.fillRect(x - w0, y - w0, w0 * 2, w0 * 2); o.restore(); }
    o.globalAlpha = clamp(a);
    o.shadowColor = 'rgba(0,0,0,0.75)'; o.shadowBlur = 12; o.fillStyle = col; o.fillText(s, x, y); const w = o.measureText(s).width; o.globalAlpha = clamp(a) * 0.55; o.fillRect(x - w / 2, y + size * 0.72, w, 2); o.restore(); };
  const fadeBlack = (a) => { if (a > 0) { E.o.fillStyle = `rgba(0,0,0,${clamp(a)})`; E.o.fillRect(0, 0, 1080, 1920); } };
  const at = (w, after = 0) => E.at(w, after);
  const atN = (w, n) => { const nm = x => x.toLowerCase().replace(/[^a-zàâçéèêëîïôûùüÿœæ0-9]/g, ''); const l = E.words.filter(x => nm(x.w) === nm(w)); if (!l[n]) throw new Error('mot ' + w + ' #' + n); return l[n].s; };
  const zoomIn = (d = 0.35, px = 14) => (t, lt) => lt < d ? `blur(${((d - lt) / d * px).toFixed(1)}px)` : null;
  const dipIn = (d = 0.35) => (t, lt) => lt < d ? `brightness(${(0.25 + 0.75 * lt / d).toFixed(2)})` : null;
  const look = (p, tg, fov = 42, roll = 0) => { cam.position.copy(p); cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(tg); cam.rotation.z += roll; };
  const shake = (t, a) => { if (a <= 0.001) return; cam.rotation.z += (n2(t * 18, 1.3) - 0.5) * 0.03 * a; cam.rotation.x += (n2(t * 21, 4.1) - 0.5) * 0.025 * a; cam.rotation.y += (n2(t * 19, 7.7) - 0.5) * 0.025 * a; };

  E.camera.far = 14000; E.camera.near = 0.05; E.camera.updateProjectionMatrix();
  // ----------- fumée / cendre : particules à mélange normal, triées, avec couleur par particule -----------
  const NS = 3600;
  const smG = new THREE.BufferGeometry();
  ['position', 'aC'].forEach(k => smG.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(NS * 3), 3)));
  ['aS', 'aA', 'aR'].forEach(k => smG.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(NS), 1)));
  const smMat = new THREE.ShaderMaterial({ uniforms: { uPS: { value: 1500 }, uL2: { value: V3(0.5, 0.6, 0.5) }, uSunC: { value: new THREE.Color(1, 0.9, 0.8) }, uFire: { value: new THREE.Color(1, 0.4, 0.1) } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; attribute float aA; attribute float aR; attribute vec3 aC; varying float vA; varying float vR; varying vec3 vC;
      void main(){ vA = aA; vR = aR; vC = aC; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * 1500.0 / max(-mv.z, 0.1); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: NOISE + `uniform vec3 uSunC; uniform vec3 uFire; varying float vA; varying float vR; varying vec3 vC;
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); if (d > 0.5) discard;
        float n = fbm(vec3(gl_PointCoord * 2.6 + vR * 13.0, vR * 7.0)); float n2 = noise(vec3(gl_PointCoord * 7.0, vR * 3.0));
        float a = smoothstep(0.5, 0.12, d + (n - 0.5) * 0.35) * (0.55 + 0.45 * n) * vA;
        float top = clamp(0.5 - q.y + (n - 0.5) * 0.6, 0.0, 1.0);
        vec3 c = vC * (0.6 + 0.8 * n * (0.6 + 0.6 * top)) + uSunC * pow(top, 2.0) * 0.12 * n2 + uFire * pow(1.0 - top, 3.0) * 0.0;
        gl_FragColor = vec4(c, a); }` });
  const SMOKE = new THREE.Points(smG, smMat); SMOKE.frustumCulled = false; SMOKE.renderOrder = 5; scene.add(SMOKE);
  const SP = []; for (let i = 0; i < NS; i++) SP.push({ p: V3(0, 0, 0), s: 0, a: 0, c: new THREE.Color(), r: 0, d: 0 });
  let smN = 0;
  const smReset = () => { smN = 0; };
  const puff = (p, s, a, col, r) => { if (smN >= NS || a <= 0.003) return; const o = SP[smN++]; o.p.copy(p); o.s = s; o.a = a; o.c.copy(col); o.r = r; };
  const smFlush = () => { const cp = cam.position; const L = SP.slice(0, smN); L.forEach(o => o.d = o.p.distanceToSquared(cp)); L.sort((a, b) => b.d - a.d);
    const P = smG.attributes.position.array, C = smG.attributes.aC.array, S = smG.attributes.aS.array, A = smG.attributes.aA.array, R = smG.attributes.aR.array;
    for (let i = 0; i < NS; i++) { if (i < L.length) { const o = L[i]; P[i * 3] = o.p.x; P[i * 3 + 1] = o.p.y; P[i * 3 + 2] = o.p.z; C[i * 3] = o.c.r; C[i * 3 + 1] = o.c.g; C[i * 3 + 2] = o.c.b; S[i] = o.s; A[i] = o.a; R[i] = o.r; } else { A[i] = 0; S[i] = 0; } }
    ['position', 'aC', 'aS', 'aA', 'aR'].forEach(k => smG.attributes[k].needsUpdate = true); smG.setDrawRange(0, Math.max(1, L.length)); SMOKE.visible = L.length > 0; };
  const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _v = V3(0, 0, 0);
  const ashFall = (t, n, box, spd, size, col, a = 0.8, wind = 0.5) => { const c = cam.position; const B = box * 2; const md = v => ((v % B) + B) % B;
    for (let i = 0; i < n; i++) { const v = 0.7 + 0.6 * rand(i * 5.1); _v.set(c.x - box + md(rand(i * 1.31) * B + t * wind), c.y - box + md(rand(i * 2.17) * B - t * spd * v), c.z - box + md(rand(i * 3.71) * B));
      puff(_v, size * (0.5 + rand(i * 5.3)), a * (0.6 + 0.4 * rand(i * 9.1)), col, rand(i)); } };
  const taperTube = (pts, n, r0, r1, rad = 12) => { const cv = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))); const g = new THREE.TubeGeometry(cv, n, 1, rad, false); const P = g.attributes.position;
    for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i / n); const r = lerp(r0, r1, Math.pow(i / n, 0.9)); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; const v = V3(P.getX(k), P.getY(k), P.getZ(k)).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, v.x, v.y, v.z); } }
    g.computeVertexNormals(); return g; };
  const ell = (rx, ry, rz, x, y, z) => { const g = new THREE.SphereGeometry(1, 28, 18); g.scale(rx, ry, rz); g.translate(x, y, z); return g; };
  const skinMat = () => { const m = new THREE.MeshPhysicalMaterial({ color: 0x4a4038, roughness: 0.82, metalness: 0, sheen: 0.6, sheenColor: new THREE.Color(0xc89060), sheenRoughness: 0.6, transparent: true, opacity: 1, envMapIntensity: 0.25 });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;\n' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n{ float s1 = fbm(vSk * 2.2); float s2 = noise(vSk * 14.0); diffuseColor.rgb *= 0.7 + 0.45 * s1 + 0.12 * s2; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.85, 0.7), smoothstep(0.4, 0.7, fbm(vSk * 0.8 + 3.0))); }'); };
    return m; };
  // ======================= BIRDS : vol d'oiseaux (1 u = 1 m) =======================
  const NB2 = 46;
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x2c2a2a, roughness: 0.7, side: THREE.DoubleSide });
  const bodyI = new THREE.InstancedMesh((() => { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(0.09, 0.08, 0.3); return g; })(), birdMat, NB2);
  const wingGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0.12); sh.quadraticCurveTo(0.45, 0.2, 0.85, -0.02); sh.lineTo(0.62, -0.08); sh.quadraticCurveTo(0.3, -0.06, 0, -0.12); sh.lineTo(0, 0.12); const g = new THREE.ShapeGeometry(sh, 6); g.rotateX(-Math.PI / 2); return g; })();
  const wingL = new THREE.InstancedMesh(wingGeo, birdMat, NB2), wingR = new THREE.InstancedMesh(wingGeo, birdMat, NB2);
  const BIRDS = new THREE.Group(); BIRDS.add(bodyI, wingL, wingR); scene.add(BIRDS); [bodyI, wingL, wingR].forEach(m => m.frustumCulled = false);
  const BP = []; for (let i = 0; i < NB2; i++) BP.push(V3((rand(i * 1.3) - 0.5) * 34, (rand(i * 2.1) - 0.5) * 9, (rand(i * 3.7) - 0.5) * 26));
  const _mb = new THREE.Matrix4(), _mw = new THREE.Matrix4(), _qb = new THREE.Quaternion();
  const birdsAt = (center, dir, t, sc = 1, spd = 9) => { BIRDS.visible = true; const d = dir.clone().normalize(); _qb.setFromUnitVectors(V3(0, 0, -1), d);
    for (let i = 0; i < NB2; i++) { const p = center.clone().add(BP[i].clone().multiplyScalar(sc)).addScaledVector(d, t * spd); p.y += Math.sin(t * 0.8 + i) * 0.4;
      _mb.compose(p, _qb, V3(sc * 0.9, sc * 0.9, sc * 0.9)); bodyI.setMatrixAt(i, _mb);
      const f = Math.sin(t * (7 + 2 * rand(i * 5.5)) + i * 1.7) * 0.55 + 0.1;
      _mw.makeRotationZ(f); wingR.setMatrixAt(i, _mb.clone().multiply(_mw));
      _mw.makeRotationZ(-f).premultiply(new THREE.Matrix4().makeScale(-1, 1, 1)); wingL.setMatrixAt(i, _mb.clone().multiply(new THREE.Matrix4().makeScale(-1, 1, 1)).multiply(new THREE.Matrix4().makeRotationZ(f))); }
    [bodyI, wingL, wingR].forEach(m => m.instanceMatrix.needsUpdate = true); };

  // =====================================================================================
  // ======================= ÉPISODE 010 : nouveaux décors (insectes) =======================
  // =====================================================================================
  const MX = (px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { EU.set(rx, ry, rz); const q = new THREE.Quaternion().setFromEuler(EU); return new THREE.Matrix4().compose(V3(px, py, pz), q, V3(sx, sy, sz)); };
  const merge = (parts) => { const pos = [], nor = [], col = [];
    for (const { g, c, m } of parts) { const gg = g.index ? g.toNonIndexed() : g.clone(); if (m) gg.applyMatrix4(m); const P = gg.attributes.position, N = gg.attributes.normal, cc = new THREE.Color(c);
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(cc.r, cc.g, cc.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
  let PK = 0;
  const patch = (m, o = {}) => { const key = 'p' + (PK++); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, o.uniforms || {});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;\n' + (o.vHead || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk = position;\n' + (o.vBody || ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;\n' + NOISE + (o.fHead || '')).replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.fBody || ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.fEmit || '')); };
    m.customProgramCacheKey = () => key; return m; };
  const phys = (c, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0, envMapIntensity: 0.35 }, o));
  const tagP = (v, s, a = 1, dy = -70, size = 28, col = '#ffffff') => { const [x, y, z] = E.proj(v); if (z > 1) return; label(clamp(x, 190, 890), y + dy, s, a, size, col); };
  const flashA = (t, t0, d = 0.35, a = 0.6) => (t >= t0 && t < t0 + d) ? a * (1 - (t - t0) / d) : 0;
  const sunGlow = (dir, k = 1, d = 700) => { const p = cam.position.clone().addScaledVector(dir.clone().normalize(), d);
    E.dot(p, d * 0.006, new THREE.Color(1, 0.93, 0.8).multiplyScalar(1.3 * k)); for (let i = 1; i <= 12; i++) E.dot(p, d * 0.006 * (1 + i * 0.35), new THREE.Color(1, 0.72, 0.42).multiplyScalar(0.03 * k * Math.exp(-i * 0.15))); };
  const setFog = (c, n, f) => { scene.fog = new THREE.Fog(new THREE.Color(...c), n, f); };
  const setNear = (n, f = 14000) => { cam.near = n; cam.far = f; cam.updateProjectionMatrix(); };

  // ======================= FLEURS de la prairie (dans FOREST, 1 u = 1 m) =======================
  const flowUni = { uWilt: { value: 0 }, uT: ENV.uT, uSway: { value: 1 }, uBack: { value: new THREE.Color(0, 0, 0) } };
  const flowerMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, envMapIntensity: 0.25 }), { uniforms: flowUni,
    vHead: 'uniform float uWilt; uniform float uT; uniform float uSway;',
    vBody: `float hh = clamp(transformed.y / 0.42, 0.0, 1.2); vec4 ip = instanceMatrix[3];
      transformed.x += (sin(uT * 1.7 + ip.x * 2.3 + ip.z * 1.7) * 0.010 + sin(uT * 3.3 + ip.z * 5.0) * 0.004) * hh * hh * uSway;
      transformed.z += uWilt * hh * hh * 0.12; transformed.y -= uWilt * hh * hh * hh * 0.10;`,
    fHead: 'uniform float uWilt; uniform vec3 uBack;',
    fBody: 'float lum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)); diffuseColor.rgb *= (0.88 + 0.24 * noise(vSk * 900.0)) * (0.78 + 0.4 * noise(vSk * 5200.0)); float yel = step(0.12, diffuseColor.g) * step(diffuseColor.b, 0.06) * step(0.3, diffuseColor.r); float flo = noise(vSk * vec3(9000.0, 3000.0, 9000.0)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.35 + 1.0 * flo) * vec3(1.0, 0.92, 0.7), yel); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.21, 0.10) * (0.35 + lum), uWilt * 0.8);',
    fEmit: 'totalEmissiveRadiance += diffuseColor.rgb * uBack;' });
  const stemG = (h) => ({ g: new THREE.CylinderGeometry(0.0018, 0.0028, h, 5, 4).translate(0, h / 2, 0), c: 0x3a5a1e });
  const petalG = (w, l) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w, l * 0.45, w * 0.4, l); s.quadraticCurveTo(0, l * 1.1, -w * 0.4, l); s.quadraticCurveTo(-w, l * 0.45, 0, 0); return new THREE.ShapeGeometry(s, 4); };
  const leafG = (w, l, bend = 0.25) => { const g = petalG(w, l); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / l, x = p.getX(i) / w; p.setZ(i, -bend * l * y * y + Math.abs(x) * w * 0.4); } g.computeVertexNormals(); return g; };
  const radial = (P, n, h, g, c, tilt, off, tiltJ = 0.12, c2) => { for (let i = 0; i < n; i++) P.push({ g, c: c2 && i % 3 === 0 ? c2 : c, m: MX(0, h, 0).multiply(MX(0, 0, 0, 0, i / n * 6.2832 + rand(i * 7.1) * 0.15, 0)).multiply(MX(0, 0, 0, -Math.PI / 2 + tilt + tiltJ * (rand(i * 3.3) - 0.5), 0, 0)).multiply(MX(0, off, 0)) }); };
  const FLOWER_TYPES = {
    daisy: { h: 0.34, g: (() => { const h = 0.34, P = [stemG(h)]; P.push({ g: new THREE.SphereGeometry(0.0082, 24, 10).scale(1, 0.3, 1), c: 0xb87a06, m: MX(0, h + 0.0015, 0) });
      radial(P, 21, h, petalG(0.0034, 0.019), 0xf2efe6, 0.16, 0.0055, 0.16, 0xe6e1d4); P.push({ g: leafG(0.006, 0.05), c: 0x3d5f20, m: MX(0, 0.12, 0, -0.6, 1.0, 0) }); return merge(P); })() },
    poppy: { h: 0.42, g: (() => { const h = 0.42, P = [stemG(h)]; P.push({ g: new THREE.SphereGeometry(0.0055, 10, 6).scale(1, 0.8, 1), c: 0x3d4a20, m: MX(0, h + 0.006, 0) });
      P.push({ g: new THREE.SphereGeometry(0.0075, 10, 4).scale(1, 0.25, 1), c: 0x141010, m: MX(0, h + 0.002, 0) });
      radial(P, 4, h, petalG(0.02, 0.026), 0xbf160b, 0.95, 0.002, 0.2, 0xa81208); radial(P, 4, h + 0.001, petalG(0.012, 0.012), 0x1a0c08, 0.85, 0.0015, 0.1); return merge(P); })() },
    corn: { h: 0.38, g: (() => { const h = 0.38, P = [stemG(h)]; P.push({ g: new THREE.SphereGeometry(0.005, 8, 6), c: 0x2a2060, m: MX(0, h + 0.003, 0) });
      for (let i = 0; i < 11; i++) P.push({ g: new THREE.ConeGeometry(0.0042, 0.013, 5).translate(0, 0.0065, 0), c: i % 2 ? 0x2f4fd0 : 0x3a5fe0, m: MX(0, h + 0.002, 0).multiply(MX(0, 0, 0, 0, i / 11 * 6.283, 0)).multiply(MX(0, 0, 0, 0.75 + 0.3 * rand(i), 0, 0)) });
      P.push({ g: leafG(0.003, 0.06, 0.15), c: 0x4a6a3a, m: MX(0, 0.15, 0, -0.4, 2.0, 0) }); return merge(P); })() },
    cup: { h: 0.3, g: (() => { const h = 0.3, P = [stemG(h)]; P.push({ g: new THREE.SphereGeometry(0.003, 8, 5), c: 0xa88a10, m: MX(0, h + 0.002, 0) }); radial(P, 5, h, petalG(0.0068, 0.0095), 0xe8b80a, 0.8, 0.001, 0.1); return merge(P); })() },
    clover: { h: 0.17, g: (() => { const h = 0.17, P = [stemG(h)]; P.push({ g: new THREE.IcosahedronGeometry(0.011, 2).scale(1, 1.15, 1), c: 0x9a3a7a, m: MX(0, h + 0.008, 0) });
      for (let i = 0; i < 3; i++) P.push({ g: new THREE.CircleGeometry(0.008, 10).rotateX(-Math.PI / 2), c: 0x3d6022, m: MX(0, 0.06, 0).multiply(MX(0, 0, 0, 0, i * 2.09, 0)).multiply(MX(0, 0, -0.008, 0.25, 0, 0)) }); return merge(P); })() },
  };
  const FL = { daisy: [], poppy: [], corn: [], cup: [], clover: [] };
  const addFlower = (ty, x, z, s = 1, yaw = 0, tilt = 0.08, id = 0) => { const y = fH(x, z) - 0.01; FL[ty].push({ x, y, z, s, yaw, rx: tilt * (rand(id * 3.1) - 0.5) * 2, rz: tilt * (rand(id * 5.9) - 0.5) * 2, head: V3(x, y + FLOWER_TYPES[ty].h * s, z) }); };
  // fleurs « héros » près des caméras rapprochées
  const HERO = { daisy: V3(0.06, 0, 1.45), poppy: V3(-0.32, 0, 0.5), corn: V3(0.42, 0, 1.15) };
  addFlower('daisy', HERO.daisy.x, HERO.daisy.z, 1.05, 0.3, 0.02, 1); addFlower('poppy', HERO.poppy.x, HERO.poppy.z, 1.0, 1.0, 0.05, 2); addFlower('corn', HERO.corn.x, HERO.corn.z, 1.0, 2.0, 0.05, 3);
  addFlower('daisy', 0.25, 1.25, 0.95, 1.2, 0.08, 4); addFlower('daisy', -0.1, 1.2, 0.9, 2.2, 0.1, 5); addFlower('cup', 0.2, 1.6, 1.0, 0.4, 0.1, 6); addFlower('daisy', -0.18, 1.62, 0.85, 0.8, 0.1, 7);
  { const tys = ['daisy', 'daisy', 'daisy', 'cup', 'cup', 'poppy', 'corn', 'clover', 'clover']; let id = 10;
    for (let i = 0; i < 9000 && id < 6000; i++) { const r = Math.sqrt(rand(i * 1.71)) * 11, a = rand(i * 2.93) * 6.283; const x = Math.cos(a) * r * 1.4, z = -3 + Math.sin(a) * r;
      if (Math.hypot(x - 0.05, z - 1.4) < 0.22) continue;
      const ty = tys[Math.floor(rand(i * 4.37) * tys.length)]; const dens = f2(x / 2.5 + (ty === 'poppy' ? 7 : 0), z / 2.5 + tys.indexOf(ty) * 3); if (dens + rand(i * 6.1) * 0.35 < 0.62) continue;
      addFlower(ty, x, z, 0.75 + rand(i * 8.3) * 0.5, rand(i * 9.7) * 6.28, 0.15, id++); } }
  const FLM = {};
  for (const ty in FL) { const L0 = FL[ty]; const m = new THREE.InstancedMesh(FLOWER_TYPES[ty].g, flowerMat, L0.length); L0.forEach((f, i) => { m.setMatrixAt(i, MX(f.x, f.y, f.z, f.rx, f.yaw, f.rz, f.s)); }); m.frustumCulled = false; FOREST.add(m); FLM[ty] = m; }
  const FLOWERS = new THREE.Group(); FOREST.add(FLOWERS); for (const ty in FLM) { FOREST.remove(FLM[ty]); FLOWERS.add(FLM[ty]); }
  { const hx = 0.06, hz = 1.45; for (let i = 0; i < NB; i++) { let x, z; if (i < NB * 0.45) { const r = Math.sqrt(rand(i * 1.37 + 5)) * 3.2, a = rand(i * 2.41 + 5) * 6.283; x = Math.cos(a) * r * 1.3; z = 0.8 + Math.sin(a) * r; } else { const r = Math.sqrt(rand(i * 1.1)) * 12, a = rand(i * 2.3) * 6.283; x = Math.cos(a) * r * 1.4; z = -3 + Math.sin(a) * r; }
      const segD = (() => { const ax = 0.6, az = 2.6, bx = 1.6, bz = 5.2; const t0 = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)); return Math.hypot(x - ax - t0 * (bx - ax), z - az - t0 * (bz - az)); })();
      if ((Math.hypot(x - hx, z - hz) < 0.24 && z > hz - 0.05) || segD < 0.45 || Math.hypot(x - 0.3, z - 2.25) < 0.55) { grassI.setMatrixAt(i, MX(0, -50, 0, 0, 0, 0, 0.001)); continue; }
      EU.set((rand(i * 3.3) - 0.5) * 0.5, rand(i * 4.4) * 6.28, (rand(i * 5.5) - 0.5) * 0.5); Q.setFromEuler(EU); const sc = 0.6 + rand(i * 6.6) * 0.9; M.compose(V3(x, fH(x, z) - 0.02, z), Q, V3(sc * 0.36, sc * (0.7 + rand(i * 7.7) * 0.8), sc * 0.36)); grassI.setMatrixAt(i, M); }
    grassI.instanceMatrix.needsUpdate = true; }
  { const NF = 34000; const gf = new THREE.InstancedMesh(bladeGeo, grassMat, NF); for (let i = 0; i < NF; i++) { const r = 11 + Math.sqrt(rand(i * 1.91 + 3)) * 34, a = rand(i * 2.77 + 3) * 6.283; const x = Math.cos(a) * r * 1.3, z = -3 + Math.sin(a) * r;
      EU.set((rand(i * 3.1) - 0.5) * 0.5, rand(i * 4.2) * 6.28, (rand(i * 5.3) - 0.5) * 0.5); Q.setFromEuler(EU); const sc = 0.9 + rand(i * 6.4) * 1.1; M.compose(V3(x, fH(x, z) - 0.02, z), Q, V3(sc * 0.7, sc * (0.7 + rand(i * 7.5) * 0.7), sc * 0.7)); gf.setMatrixAt(i, M); } FOREST.add(gf); }
  const heads = []; for (const ty of ['daisy', 'cup', 'clover', 'corn']) FL[ty].forEach(f => heads.push(f.head.clone().add(V3(0, ty === 'clover' ? 0.02 : 0.003, 0))));

  // ======================= INSECTES : abeille / guêpe, papillon, coccinelle, moucheron =======================
  // modèle d'abeille en centimètres (axe du corps = +x), mis à l'échelle 0,01
  const furMat = (c, sc) => patch(phys(c, { roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(sc), sheenRoughness: 0.45 }), { fBody: 'diffuseColor.rgb *= 0.7 + 0.6 * noise(vSk * 26.0) * (0.7 + 0.3 * noise(vSk * 90.0));' });
  const abdMat = (amb, drk, bands) => patch(phys(0xffffff, { roughness: 0.7, sheen: 0.8, sheenColor: new THREE.Color(0xc89040), clearcoat: 0.2, clearcoatRoughness: 0.5 }), {
    fBody: `float s = fract((-vSk.x - 0.22) * ${bands.toFixed(2)}); float band = smoothstep(0.46, 0.52, s) * (1.0 - smoothstep(0.93, 0.99, s)); vec3 A = vec3(${amb.join(',')}), D = vec3(${drk.join(',')});
      diffuseColor.rgb = mix(A, D, band) * (0.78 + 0.4 * noise(vSk * 22.0)); diffuseColor.rgb = mix(diffuseColor.rgb, D, smoothstep(-0.78, -0.98, vSk.x));` });
  const darkMat = phys(0x120d08, { roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const eyeMat = phys(0x0a0806, { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const wingMat = new THREE.MeshPhysicalMaterial({ color: 0xe6edf5, transparent: true, opacity: 0.3, roughness: 0.15, metalness: 0, iridescence: 0.9, iridescenceIOR: 1.35, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.8 });
  const blurMat = new THREE.MeshBasicMaterial({ color: 0xd8dde6, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const wingShape = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.12, 0.13, 0.5, 0.16, 0.66, 0.03); s.bezierCurveTo(0.68, -0.07, 0.25, -0.09, 0, 0); return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2); })();
  const hindShape = wingShape.clone().scale(0.68, 1, 0.75);
  const MATS = { bee: { th: furMat(0x5a3d18, 0xe0a850), ab: abdMat([0.58, 0.34, 0.07], [0.04, 0.028, 0.018], 3.3) }, wasp: { th: furMat(0x1a140c, 0x6a5020), ab: abdMat([0.82, 0.6, 0.03], [0.03, 0.025, 0.015], 3.8) } };
  const mkBee = (kind = 'bee') => { const outer = new THREE.Group(), g = new THREE.Group(); outer.add(g); g.rotation.y = -Math.PI / 2; const M = MATS[kind]; const slim = kind === 'wasp' ? 0.8 : 1;
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
    add(ell(0.23, 0.21 * slim, 0.21 * slim, 0, 0, 0), M.th);
    add(ell(0.15, 0.17, 0.14, 0.33, -0.03, 0), kind === 'wasp' ? MATS.wasp.th : darkMat);
    [-1, 1].forEach(s => add(ell(0.075, 0.12, 0.055, 0.35, 0.0, s * 0.1), eyeMat));
    add(ell(0.46, 0.25 * slim, 0.25 * slim, -0.5, -0.07, 0).rotateZ(0.12), M.ab);
    if (kind === 'wasp') add(ell(0.08, 0.06, 0.06, -0.16, -0.03, 0), darkMat);
    [-1, 1].forEach(s => add(taperTube([[0.42, 0.06, s * 0.05], [0.55, 0.22, s * 0.1], [0.72, 0.28, s * 0.16]], 8, 0.022, 0.014, 5), darkMat));
    [[0.12, 0.08], [-0.02, 0.0], [-0.14, -0.1]].forEach(([x, sw]) => [-1, 1].forEach(s => add(taperTube([[x, -0.12, s * 0.09], [x + sw + 0.05, -0.3, s * 0.3], [x + sw * 1.6, -0.5, s * 0.38], [x + sw * 2.0, -0.62, s * 0.42]], 10, 0.04, 0.02, 5), darkMat)));
    const wings = []; [-1, 1].forEach(s => { const piv = new THREE.Group(); piv.position.set(0.02, 0.16, s * 0.06); g.add(piv);
      const fw = new THREE.Mesh(wingShape, wingMat); fw.rotation.y = Math.PI + s * 0.32; if (s < 0) fw.scale.z = -1; piv.add(fw);
      const hw = new THREE.Mesh(hindShape, wingMat); hw.position.set(-0.05, -0.01, 0); hw.rotation.y = Math.PI + s * 0.55; if (s < 0) hw.scale.z = -1; piv.add(hw);
      const bl = new THREE.Mesh(new THREE.CircleGeometry(0.66, 20, -1.1, 2.2).rotateX(-Math.PI / 2), blurMat); bl.rotation.y = Math.PI / 2 * s; bl.position.y = 0.01; bl.visible = false; piv.add(bl);
      wings.push({ piv, s, bl }); });
    outer.userData = { g, wings, kind }; outer.scale.setScalar(0.01); return outer; };
  const beeWings = (b, fly, t, i = 0) => { b.userData.wings.forEach(w => { if (fly) { const a = (rand(Math.floor(t * 25) * 3.7 + i * 11.3 + w.s) - 0.5) * 1.8; w.piv.rotation.set(w.s * (0.25 + a), 0, 0); w.bl.visible = true; }
    else { w.piv.rotation.set(-w.s * 0.08, 0, 0); w.bl.visible = false; } }); };
  // points d'échantillonnage du corps (pour la dissolution en poussière dorée)
  const BEEPTS = []; for (let i = 0; i < 46; i++) { const u = rand(i * 1.3), a = rand(i * 2.7) * 6.283, b = Math.acos(2 * rand(i * 3.9) - 1); const r = Math.cbrt(rand(i * 5.1));
    BEEPTS.push(V3(lerp(0.42, -0.92, u), r * 0.22 * Math.cos(b) - 0.05, r * 0.22 * Math.sin(b) * Math.cos(a))); }
  const INSECTS = new THREE.Group(); scene.add(INSECTS);
  const BEES = []; for (let i = 0; i < 26; i++) { const b = mkBee('bee'); INSECTS.add(b); BEES.push(b); }
  const WASP = mkBee('wasp'); INSECTS.add(WASP);
  // papillons : ailes en texture (motif inventé)
  const butterTex = canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); const wing = (cx, cy, rx, ry, rot) => { g.save(); g.translate(cx, cy); g.rotate(rot); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.restore(); };
    g.fillStyle = '#1a1008'; wing(150, 85, 105, 70, -0.35); g.fill(); wing(120, 185, 70, 55, 0.45); g.fill();
    const gr = g.createRadialGradient(60, 128, 10, 60, 128, 200); gr.addColorStop(0, '#e07a14'); gr.addColorStop(0.7, '#c85a0c'); gr.addColorStop(1, '#8a3a08'); g.fillStyle = gr;
    wing(142, 88, 88, 55, -0.35); g.fill(); wing(115, 180, 55, 42, 0.45); g.fill();
    g.strokeStyle = 'rgba(25,14,6,0.85)'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(30, 128); g.quadraticCurveTo(110, 100 - i * 6, 230 - i * 6, 40 + i * 22); g.stroke(); }
    g.fillStyle = 'rgba(245,240,225,0.95)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(225 - i * 9, 45 + i * 13, 4, 0, 7); g.fill(); } g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000';
    wing(150, 85, 105, 70, -0.35); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#1a1008'; wing(120, 185, 70, 55, 0.45); g.fill(); g.fillStyle = gr; wing(115, 180, 55, 42, 0.45); g.fill(); });
  butterTex.wrapS = butterTex.wrapT = THREE.ClampToEdgeWrapping; butterTex.repeat.set(1, 1);
  const bfMat = new THREE.MeshStandardMaterial({ map: butterTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  const mkButterfly = () => { const g = new THREE.Group(); const body = new THREE.Mesh(ell(0.0025, 0.0025, 0.016, 0, 0, 0), darkMat); g.add(body);
    const wings = [-1, 1].map(s => { const piv = new THREE.Group(); g.add(piv); const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03).translate(0.015, 0, 0).rotateX(-Math.PI / 2), bfMat); if (s < 0) pl.scale.x = -1; piv.add(pl); piv.userData.s = s; return piv; });
    g.userData.wings = wings; return g; };
  const BUTTER = [0, 1, 2].map(() => { const b = mkButterfly(); INSECTS.add(b); return b; });
  const butterAt = (b, p, dir, t, i) => { b.position.copy(p); b.lookAt(p.clone().add(dir)); const f = Math.sin(t * 11 + i * 2) * 0.9 + 0.2; b.userData.wings.forEach(w => w.rotation.z = -w.userData.s * f); };
  // coccinelle
  const LADY = new THREE.Group(); INSECTS.add(LADY);
  { const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, 6.283, 0, Math.PI / 2).scale(0.0034, 0.0028, 0.0042),
      patch(phys(0xb5120a, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }), { fBody: `vec3 q = vSk * vec3(1.0/0.0034, 1.0/0.0028, 1.0/0.0042); float sp = 0.0; vec2 S[7]; S[0]=vec2(0.0,0.45); S[1]=vec2(0.5,0.2); S[2]=vec2(-0.5,0.2); S[3]=vec2(0.45,-0.35); S[4]=vec2(-0.45,-0.35); S[5]=vec2(0.25,-0.75); S[6]=vec2(-0.25,-0.75);
        for (int i = 0; i < 7; i++) sp = max(sp, smoothstep(0.2, 0.15, length(q.xz - S[i] * vec2(1.0, 1.0)))); float seam = smoothstep(0.03, 0.0, abs(q.x)) * step(-0.2, q.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015), max(sp, seam * 0.8));` }));
    LADY.add(shell); const hd = new THREE.Mesh(ell(0.0022, 0.0015, 0.0016, 0, 0.0007, 0.0042), patch(phys(0x0c0a08, { roughness: 0.3, clearcoat: 1 }), { fBody: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85), step(0.6, noise(vSk * 2500.0)) * step(0.0005, abs(vSk.x)));' })); LADY.add(hd); }
  // moucheron (pollinisateur du cacaoyer) : ~2 mm
  const MIDGE = new THREE.Group(); INSECTS.add(MIDGE);
  { MIDGE.add(new THREE.Mesh(ell(0.0007, 0.00045, 0.00045, 0, 0, 0), darkMat)); MIDGE.add(new THREE.Mesh(ell(0.00035, 0.0003, 0.0003, 0.0008, 0.0001, 0), darkMat));
    [-1, 1].forEach(s => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.0013, 0.0005).translate(-0.00065, 0, 0).rotateX(-Math.PI / 2), wingMat); w.rotation.y = s * 0.5; w.position.y = 0.0004; MIDGE.add(w); });
    for (let i = 0; i < 6; i++) MIDGE.add(new THREE.Mesh(taperTube([[0.0003 * (i % 3 - 1), -0.0002, (i < 3 ? 1 : -1) * 0.0002], [0.0005 * (i % 3 - 1), -0.0008, (i < 3 ? 1 : -1) * 0.0009]], 3, 0.00005, 0.00003, 3), darkMat)); }
  const hideInsects = () => { BEES.forEach(b => b.visible = false); WASP.visible = false; BUTTER.forEach(b => b.visible = false); LADY.visible = false; MIDGE.visible = false; };
  // abeilles de la prairie : posées sur des fleurs ou en vol
  const beeSlots = BEES.map((b, i) => ({ sit: i % 2 === 0, head: heads[Math.floor(rand(i * 9.13) * heads.length)].clone(), c: V3((rand(i * 1.1) - 0.5) * 9, 0, -3 + (rand(i * 2.2) - 0.5) * 9), ph: rand(i * 3.3) * 6.28, yaw: rand(i * 4.4) * 6.28 }));
  beeSlots[0].sit = true; beeSlots[0].head = FL.daisy[0].head.clone().add(V3(0.001, 0.004, -0.002)); beeSlots[0].yaw = 2.4;
  beeSlots[1].sit = false; beeSlots[1].c = V3(0.0, 0, 0.9); beeSlots[3].sit = false; beeSlots[3].c = V3(-0.5, 0, 0.3);
  const beePose = (i, t) => { const s = beeSlots[i], b = BEES[i]; let p, d;
    if (s.sit) { p = s.head.clone().add(V3(Math.sin(t * 0.7 + s.ph) * 0.0015, 0.004, Math.cos(t * 0.6 + s.ph) * 0.0015)); d = V3(Math.cos(s.yaw + Math.sin(t * 0.5 + s.ph) * 0.4), -0.15, Math.sin(s.yaw + Math.sin(t * 0.5 + s.ph) * 0.4)); }
    else { const w = 0.55 + 0.25 * rand(i * 5.5); const f = (tt) => V3(s.c.x + Math.sin(tt * w + s.ph) * 0.9 + Math.sin(tt * 2.3 * w) * 0.12, 0, s.c.z + Math.cos(tt * w * 0.8 + s.ph) * 0.7);
      p = f(t); p.y = fH(p.x, p.z) + 0.32 + 0.12 * Math.sin(t * 1.3 + s.ph); d = f(t + 0.05).sub(p); d.y = 0; d.normalize(); }
    b.position.copy(p).add(FO); b.lookAt(b.position.clone().add(d)); beeWings(b, !s.sit, t, i); b.visible = true; b.scale.setScalar(0.01); return b; };
  // poussière dorée : l'insecte se désintègre
  const dissolveBee = (b, k, t, seed = 0, col = [1, 0.78, 0.4]) => { if (k <= 0) return; const s0 = b.scale.x; b.scale.setScalar(0.01); b.updateMatrixWorld(true); const mw = b.userData.g.matrixWorld.clone();
    const shrink = 1 - smooth(0.0, 0.3, k); b.scale.setScalar(Math.max(s0 * shrink / 0.01 * 0.01, 1e-5)); b.visible = shrink > 0.01;
    BEEPTS.forEach((p, j) => { const w = p.clone().applyMatrix4(mw); const u = clamp((k - 0.05 - rand(j * 1.9 + seed) * 0.15) / 0.85); if (u <= 0) return;
      w.x += u * u * 0.05 * (rand(j * 2.1 + seed) - 0.3); w.y += u * 0.05 * (0.4 + rand(j * 3.3 + seed)); w.z += u * u * 0.04 * (rand(j * 4.4 + seed) - 0.5);
      E.dot(w, 0.0006 + 0.0006 * rand(j), new THREE.Color(...col).multiplyScalar(1.4 * (1 - u) * Math.min(1, u * 8))); }); };
  // essaim de moucherons dans la lumière (scintillements) — dots additifs
  const glints = (t, c, sx, sy, sz, n, a = 1, seed = 0, size = 0.0016, col = [1, 0.86, 0.6]) => { for (let i = 0; i < n; i++) { const r1 = rand(i * 1.31 + seed), r2 = rand(i * 2.17 + seed), r3 = rand(i * 3.71 + seed);
      const p = V3(c.x + (r1 - 0.5) * sx + Math.sin(t * (1.5 + r2 * 2) + i) * 0.06 * sx * 0.1, c.y + (r2 - 0.5) * sy + Math.sin(t * (2.1 + r3) + i * 1.7) * 0.05, c.z + (r3 - 0.5) * sz + Math.cos(t * (1.3 + r1) + i) * 0.06);
      const tw = 0.55 + 0.45 * Math.sin(t * (6 + 5 * r1) + i * 3.1); const d = p.distanceTo(cam.position); E.dot(p, size * (0.6 + 0.8 * r3) * Math.max(1, d * 0.35), new THREE.Color(...col).multiplyScalar(a * tw)); } };
  // essaim sombre (moustiques, insectes volants vus en silhouette) — particules opaques
  const specks = (t, c, sx, sy, sz, n, a = 0.9, seed = 0, size = 0.004, col = [0.05, 0.04, 0.035]) => { for (let i = 0; i < n; i++) { const r1 = rand(i * 1.31 + seed), r2 = rand(i * 2.17 + seed), r3 = rand(i * 3.71 + seed);
      _v.set(c.x + (r1 - 0.5) * sx + Math.sin(t * (2.5 + r2 * 3) + i) * sx * 0.06, c.y + (r2 - 0.5) * sy + Math.sin(t * (3.1 + r3 * 2) + i * 1.7) * sy * 0.08, c.z + (r3 - 0.5) * sz + Math.cos(t * (2.3 + r1 * 2) + i) * sz * 0.06);
      puff(_v, size * (0.6 + 0.8 * r3), a, _c1.setRGB(...col), rand(i)); } };

  const meadowLook = (mode, o = {}) => { E.renderer.toneMappingExposure = o.exp ?? 1.0; setStars(0); fUni.uDead.value = o.dead ?? 0; flowUni.uWilt.value = o.wilt ?? 0;
    if (mode === 'golden') { setEnv({ L: V3(-0.22, 0.13, -0.97), LC: [1.95, 1.22, 0.62], amb: [0.14, 0.14, 0.17], fog: [0.92, 0.58, 0.32], fogD: o.fogD ?? [140, 2400], key: 1.9, hemi: 0.6 }); setSky({ day: 0.62, warm: 1.9, haze: [0.95, 0.52, 0.26] }); flowUni.uBack.value.setRGB(0.12, 0.07, 0.03); }
    else if (mode === 'day') { setEnv({ L: V3(0.45, 0.62, -0.55), LC: [1.5, 1.42, 1.28], amb: [0.27, 0.33, 0.42], fog: [0.64, 0.74, 0.88], fogD: o.fogD ?? [250, 3500], key: 1.7, hemi: 0.9 }); setSky({ day: 1, warm: 0.05, haze: [0.64, 0.76, 0.92] }); flowUni.uBack.value.setRGB(0.06, 0.06, 0.05); }
    else if (mode === 'dusk') { setEnv({ L: V3(-0.35, 0.05, -0.94), LC: [1.45, 0.72, 0.38], amb: [0.12, 0.11, 0.15], fog: [0.7, 0.42, 0.3], fogD: o.fogD ?? [120, 2000], key: 1.5, hemi: 0.6 }); setSky({ day: 0.72, warm: 1.55, haze: [0.9, 0.5, 0.3] }); flowUni.uBack.value.setRGB(0.14, 0.06, 0.02); }
    else { setEnv({ L: V3(0.3, 0.45, -0.84), LC: [0.2, 0.26, 0.42], amb: [0.03, 0.04, 0.07], fog: [0.02, 0.027, 0.045], fogD: o.fogD ?? [15, 400], key: 1.3, hemi: 0.5 }); setSky({ day: 0, milky: 1 }); setStars(1); flowUni.uBack.value.setRGB(0, 0, 0); }
    followSky(); };

  // ======================= FARM : bocage et cultures vu d'un drone (1 u = 1 m) =======================
  const FARM = new THREE.Group(); scene.add(FARM); FARM.position.set(30000, 0, 0); const FAO = FARM.position;
  const PC = 96; const parD = new Uint8Array(PC * PC * 4);
  for (let j = 0; j < PC; j++) for (let i = 0; i < PC; i++) { const r = rand(i * 12.9898 + j * 78.233 + 0.5); const ty = r < 0.24 ? 0 : r < 0.42 ? 1 : r < 0.6 ? 2 : r < 0.73 ? 3 : r < 0.88 ? 4 : 5; const k = (j * PC + i) * 4; parD[k] = ty * 40; parD[k + 1] = Math.floor(rand(i * 3.3 + j * 7.1) * 255); parD[k + 3] = 255; }
  const parTex = new THREE.DataTexture(parD, PC, PC); parTex.needsUpdate = true;
  const farmH = (x, z) => 26 * (f2(x / 900 + 2, z / 900) - 0.5) + 8 * (f2(x / 250, z / 250 + 4) - 0.5);
  const farmUni = { uPar: { value: parTex }, uHi: { value: 0 } };
  const farmMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...farmUni }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform sampler2D uPar; uniform float uHi;
      void main(){ vec2 q = vW.xz - vec2(${FAO.x.toFixed(1)}, ${FAO.z.toFixed(1)}); float ca = 0.9394, sa = 0.3429; vec2 r = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
        vec2 cs = vec2(170.0, 120.0); r.x += fract(floor(r.y / cs.y) * 0.618) * 170.0; vec2 cl = floor(r / cs); vec2 f = r / cs - cl; vec4 pd = texture2D(uPar, (cl + 48.5) / 96.0); float ty = floor(pd.r * 255.0 / 40.0 + 0.5); float v = pd.g;
        float edge = min(min(f.x, 1.0 - f.x) * cs.x, min(f.y, 1.0 - f.y) * cs.y);
        float det = fbm(vec3(q * 0.04, 1.0)); float fine = noise(vec3(q * 0.9, 2.0)); float rows = 0.5 + 0.5 * sin(r.y * (v > 0.5 ? 2.4 : 3.3) + (v > 0.7 ? r.x * 0.5 : 0.0));
        vec3 col; float tree = 0.0;
        if (ty < 0.5) col = mix(vec3(0.44, 0.35, 0.16), vec3(0.56, 0.46, 0.24), det) * (0.9 + 0.12 * rows);
        else if (ty < 1.5) col = mix(vec3(0.55, 0.48, 0.05), vec3(0.7, 0.6, 0.1), det) * (0.88 + 0.12 * rows) * (0.92 + 0.12 * fine);
        else if (ty < 2.5) { vec2 g = vec2(fract(r.x / 5.0), fract(r.y / 6.0)) - 0.5; vec2 gi = floor(vec2(r.x / 5.0, r.y / 6.0)); float jit = hash(vec3(gi, 2.0));
          float d = length(g * vec2(5.0, 6.0) + (jit - 0.5) * 0.6); tree = smoothstep(2.3 + jit * 0.4, 1.5, d) * step(6.0, edge);
          float sh = smoothstep(2.4, 1.4, length(g * vec2(5.0, 6.0) - vec2(1.0, 1.4))) * step(6.0, edge);
          col = mix(vec3(0.11, 0.14, 0.06), vec3(0.15, 0.17, 0.08), det) * (1.0 - 0.45 * sh);
          vec3 tc = mix(vec3(0.05, 0.09, 0.03), vec3(0.09, 0.14, 0.05), jit) * (0.8 + 0.5 * noise(vec3(q * 2.0, 5.0))); tc *= 0.75 + 0.5 * smoothstep(1.8, -1.0, dot(g * vec2(5.0, 6.0), vec2(1.0, 1.4)) );
          col = mix(col, tc, tree); }
        else if (ty < 3.5) col = mix(vec3(0.42, 0.34, 0.05), vec3(0.28, 0.22, 0.05), fine) * (0.82 + 0.25 * rows);
        else if (ty < 4.5) col = mix(vec3(0.12, 0.19, 0.06), vec3(0.22, 0.16, 0.10), step(0.55, fract(r.y * 0.5))) * (0.85 + 0.3 * det);
        else col = mix(vec3(0.10, 0.16, 0.05), vec3(0.16, 0.2, 0.07), det) * (0.85 + 0.3 * fine);
        col *= 0.82 + 0.3 * v;
        float hn = noise(vec3(q * 0.12, 3.0)); float hedge = (1.0 - smoothstep(1.2, 3.2, edge + (hn - 0.5) * 2.5)) * step(0.25, fract(v * 7.0));
        col = mix(col, vec3(0.03, 0.05, 0.02) * (0.7 + 0.7 * fine), hedge);
        float road = (1.0 - smoothstep(0.6, 1.3, edge)) * step(fract(v * 7.0), 0.25); col = mix(col, vec3(0.3, 0.28, 0.25), road);
        float dep = step(0.5, ty) * step(ty, 4.5);
        col = mix(col, col * vec3(0.45, 0.47, 0.5), uHi * (1.0 - dep) * 0.7);
        col = mix(col, col * vec3(1.15, 1.08, 0.9), uHi * dep * 0.5);
        col += vec3(1.0, 0.82, 0.35) * uHi * dep * (1.0 - smoothstep(0.0, 3.0, edge)) * 0.28;
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, tree * 1.5 + hedge * 1.0 + det * 0.2, 0.8); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 1.1 + uLC * ndl * 0.95);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  FARM.add(new THREE.Mesh(heightGeo(14000, 14000, 360, 360, 0, 0, farmH), farmMat));
  const farmLook = () => { E.renderer.toneMappingExposure = 0.95; setStars(0); setEnv({ L: V3(0.55, 0.5, -0.65), LC: [1.5, 1.38, 1.2], amb: [0.26, 0.31, 0.4], fog: [0.66, 0.73, 0.83], fogD: [500, 6500], key: 1.7, hemi: 0.9 }); setSky({ day: 1, warm: 0.1, haze: [0.68, 0.77, 0.9] }); followSky(); };

  // ======================= MKT : étal de fruits et légumes (1 u = 1 m) =======================
  const MKT = new THREE.Group(); scene.add(MKT); MKT.position.set(-30000, 0, 0); const MKO = MKT.position;
  const wood2 = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#8a6440'; g.fillRect(0, 0, w, h); for (let k = 0; k < 900; k++) { g.globalAlpha = 0.08 + 0.08 * rand(k); g.fillStyle = rand(k * 3) > 0.5 ? '#5a3a20' : '#b08a60'; const y = rand(k * 7.7) * h; g.fillRect(0, y, w, 1 + rand(k * 1.3) * 3); }
    g.globalAlpha = 0.5; g.fillStyle = '#3a2412'; for (let i = 0; i < 6; i++) g.fillRect(0, i * h / 6, w, 4); g.globalAlpha = 1; }, 1);
  const tableMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xb89a80, roughness: 0.62, envMapIntensity: 0.4 });
  const crateMat = new THREE.MeshStandardMaterial({ map: wood2, color: 0xe0c8a8, roughness: 0.8, envMapIntensity: 0.3 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.06, 1.3), tableMat); table.position.set(0, 0.87, 0); MKT.add(table);
  const mkCrate = (w, d, h) => { const g = new THREE.Group(); const b = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), crateMat); m.position.set(x, y, z); g.add(m); };
    b(w, 0.012, d, 0, 0.006, 0); [-1, 1].forEach(s => { b(0.016, h, d, s * (w / 2 - 0.008), h / 2, 0); b(w, 0.055, 0.012, 0, 0.04, s * (d / 2 - 0.006)); b(w, 0.055, 0.012, 0, h - 0.03, s * (d / 2 - 0.006)); }); return g; };
  const fruitDefs = [
    { name: 'pommes', geo: new THREE.SphereGeometry(1, 28, 18).scale(1, 0.88, 1), r: 0.038, cols: [0xa8160e, 0xc4281a, 0x8a1a10, 0xb83c14], mat: patch(phys(0xffffff, { roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25 }), { fBody: 'diffuseColor.rgb *= 0.82 + 0.3 * noise(vec3(atan(vSk.z, vSk.x) * 9.0, vSk.y * 3.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.45, 0.1), smoothstep(0.35, -0.9, vSk.y) * 0.35);' }) },
    { name: 'oranges', geo: new THREE.SphereGeometry(1, 28, 18), r: 0.04, cols: [0xe06a08, 0xd85a06, 0xe87a10], mat: patch(phys(0xffffff, { roughness: 0.5, clearcoat: 0.25 }), { fBody: 'diffuseColor.rgb *= 0.86 + 0.18 * noise(vSk * 70.0);' }) },
    { name: 'tomates', geo: new THREE.SphereGeometry(1, 28, 18).scale(1, 0.78, 1), r: 0.034, cols: [0xb81408, 0xc8200c, 0xa01006], mat: patch(phys(0xffffff, { roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.12 }), { fBody: 'diffuseColor.rgb *= 0.9 + 0.15 * noise(vSk * 8.0);' }) },
    { name: 'citrons', geo: new THREE.SphereGeometry(1, 28, 18).scale(0.82, 0.82, 1.15), r: 0.036, cols: [0xd8b40c, 0xe0c014, 0xc8a808], mat: patch(phys(0xffffff, { roughness: 0.5, clearcoat: 0.2 }), { fBody: 'diffuseColor.rgb *= 0.86 + 0.18 * noise(vSk * 60.0);' }) } ];
  const CRATES = [];
  fruitDefs.forEach((fd, ci) => { const w = 0.56, d = 0.4, h = 0.2; const cr = mkCrate(w, d, h); const cx = (ci % 2 - 0.5) * 0.66, cz = (Math.floor(ci / 2) - 0.5) * 0.5; cr.position.set(cx, 0.9, cz); cr.rotation.x = Math.floor(ci / 2) === 0 ? 0.0 : 0.0; MKT.add(cr);
    const list = []; const dia = fd.r * 2.05; const nx = Math.floor((w - 0.04) / dia), nz = Math.floor((d - 0.03) / dia);
    for (let L2 = 0; L2 < 3; L2++) for (let i = 0; i < nx - (L2 === 2 ? 1 : 0); i++) for (let j = 0; j < nz - (L2 === 2 ? 1 : 0); j++) { const k = list.length;
      list.push({ p: V3(-w / 2 + 0.03 + fd.r + i * dia + (L2 % 2) * dia * 0.5 + (rand(k * 3.1 + ci) - 0.5) * 0.008, 0.012 + fd.r * 0.9 + L2 * fd.r * 1.45, -d / 2 + 0.02 + fd.r + j * dia + (L2 % 2) * dia * 0.5 + (rand(k * 5.3 + ci) - 0.5) * 0.008),
        s: fd.r * (0.9 + 0.2 * rand(k * 7.1 + ci)), rot: V3(rand(k) * 6, rand(k * 2) * 6, rand(k * 3) * 6), c: fd.cols[k % fd.cols.length], o: rand(k * 9.7 + ci * 13), stay: rand(k * 4.4 + ci) < 0.1 }); }
    const im = new THREE.InstancedMesh(fd.geo, fd.mat, list.length); list.forEach((f, i) => { im.setMatrixAt(i, MX(f.p.x, f.p.y, f.p.z, f.rot.x, f.rot.y, f.rot.z, f.s)); im.setColorAt(i, new THREE.Color(f.c).multiplyScalar(0.85 + 0.3 * rand(i * 1.9 + ci))); }); cr.add(im);
    // ardoise de prix
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.1), new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvasTex(256, 170, (g, W2, H2) => { g.fillStyle = '#1b1d1c'; g.fillRect(0, 0, W2, H2); g.strokeStyle = '#8a6a48'; g.lineWidth = 12; g.strokeRect(0, 0, W2, H2);
      g.fillStyle = 'rgba(240,238,230,0.92)'; g.font = '700 74px Inter'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€€€', W2 / 2, H2 / 2 + 4); }) }));
    card.material.map.wrapS = card.material.map.wrapT = THREE.ClampToEdgeWrapping; card.material.map.repeat.set(1, 1); card.position.set(0.12 - (ci % 2) * 0.24, h + 0.09, d / 2 - 0.01); card.rotation.x = -0.25; cr.add(card);
    CRATES.push({ cr, im, list, card }); });
  const fruitsVanish = (t, t0, t1) => CRATES.forEach(C => { C.list.forEach((f, i) => { const a = t0 + f.o * (t1 - t0 - 0.4); const s = f.stay ? 1 : 1 - easeIO(clamp((t - a) / 0.35)); C.im.setMatrixAt(i, MX(f.p.x, f.p.y + (1 - s) * 0.02, f.p.z, f.rot.x, f.rot.y, f.rot.z, Math.max(f.s * s, 1e-5))); }); C.im.instanceMatrix.needsUpdate = true; });
  // décor du marché : mur, auvent rayé, guirlande d'ampoules
  { const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshStandardMaterial({ map: wood2, color: 0x4a3a30, roughness: 0.9 })); wall.position.set(0, 2, -1.6); MKT.add(wall);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: 0.9 })); MKT.add(floor);
    const aw = canvasTex(512, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e8e0cc' : '#2e5a3a'; g.fillRect(i * w / 8, 0, w / 8, h); } g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, h * 0.85, w, h * 0.15); }, 1);
    const awn = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.4), new THREE.MeshStandardMaterial({ map: aw, roughness: 0.85, side: THREE.DoubleSide })); awn.position.set(0, 2.25, -0.7); awn.rotation.x = -Math.PI / 2 + 0.5; MKT.add(awn);
    const bg2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.5), crateMat); bg2.position.set(-1.6, 0.45, -1.2); MKT.add(bg2); }
  const BULBS = []; for (let i = 0; i < 9; i++) BULBS.push(V3(-1.6 + i * 0.4, 2.05 - 0.12 * Math.sin(i / 8 * Math.PI), -1.1));
  const mktLook = (dim = 1) => { E.renderer.toneMappingExposure = 1.0; setStars(0); setSky({ day: 0.2, warm: 0.6, haze: [0.3, 0.2, 0.15] }); setEnv({ L: V3(-0.45, 0.8, 0.45), LC: [1.5 * dim, 1.2 * dim, 0.9 * dim], amb: [0.16 * dim, 0.13 * dim, 0.11 * dim], fog: [0.2, 0.15, 0.11], fogD: [3, 20], key: 2.0 * dim, hemi: 0.55 * dim }); followSky();
    L.rim.color.setRGB(1.0, 0.75, 0.45); L.rim.intensity = 1.6 * dim; L.rim.position.copy(MKO).add(V3(1.5, 2.0, -2.5)); L.rim.target.position.copy(MKO).add(V3(0, 0.9, 0)); L.rim.target.updateMatrixWorld();
    BULBS.forEach((b, i) => { const p = b.clone().add(MKO); E.dot(p, 0.022, new THREE.Color(1, 0.75, 0.4).multiplyScalar(1.2 * dim)); for (let k = 1; k < 6; k++) E.dot(p, 0.022 * (1 + k * 0.9), new THREE.Color(1, 0.6, 0.3).multiplyScalar(0.05 * dim / k)); }); };

  // ======================= CHOC : tablette de chocolat sur une planche (1 u = 1 m) =======================
  const CHOC = new THREE.Group(); MKT.add(CHOC); CHOC.position.set(6, 0, 0); const CHO = () => MKO.clone().add(CHOC.position);
  const board = new THREE.Mesh(new E.RoundedBoxGeometry(0.42, 0.022, 0.3, 3, 0.008), new THREE.MeshStandardMaterial({ map: woodTex, color: 0x9a7050, roughness: 0.55 })); board.position.set(0, 0.911, 0); CHOC.add(board);
  const table2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.4), new THREE.MeshStandardMaterial({ map: woodTex, color: 0x6a4a38, roughness: 0.6 })); table2.position.set(0, 0.87, 0); CHOC.add(table2);
  const chocMat = phys(0x3a1b0d, { roughness: 0.28, clearcoat: 0.45, clearcoatRoughness: 0.25, sheen: 0.3, sheenColor: new THREE.Color(0x8a5a3a) });
  const BAR = new THREE.Group(); BAR.position.set(-0.02, 0.922, 0.0); BAR.rotation.y = 0.35; CHOC.add(BAR);
  BAR.add(new THREE.Mesh(new E.RoundedBoxGeometry(0.094, 0.005, 0.184, 2, 0.0015), chocMat)); BAR.children[0].position.y = 0.0025;
  const SQ = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) { const m = new THREE.Mesh(new E.RoundedBoxGeometry(0.027, 0.008, 0.027, 3, 0.0028), chocMat); m.position.set((i - 1) * 0.0298, 0.009, (j - 2.5) * 0.0298); BAR.add(m); SQ.push({ m, p: m.position.clone(), d: (j + rand(i * 3 + j) * 0.6) / 6.6 }); }
  const BEANS = []; for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(ell(0.011, 0.006, 0.0075, 0, 0, 0), patch(phys(0x4a2614, { roughness: 0.55, clearcoat: 0.2 }), { fBody: 'diffuseColor.rgb *= 0.75 + 0.4 * noise(vSk * 400.0);' })); b.position.set(0.1 + rand(i) * 0.08, 0.928, -0.1 + rand(i * 2) * 0.2); b.rotation.set(0, rand(i * 3) * 6, 0.2); CHOC.add(b); BEANS.push(b); }
  const chocCrumble = (t, t0, dur) => { const bw = BAR.matrixWorld; BAR.updateMatrixWorld(true);
    SQ.forEach((s, i) => { const k = smooth(t0 + s.d * dur, t0 + s.d * dur + 0.55, t); const sc = 1 - k; s.m.scale.set(Math.max(sc, 1e-4), Math.max(sc * (1 - 0.3 * k), 1e-4), Math.max(sc, 1e-4)); s.m.position.set(s.p.x, s.p.y - 0.004 * k, s.p.z); s.m.visible = sc > 0.01;
      if (k > 0 && k < 1) for (let j = 0; j < 26; j++) { const u = clamp(k * 1.25 - rand(j * 1.7 + i) * 0.25); if (u <= 0) continue; const lp = V3(s.p.x + (rand(j * 2.3 + i) - 0.5) * 0.026, s.p.y + rand(j * 3.1 + i) * 0.006, s.p.z + (rand(j * 4.7 + i) - 0.5) * 0.026).applyMatrix4(BAR.matrixWorld);
        lp.x += u * u * 0.05 * (0.3 + rand(j * 5.9 + i)); lp.y += u * 0.035 * rand(j * 6.6 + i) - u * u * 0.01; lp.z += u * 0.02 * (rand(j * 7.3 + i) - 0.5);
        puff(lp, 0.0022 + 0.003 * rand(j * 8.1 + i), 0.85 * (1 - u * 0.7), _c1.setRGB(0.16, 0.08, 0.04), rand(j)); } });
    // poussière de cacao qui s'envole
    for (let j = 0; j < 260; j++) { const k0 = t0 + rand(j * 1.9) * dur; const u = clamp((t - k0) / 1.6); if (u <= 0 || u >= 1) continue; const s = SQ[Math.floor(rand(j * 2.9) * SQ.length)];
      const lp = s.p.clone().applyMatrix4(BAR.matrixWorld); lp.x += u * 0.16 * (0.4 + rand(j * 3.3)); lp.y += u * 0.06 * rand(j * 4.1) + 0.004; lp.z += u * 0.06 * (rand(j * 5.5) - 0.5);
      puff(lp, 0.004 + 0.008 * u, 0.35 * (1 - u), _c1.setRGB(0.3, 0.18, 0.1), rand(j)); } };
  const chocLook = (dim = 1) => { E.renderer.toneMappingExposure = 1.0; setStars(0); setSky({ day: 0.1, warm: 0.5, haze: [0.2, 0.14, 0.1] }); setEnv({ L: V3(-0.6, 0.75, 0.3), LC: [1.7 * dim, 1.35 * dim, 1.0 * dim], amb: [0.1 * dim, 0.085 * dim, 0.075 * dim], fog: [0.08, 0.06, 0.05], fogD: [1, 10], key: 2.1 * dim, hemi: 0.4 * dim }); followSky();
    L.rim.color.setRGB(1.0, 0.72, 0.42); L.rim.intensity = 2.2 * dim; L.rim.position.copy(CHO()).add(V3(0.6, 1.4, -1.2)); L.rim.target.position.copy(CHO()).add(V3(0, 0.9, 0)); L.rim.target.updateMatrixWorld();
    for (let i = 0; i < 14; i++) { const p = CHO().add(V3(-1.6 + i * 0.25, 1.4 + 0.4 * rand(i * 3), -3.2 - rand(i) * 1.5)); E.dot(p, 0.05 + 0.04 * rand(i * 2), new THREE.Color(1, 0.62, 0.3).multiplyScalar(0.18 * dim)); } };
  // assiette « triste » : riz blanc et une tranche de pain
  const PLATE = new THREE.Group(); CHOC.add(PLATE); PLATE.position.set(0.6, 0.9, 0.1);
  { const prof = [[0, 0.0], [0.085, 0.0], [0.092, 0.004], [0.1, 0.012], [0.128, 0.019], [0.134, 0.021], [0.133, 0.023], [0.127, 0.021], [0.098, 0.015], [0.09, 0.008], [0, 0.007]].map(([x, y]) => new THREE.Vector2(x, y));
    PLATE.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 64), phys(0xf1efea, { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })));
    const grain = new THREE.SphereGeometry(1, 8, 5).scale(0.0034, 0.0012, 0.0012); const NG = 1600; const gi = new THREE.InstancedMesh(grain, phys(0xefebe0, { roughness: 0.45, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) }), NG);
    for (let i = 0; i < NG; i++) { const r = Math.sqrt(rand(i * 1.7)) * 0.055, a = rand(i * 2.9) * 6.283; const hmax = 0.032 * Math.pow(1 - r / 0.058, 0.8); const y = 0.008 + rand(i * 3.7) * hmax; gi.setMatrixAt(i, MX(Math.cos(a) * r - 0.02, y, Math.sin(a) * r + 0.01, rand(i * 4.1) * 6, rand(i * 5.3) * 6, rand(i * 6.7) * 6)); }
    PLATE.add(gi);
    const bread = new THREE.Mesh(new E.RoundedBoxGeometry(0.095, 0.014, 0.085, 3, 0.006), patch(phys(0xffffff, { roughness: 0.85 }), { fBody: `float crust = smoothstep(0.036, 0.044, max(abs(vSk.x), abs(vSk.z) * 1.1)) + smoothstep(0.005, 0.0068, -vSk.y);
      float holes = smoothstep(0.62, 0.72, noise(vSk * 420.0)) * 0.5 + smoothstep(0.7, 0.8, noise(vSk * 160.0 + 3.0)) * 0.5;
      vec3 crumb = vec3(0.86, 0.74, 0.52) * (1.0 - 0.45 * holes) * (0.9 + 0.15 * noise(vSk * 900.0)); diffuseColor.rgb = mix(crumb, vec3(0.5, 0.27, 0.1) * (0.8 + 0.3 * noise(vSk * 300.0)), clamp(crust, 0.0, 1.0));` }));
    bread.position.set(0.055, 0.016, -0.035); bread.rotation.set(0.25, 0.6, 0.1); PLATE.add(bread); }

  // ======================= CAC : sous-bois tropical, cacaoyer (1 u = 1 m) =======================
  const CAC = new THREE.Group(); scene.add(CAC); CAC.position.set(0, 0, 30000); const CAO = CAC.position;
  const barkMat = (c = 0x5a4e42) => patch(new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, envMapIntensity: 0.2 }), { fBody: `float n1 = noise(vec3(vSk.x * 30.0, vSk.y * 4.0, vSk.z * 30.0)); float n2 = noise(vSk * 90.0); float li = smoothstep(0.62, 0.8, noise(vSk * 38.0 + 4.0));
      diffuseColor.rgb *= 0.6 + 0.55 * n1 + 0.2 * n2; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.4, 0.3), li * 0.25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.2, 0.06), smoothstep(0.62, 0.85, noise(vSk * 22.0 + 9.0)) * 0.5);` });
  const litterMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, uTint: { value: new THREE.Color(1, 1, 1) } }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform vec3 uTint; void main(){ vec2 q = vW.xz; float n = fbm(vec3(q * 2.0, 1.0)); float l1 = noise(vec3(q * 9.0, 2.0)); float l2 = noise(vec3(q * 23.0, 3.0)); float cell = fbm(vec3(q * 5.0, 4.0));
      vec3 c1 = vec3(0.16, 0.09, 0.04), c2 = vec3(0.30, 0.18, 0.08), c3 = vec3(0.07, 0.05, 0.03), moss = vec3(0.07, 0.11, 0.03);
      vec3 col = mix(c3, mix(c1, c2, l1), smoothstep(0.35, 0.6, cell)); col = mix(col, moss, smoothstep(0.62, 0.8, n) * 0.7); col *= (0.75 + 0.45 * l2) * uTint;
      vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, cell * 0.05 + l2 * 0.01, 1.0); float ndl = max(dot(Nb, uL), 0.0); vec3 c = col * (uAmb * 1.3 + uLC * ndl);
      gl_FragColor = vec4(fogit(c), 1.0); }` });
  CAC.add(new THREE.Mesh(heightGeo(240, 240, 160, 160, 0, 0, (x, z) => 0.4 * (f2(x / 6, z / 6) - 0.5) + 2 * (f2(x / 40, z / 40) - 0.5)), litterMat));
  const cacH = (x, z) => 0.4 * (f2(x / 6, z / 6) - 0.5) + 2 * (f2(x / 40, z / 40) - 0.5);
  const tropLeaf = leafG(0.045, 0.26, 0.35);
  const leafMat = patch(new THREE.MeshPhysicalMaterial({ vertexColors: false, color: 0xffffff, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.4 }), {
    fBody: 'float mid = smoothstep(0.0015, 0.0, abs(vSk.x)); float vein = smoothstep(0.0012, 0.0, abs(fract(vSk.y * 32.0 - abs(vSk.x) * 18.0) - 0.5) * 0.03); diffuseColor.rgb *= 0.85 + 0.25 * noise(vSk * 120.0); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.6 + 0.03, mid * 0.6 + vein * 0.2);',
    fEmit: 'totalEmissiveRadiance += diffuseColor.rgb * 0.08;' });
  // troncs du fond
  for (let i = 0; i < 70; i++) { const a = rand(i * 1.3) * 6.283, d = 3.5 + Math.pow(rand(i * 2.1), 0.7) * 38; const x = Math.cos(a) * d, z = Math.sin(a) * d - 4; if (z > 3) continue; const r = 0.08 + 0.45 * Math.pow(rand(i * 3.7), 2);
    const tr = new THREE.Mesh(taperTube([[0, -0.5, 0], [0.3 * (rand(i) - 0.5), 6, 0.2 * (rand(i * 5) - 0.5)], [0.6 * (rand(i * 7) - 0.5), 16, 0.5 * (rand(i * 9) - 0.5)]], 12, r * 1.3, r * 0.7, 10), barkMat(rand(i * 4) > 0.5 ? 0x4a4038 : 0x5e5446)); tr.position.set(x, cacH(x, z), z); CAC.add(tr); }
  // plantes basses (grandes feuilles) : instanciées
  { const N3 = 2400; const im = new THREE.InstancedMesh(tropLeaf, leafMat, N3); let k = 0;
    for (let i = 0; i < 4000 && k < N3; i++) { const a = rand(i * 1.9) * 6.283, d = 0.9 + Math.pow(rand(i * 2.3), 0.8) * 22; const x = Math.cos(a) * d, z = Math.sin(a) * d - 3; if (Math.hypot(x, z) < 0.6) continue; const cl = Math.floor(i / 7);
      const cx = x + (rand(cl * 3.1) - 0.5) * 0.4, cz = z + (rand(cl * 4.3) - 0.5) * 0.4; const s = 1.2 + 2.2 * rand(cl * 5.5);
      im.setMatrixAt(k, MX(cx, cacH(cx, cz) + 0.05 + rand(i * 6.1) * 0.5 * s * 0.3, cz, -0.5 - rand(i * 7.7) * 0.7, rand(i * 8.9) * 6.28, 0, s)); im.setColorAt(k, new THREE.Color(0.1 + 0.05 * rand(i), 0.2 + 0.08 * rand(i * 2), 0.05)); k++; }
    im.count = k; CAC.add(im); }
  // le cacaoyer : tronc, branches, cabosses, fleurs, feuilles
  const CTREE = new THREE.Group(); CAC.add(CTREE); CTREE.position.set(0, cacH(0, 0) - 0.05, 0);
  const trunkPts = [[0, 0, 0], [0.04, 0.8, 0.02], [0.02, 1.6, -0.03], [0.07, 2.4, 0.02], [0.1, 3.1, 0.05]];
  CTREE.add(new THREE.Mesh(taperTube(trunkPts, 30, 0.1, 0.05, 14), barkMat(0x6a5e50)));
  const trunkAt = (y) => { const cv = new THREE.CatmullRomCurve3(trunkPts.map(p => V3(...p))); return cv.getPointAt(clamp(y / 3.1)); };
  [[2.3, 0.4, 1.5], [2.6, 2.6, 1.3], [2.0, 4.3, 1.4], [2.9, 1.3, 1.2]].forEach(([y, a, l], i) => { const b0 = trunkAt(y); const dir = V3(Math.cos(a), 0.55, Math.sin(a)).normalize();
    const pts = [b0, b0.clone().addScaledVector(dir, l * 0.5).add(V3(0, 0.1, 0)), b0.clone().addScaledVector(dir, l).add(V3(0, -0.05, 0))]; CTREE.add(new THREE.Mesh(taperTube(pts.map(p => [p.x, p.y, p.z]), 14, 0.04, 0.012, 8), barkMat(0x5a5044))); CTREE.userData['b' + i] = pts; });
  const podGeo = (() => { const prof = []; for (let i = 0; i <= 24; i++) { const u = i / 24; const y = lerp(-0.11, 0.11, u); const r = 0.046 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.9)), 0.75) + 0.001; prof.push(new THREE.Vector2(r, y)); }
    const g = new THREE.LatheGeometry(prof, 48); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x); const k = 1 + 0.07 * Math.cos(a * 10) + 0.02 * (n2(a * 6, y * 60) - 0.5); p.setXYZ(i, x * k, y, z * k); }
    g.computeVertexNormals(); return g; })();
  const podMats = [0xd49a18, 0xc45e12, 0x7a1e12, 0x9aa020, 0xe0b020].map(c => patch(phys(c, { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 }), { fBody: 'diffuseColor.rgb *= 0.78 + 0.35 * noise(vSk * 70.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.18, 0.08), smoothstep(0.7, 0.9, noise(vSk * 25.0 + 3.0)) * 0.5);' }));
  const PODS = []; [[0.55, 0.3, 0], [0.9, 2.2, 1], [1.25, 4.0, 2], [1.5, 1.2, 4], [0.75, 5.0, 1], [1.8, 3.2, 3], [2.05, 5.6, 0]].forEach(([y, a, m], i) => { const c = trunkAt(y); const out = V3(Math.cos(a), 0, Math.sin(a));
    const pod = new THREE.Mesh(podGeo, podMats[m]); pod.position.copy(c).addScaledVector(out, 0.1 + 0.035).add(V3(0, -0.1, 0)); pod.rotation.set(0.25 * Math.sin(a), 0, -0.25 * Math.cos(a)); pod.scale.setScalar(0.9 + 0.3 * rand(i)); CTREE.add(pod);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.06, 6), barkMat(0x4a5a2a)); ped.position.copy(c).addScaledVector(out, 0.085).add(V3(0, 0.01, 0)); ped.rotation.set(0.6 * Math.sin(a), 0, -0.6 * Math.cos(a)); CTREE.add(ped); PODS.push(pod); });
  const cFlowerG = (() => { const P = [{ g: new THREE.CylinderGeometry(0.0006, 0.0008, 0.012, 4).translate(0, 0.006, 0), c: 0x7a8a40 }]; radial(P, 5, 0.012, petalG(0.0028, 0.0055), 0xf2e8e4, 0.5, 0.0004, 0.2); radial(P, 5, 0.0125, petalG(0.0012, 0.0025), 0xc86a8a, 1.1, 0.0003, 0.1); P.push({ g: new THREE.SphereGeometry(0.0011, 6, 4), c: 0xe0c8d0, m: MX(0, 0.013, 0) }); return merge(P); })();
  const FLOWC = []; { const N4 = 60; const im = new THREE.InstancedMesh(cFlowerG, flowerMat, N4); for (let i = 0; i < N4; i++) { const cl = Math.floor(i / 6); const y = 0.95 + cl * 0.17 + (cl === 0 ? 0 : 0); const a = cl * 1.9 + 0.8; const c = trunkAt(y); const out = V3(Math.cos(a), 0, Math.sin(a));
      const p = c.clone().addScaledVector(out, 0.075).add(V3((rand(i * 2) - 0.5) * 0.02, (rand(i * 3) - 0.5) * 0.03, (rand(i * 4) - 0.5) * 0.02));
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), out.clone().add(V3((rand(i * 5) - 0.5) * 1.2, rand(i * 6) * 0.8, (rand(i * 7) - 0.5) * 1.2)).normalize()); im.setMatrixAt(i, new THREE.Matrix4().compose(p, q, V3(1, 1, 1))); FLOWC.push(p.clone().addScaledVector(out, 0.012)); }
    CTREE.add(im); }
  const MIDGE_AT = FLOWC[3].clone();
  { const N5 = 220; const im = new THREE.InstancedMesh(tropLeaf, leafMat, N5); for (let i = 0; i < N5; i++) { const b = CTREE.userData['b' + (i % 4)]; const u = 0.25 + 0.75 * rand(i * 1.7); const cv = new THREE.CatmullRomCurve3(b); const p = cv.getPointAt(u);
      const young = rand(i * 9.1) < 0.18; im.setMatrixAt(i, MX(p.x, p.y - 0.02, p.z, -1.0 - rand(i * 2.3) * 0.9, rand(i * 3.1) * 6.28, (rand(i * 4.7) - 0.5) * 0.6, 0.85 + 0.5 * rand(i * 5.9)));
      im.setColorAt(i, young ? new THREE.Color(0.45, 0.12, 0.1) : new THREE.Color(0.06 + 0.04 * rand(i), 0.14 + 0.06 * rand(i * 2), 0.04)); } CTREE.add(im); }
  { const N7 = 1400; const im = new THREE.InstancedMesh(tropLeaf, leafMat, N7); for (let i = 0; i < N7; i++) { const x = (rand(i * 1.1) - 0.5) * 60, z = -rand(i * 2.2) * 50 + 6; const y = 5 + rand(i * 3.3) * 9;
      im.setMatrixAt(i, MX(x, y, z, -0.4 - rand(i * 4.4) * 1.4, rand(i * 5.5) * 6.28, (rand(i * 6.6) - 0.5) * 0.8, 4 + 6 * rand(i * 7.7))); im.setColorAt(i, new THREE.Color(0.03 + 0.02 * rand(i), 0.06 + 0.04 * rand(i * 2), 0.02)); } CAC.add(im); }
  const rayMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.016, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const RAYS = new THREE.Group(); CAC.add(RAYS); for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.12 + 0.15 * rand(i), 0.6 + 0.5 * rand(i * 2), 26, 16, 1, true).translate(0, -13, 0), rayMat); r.position.set(-6 + i * 2.6 + rand(i * 3) * 1.5, 24, -6 - rand(i * 5) * 8); r.rotation.set(0.0, 0, -0.42 + rand(i * 7) * 0.1); RAYS.add(r); }
  const cacLook = () => { E.renderer.toneMappingExposure = 1.0; litterMat.uniforms.uTint.value.setRGB(0.55, 0.5, 0.45); setStars(0); setEnv({ L: V3(-0.42, 0.85, -0.3), LC: [1.0, 0.92, 0.66], amb: [0.08, 0.11, 0.07], fog: [0.07, 0.1, 0.06], fogD: [3, 30], key: 1.4, hemi: 0.7 }); setSky({ day: 0.2, warm: 0.1, haze: [0.1, 0.14, 0.08] }); followSky(); setFog([0.07, 0.1, 0.06], 3, 30);
    L.hemi.color.setRGB(0.35, 0.5, 0.3); L.hemi.groundColor.setRGB(0.08, 0.06, 0.03); };

  // ======================= NID et LITIÈRE en forêt (dans FOREST) =======================
  const NEST = new THREE.Group(); FOREST.add(NEST); const NP = V3(5.0, fH(5, -15) + 1.65, -15);
  NEST.position.copy(NP);
  NEST.add(new THREE.Mesh(taperTube([[-1.6, -0.05, -0.4], [-0.6, 0.0, -0.1], [0.3, -0.04, 0.05], [1.4, 0.12, 0.2]], 24, 0.055, 0.012, 9), barkMat(0x4a4038)));
  NEST.add(new THREE.Mesh(taperTube([[-0.3, 0.0, -0.05], [-0.1, 0.25, 0.3], [0.1, 0.45, 0.55]], 10, 0.012, 0.004, 6), barkMat(0x4a4038)));
  { const tw = new THREE.CylinderGeometry(0.0025, 0.002, 0.15, 4).rotateZ(Math.PI / 2); const N6 = 520; const im = new THREE.InstancedMesh(tw, barkMat(0x6a5440), N6);
    for (let i = 0; i < N6; i++) { const a = rand(i * 1.7) * 6.283, b = rand(i * 2.9) * 6.283; const R1 = 0.075, R2 = 0.032 * Math.sqrt(rand(i * 3.3)); const p = V3(Math.cos(a) * (R1 + Math.cos(b) * R2), 0.035 + Math.sin(b) * R2 * 0.9, Math.sin(a) * (R1 + Math.cos(b) * R2));
      im.setMatrixAt(i, MX(p.x, p.y, p.z, (rand(i * 4.1) - 0.5) * 0.7, -a + Math.PI / 2 + (rand(i * 5.2) - 0.5) * 0.9, (rand(i * 6.3) - 0.5) * 0.6, 0.7 + 0.6 * rand(i * 7.4))); im.setColorAt(i, new THREE.Color(0xffffff).multiplyScalar(0.6 + 0.6 * rand(i * 8.5))); }
    NEST.add(im); const cup = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 12, 0, 6.283, Math.PI / 2, Math.PI / 2).scale(1, 0.6, 1), patch(new THREE.MeshStandardMaterial({ color: 0x3a2c1c, roughness: 1, side: THREE.DoubleSide }), { fBody: 'diffuseColor.rgb *= 0.6 + 0.7 * noise(vSk * 300.0);' })); cup.position.y = 0.055; NEST.add(cup);
    const moss = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.007, 8, 32).rotateX(Math.PI / 2), patch(new THREE.MeshStandardMaterial({ color: 0x2e3218, roughness: 1 }), { fBody: 'diffuseColor.rgb *= 0.6 + 0.8 * noise(vSk * 500.0);' })); moss.position.y = 0.06; NEST.add(moss); }
  // feuilles mortes
  const LITTER = new THREE.Group(); FOREST.add(LITTER); const LP = V3(30, 0, -372); LP.y = fH(LP.x, LP.z);
  LITTER.add(new THREE.Mesh(heightGeo(14, 14, 90, 90, LP.x, LP.z, (x, z) => fH(x, z) + 0.035), litterMat));
  const deadLeafG = (() => { const g = leafG(0.022, 0.07, 0.15); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.006 * Math.sin(p.getY(i) * 60)); g.computeVertexNormals(); return g; })();
  const deadLeafMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.2 }), { fBody: 'diffuseColor.rgb *= 0.65 + 0.5 * noise(vSk * 300.0); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, smoothstep(0.6, 0.8, noise(vSk * 120.0)));' });
  const NL = 7000; const leafI = new THREE.InstancedMesh(deadLeafG, deadLeafMat, NL); const LEAFCOL = [[0.55, 0.3, 0.08], [0.4, 0.2, 0.06], [0.62, 0.42, 0.1], [0.3, 0.16, 0.06], [0.22, 0.12, 0.05], [0.5, 0.15, 0.05]];
  for (let i = 0; i < NL; i++) { const r = Math.sqrt(rand(i * 1.3)) * 3.2, a = rand(i * 2.1) * 6.283; const x = LP.x + Math.cos(a) * r * 1.3, z = LP.z + Math.sin(a) * r; const lay = i / NL;
    leafI.setMatrixAt(i, MX(x, fH(x, z) + 0.04 + lay * 0.08, z, -Math.PI / 2 + (rand(i * 3.7) - 0.5) * 0.6, rand(i * 4.9) * 6.28, (rand(i * 5.3) - 0.5) * 0.5, 1.3 + 0.8 * rand(i * 6.1))); const c = LEAFCOL[Math.floor(rand(i * 7.3) * LEAFCOL.length)]; leafI.setColorAt(i, new THREE.Color(...c).multiplyScalar(0.8 + 0.4 * rand(i * 8.3))); }
  LITTER.add(leafI);
  [[[-1.6, 0.1, 0.3], [0.2, 0.16, -0.2], [1.8, 0.12, -0.6]], [[-0.5, 0.06, -1.6], [0.6, 0.08, -1.1], [1.4, 0.05, -1.3]]].forEach((pts, i) => { const L3 = new THREE.Mesh(taperTube(pts.map(([x, y, z]) => [LP.x + x, LP.y + y + 0.02, LP.z + z]), 20, i ? 0.08 : 0.17, i ? 0.06 : 0.13, 14), barkMat(0x4a4036)); LITTER.add(L3); });
  for (let i = 0; i < 40; i++) { const a = rand(i * 9.3) * 6.28, r = rand(i * 8.1) * 2.6; const x = LP.x + Math.cos(a) * r, z = LP.z + Math.sin(a) * r; const d = V3(Math.cos(rand(i) * 6.28), 0, Math.sin(rand(i) * 6.28)).multiplyScalar(0.25 + 0.4 * rand(i * 3));
    LITTER.add(new THREE.Mesh(taperTube([[x, fH(x, z) + 0.01, z], [x + d.x, fH(x, z) + 0.03, z + d.z]], 4, 0.008, 0.004, 5), barkMat(0x3a3028))); }

  // ======================= PAS : pâturage australien, vaches, bouses, bousier (1 u = 1 m) =======================
  const PAS = new THREE.Group(); scene.add(PAS); PAS.position.set(0, 0, -30000); const PAO = PAS.position;
  const pasH = (x, z) => 5 * (f2(x / 180 + 1, z / 180) - 0.5) + 1.2 * (f2(x / 30, z / 30) - 0.5) + Math.max(0, -z - 300) * 0.04;
  const pasMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, uSmother: { value: 0 } }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uSmother; void main(){ vec2 q = vW.xz; float det = fbm(vec3(q * 0.08, 1.0)); float big = fbm(vec3(q * 0.006, 2.0)); float fine = noise(vec3(q * 6.0, 3.0)); float micro = noise(vec3(q * 60.0, 4.0)); float mm = noise(vec3(q * 400.0, 5.0));
      vec3 dry = mix(vec3(0.40, 0.33, 0.17), vec3(0.52, 0.44, 0.24), det); vec3 grn = mix(vec3(0.17, 0.2, 0.08), vec3(0.24, 0.26, 0.1), det); vec3 soil = mix(vec3(0.36, 0.17, 0.08), vec3(0.46, 0.25, 0.12), fine);
      vec3 col = mix(dry, grn, smoothstep(0.45, 0.7, big) * 0.6); col = mix(col, soil, smoothstep(0.62, 0.78, fbm(vec3(q * 0.03, 6.0)) + fine * 0.08));
      col *= 0.75 + 0.35 * fine * (0.8 + 0.4 * micro); float d = length(cameraPosition - vW); float nearK = 1.0 - smoothstep(0.3, 3.0, d);
      vec3 grit = mix(vec3(0.32, 0.17, 0.09), vec3(0.5, 0.36, 0.22), mm) * (0.7 + 0.5 * micro); col = mix(col, grit, nearK * 0.8);
      col = mix(col, vec3(0.26, 0.21, 0.13) * (0.8 + 0.3 * fine), uSmother * 0.5);
      vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, det * 0.3 + fine * 0.05 + (micro * 0.004 + mm * 0.0015) * (0.3 + nearK), 1.0); float ndl = max(dot(Nb, uL), 0.0);
      vec3 c = col * (uAmb * 1.2 + uLC * ndl); gl_FragColor = vec4(fogit(c), 1.0); }` });
  PAS.add(new THREE.Mesh(heightGeo(3000, 3000, 360, 360, 0, -500, pasH), pasMat));
  const PASGRASS = (() => { const NB3 = 20000; const g2 = new THREE.InstancedMesh(bladeGeo, grassMat, NB3); for (let i = 0; i < NB3; i++) { const r = Math.sqrt(rand(i * 1.9 + 7)) * 16, a = rand(i * 2.7 + 7) * 6.283; const x = Math.cos(a) * r * 1.3, z = -40 + Math.sin(a) * r; if (rand(i * 3.9) > 0.55 + 0.45 * f2(x / 4, z / 4)) { g2.setMatrixAt(i, MX(0, -10, 0, 0, 0, 0, 0.001)); continue; }
      const s = 0.5 + rand(i * 6.6) * 0.7; g2.setMatrixAt(i, MX(x, pasH(x, z) - 0.02, z, (rand(i * 3.3) - 0.5) * 0.6, rand(i * 4.4) * 6.28, (rand(i * 5.5) - 0.5) * 0.6, s * 0.4, s * (0.6 + rand(i * 7.7) * 0.7), s * 0.4)); } PAS.add(g2); return g2; })();
  // eucalyptus
  { const trunkG = taperTube([[0, -0.3, 0], [0.4, 5, 0.2], [-0.2, 10, 0.5], [0.3, 14, 0]], 16, 0.42, 0.14, 9); const tMat = patch(new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.85 }), { fBody: 'diffuseColor.rgb *= 0.7 + 0.4 * noise(vec3(vSk.x * 8.0, vSk.y * 1.5, vSk.z * 8.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.42, 0.3), smoothstep(0.55, 0.75, noise(vSk * 3.0)) * 0.6);' });
    const cG = (() => { const g = new THREE.IcosahedronGeometry(1, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 0.75 + 0.5 * f2(v.x * 2 + 5, v.z * 2 + v.y * 3); p.setXYZ(i, v.x * k, v.y * k * 0.7, v.z * k); } g.computeVertexNormals(); return g; })();
    const cMat = patch(new THREE.MeshStandardMaterial({ color: 0x4d5a34, roughness: 0.95 }), { fBody: 'diffuseColor.rgb *= 0.55 + 0.7 * noise(vSk * 9.0) * noise(vSk * 3.0 + 2.0) + 0.2;' });
    for (let i = 0; i < 34; i++) { const a = rand(i * 3.3) * 2.6 + 1.9, d = 70 + rand(i * 4.1) * 520; const x = Math.cos(a) * d * 1.6, z = -40 + Math.sin(a) * d * -1; if (z > -70) continue; const tr = new THREE.Group(); tr.position.set(x, pasH(x, z), z); const s = 0.8 + 0.6 * rand(i);
      tr.add(new THREE.Mesh(trunkG, tMat)); for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(cG, cMat); c.position.set((rand(i * 7 + k) - 0.5) * 9, 11 + rand(i * 9 + k) * 5, (rand(i * 11 + k) - 0.5) * 9); c.scale.setScalar(3 + 2 * rand(i * 13 + k)); tr.add(c); } tr.scale.setScalar(s); PAS.add(tr); } }
  // vaches
  const cowMat = (c, spots = 0) => patch(phys(c, { roughness: 0.75, sheen: 0.7, sheenColor: new THREE.Color(0xd0b090), sheenRoughness: 0.5, envMapIntensity: 0.25 }), { fBody: `diffuseColor.rgb *= 0.82 + 0.3 * noise(vSk * 6.0) + 0.06 * noise(vSk * 60.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.68, 0.6), ${spots.toFixed(2)} * smoothstep(0.55, 0.62, noise(vSk * 1.6 + 4.0)));` });
  const mkCow = (col, spots, graze) => { const g = new THREE.Group(); const m = cowMat(col, spots); const dk = phys(0x111010, { roughness: 0.5 }); const add = (geo, mm = m) => { const x = new THREE.Mesh(geo, mm); g.add(x); return x; };
    { const pts = [[-1.12, 1.2, 0], [-0.6, 1.2, 0], [0, 1.12, 0], [0.6, 1.14, 0], [1.0, 1.24, 0]]; const cv = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))); const n = 40, rad = 20; const bg = new THREE.TubeGeometry(cv, n, 1, rad, false); const P = bg.attributes.position;
      for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i / n); const u = i / n; const r = 0.1 + 0.36 * Math.pow(Math.sin(Math.PI * u), 0.4) + 0.06 * Math.exp(-Math.pow((u - 0.45) / 0.2, 2)); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; const v = V3(P.getX(k), P.getY(k), P.getZ(k)).sub(c); const down = v.y < 0 ? 1 + 0.18 * Math.exp(-Math.pow((u - 0.5) / 0.25, 2)) : 1; v.multiplyScalar(r); v.y *= down; v.z *= 0.82; v.add(c); P.setXYZ(k, v.x, v.y, v.z); } }
      bg.computeVertexNormals(); add(bg); add(ell(0.14, 0.3, 0.3, -1.1, 1.18, 0)); }
    const neck = graze ? [[0.85, 1.25, 0], [1.1, 1.05, 0], [1.25, 0.72, 0]] : [[0.85, 1.25, 0], [1.15, 1.35, 0], [1.4, 1.42, 0]]; add(taperTube(neck, 10, 0.3, 0.17, 12));
    const hp = V3(...neck[2]); const head = new THREE.Group(); head.position.copy(hp); head.rotation.z = graze ? -1.05 : -0.5; g.add(head);
    const hm = (geo, mm = m) => { const x = new THREE.Mesh(geo, mm); head.add(x); return x; }; hm(ell(0.3, 0.16, 0.15, 0.15, 0, 0)); hm(ell(0.12, 0.12, 0.13, 0.4, -0.03, 0), cowMat(0x3a2a24, 0)); [-1, 1].forEach(s => { hm(ell(0.1, 0.03, 0.05, -0.02, 0.07, s * 0.2)); hm(new THREE.ConeGeometry(0.025, 0.09, 6).rotateX(s * 1.2).translate(-0.02, 0.12, s * 0.12), phys(0xd8d0b8, { roughness: 0.4 })); hm(ell(0.025, 0.025, 0.02, 0.18, 0.05, s * 0.13), dk); });
    const legs = []; [[0.6, 0.22], [0.6, -0.22], [-0.65, 0.22], [-0.65, -0.22]].forEach(([x, z], i) => { const lg = new THREE.Group(); lg.position.set(x, 0.95, z); g.add(lg); lg.add(new THREE.Mesh(taperTube([[0, 0.1, 0], [i < 2 ? 0.02 : -0.06, -0.45, 0], [0, -0.9, 0]], 10, 0.13, 0.075, 8), m)); const hf = new THREE.Mesh(ell(0.06, 0.04, 0.06, 0, -0.92, 0), dk); lg.add(hf); legs.push(lg); });
    add(taperTube([[-1.05, 1.35, 0], [-1.15, 1.0, 0.02], [-1.12, 0.55, 0.04]], 10, 0.04, 0.02, 6)); add(ell(0.05, 0.1, 0.05, -1.12, 0.48, 0.04), dk);
    g.userData = { legs, head }; return g; };
  const COWS = []; [[0x5a3420, 0, 1, 2.0, -38, 0.6], [0x1a1614, 0, 1, -7, -52, 2.6], [0x6a3a22, 0.6, 0, 9, -60, 3.6], [0x2a201a, 0, 1, -16, -75, 1.2], [0x7a4a2a, 0.4, 1, 18, -90, 4.4], [0x1a1614, 0.5, 0, -30, -110, 0.3], [0x5a3420, 0, 1, 30, -130, 2.0], [0x3a2a20, 0, 1, -4, -150, 5.0]].forEach(([c, sp, gr, x, z, ry]) => {
    const cw = mkCow(c, sp, !!gr); cw.position.set(x, pasH(x, z), z); cw.rotation.y = ry; PAS.add(cw); COWS.push(cw); });
  const C0 = COWS[0];
  // bouses
  const patGeo = (() => { const g = new THREE.SphereGeometry(1, 40, 10, 0, 6.283, 0, Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const r = Math.hypot(x, z); const a = Math.atan2(z, x);
      const k = 1 + 0.16 * (n2(Math.cos(a) * 2 + 3, Math.sin(a) * 2) - 0.5) * 2; p.setXYZ(i, x * k, y * (0.55 + 0.25 * Math.cos(r * 14)) * (1 + 0.2 * (n2(x * 5, z * 5) - 0.5)), z * k); } g.scale(0.2, 0.06, 0.2); g.computeVertexNormals(); return g; })();
  const patMat = patch(phys(0xffffff, { roughness: 0.72, clearcoat: 0.15, clearcoatRoughness: 0.6, envMapIntensity: 0.15 }), { fBody: 'diffuseColor.rgb *= 0.7 + 0.45 * noise(vSk * 90.0) + 0.1 * noise(vSk * 400.0);' });
  const NPAT = 9000; const PATS = new THREE.InstancedMesh(patGeo, patMat, NPAT); const PATP = [];
  const c0p = C0.position; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 * 1.3 + 0.4, d = 1.6 + 2.2 * rand(i * 3.1); PATP.push(V3(c0p.x + Math.cos(a) * d, 0, c0p.z + Math.sin(a) * d)); }
  for (let i = 12; i < NPAT; i++) { const near = i < 700; const r = near ? 3 + Math.sqrt(rand(i * 1.7)) * 40 : Math.sqrt(rand(i * 1.7)) * 75; const a = rand(i * 2.9) * 6.283; PATP.push(V3(c0p.x + Math.cos(a) * r * 1.2, 0, c0p.z - 12 + Math.sin(a) * r)); }
  PATP.forEach((p, i) => { p.y = pasH(p.x, p.z) - 0.005; const old = rand(i * 5.5); PATS.setMatrixAt(i, MX(p.x, p.y, p.z, 0, rand(i * 4.4) * 6.28, 0, 0.75 + 0.6 * rand(i * 6.6)));
    PATS.setColorAt(i, i < 12 ? new THREE.Color(0.11, 0.075, 0.04) : new THREE.Color().setRGB(lerp(0.1, 0.32, old), lerp(0.07, 0.27, old), lerp(0.04, 0.2, old))); });
  PATS.count = 0; PAS.add(PATS);
  // bousier et sa boule (macro)
  const BEET = new THREE.Group(); PAS.add(BEET); const BP0 = V3(-14, 0, -20); BP0.y = pasH(BP0.x, BP0.z);
  const beetMat = phys(0x0c0d0e, { roughness: 0.22, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.25 });
  const BEETLE = new THREE.Group(); BEET.add(BEETLE);
  { const add = (geo, mm = beetMat) => { const x = new THREE.Mesh(geo, mm); BEETLE.add(x); return x; };
    add(ell(0.0125, 0.0065, 0.0095, -0.004, 0.0085, 0)); add(ell(0.0075, 0.005, 0.0088, 0.0085, 0.0082, 0)); add(ell(0.0065, 0.0022, 0.0078, 0.0155, 0.0062, 0));
    for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 3; k++) { const x0 = [0.009, 0.0, -0.007][k]; const lg = new THREE.Group(); lg.position.set(x0, 0.0055, s * 0.006); BEETLE.add(lg);
      const pts = k === 0 ? [[0, 0, 0], [0.008, -0.002, s * 0.006], [0.013, -0.0055, s * 0.008]] : k === 1 ? [[0, 0, 0], [0.002, 0.0, s * 0.01], [0.004, -0.0055, s * 0.014]] : [[0, 0, 0], [-0.006, 0.003, s * 0.008], [-0.015, 0.006, s * 0.009]];
      lg.add(new THREE.Mesh(taperTube(pts, 6, k === 0 ? 0.0014 : 0.0011, 0.0006, 5), beetMat)); lg.userData = { k, s }; } }
  const ballMat = patch(new THREE.MeshStandardMaterial({ color: 0x3e2c1a, roughness: 0.95 }), { fBody: 'diffuseColor.rgb *= 0.55 + 0.6 * noise(vSk * 900.0) + 0.25 * noise(vSk * 3000.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.25, 0.15), smoothstep(0.6, 0.8, noise(vSk * 1500.0)) * 0.35);' });
  const BALL = new THREE.Mesh((() => { const g = new THREE.IcosahedronGeometry(0.02, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.06 * (n2(v.x * 300 + 3, v.z * 300 + v.y * 200) - 0.5); p.setXYZ(i, v.x * k, v.y * k, v.z * k); } g.computeVertexNormals(); return g; })(), ballMat); BEET.add(BALL);
  { const peb = new THREE.IcosahedronGeometry(1, 1); const pm = patch(new THREE.MeshStandardMaterial({ color: 0x8a6a50, roughness: 0.9 }), { fBody: 'diffuseColor.rgb *= 0.6 + 0.6 * noise(vSk * 3.0);' }); const NPB = 500; const im = new THREE.InstancedMesh(peb, pm, NPB);
    for (let i = 0; i < NPB; i++) { const x = BP0.x + (rand(i * 1.3) - 0.5) * 0.9, z = BP0.z + (rand(i * 2.7) - 0.5) * 0.7; const s = 0.0006 + 0.0028 * Math.pow(rand(i * 3.9), 2); im.setMatrixAt(i, MX(x, pasH(x, z) + s * 0.2, z, rand(i) * 6, rand(i * 2) * 6, 0, s, s * 0.7, s)); im.setColorAt(i, new THREE.Color().setHSL(0.07 + 0.03 * rand(i * 5), 0.12 + 0.18 * rand(i * 6), 0.2 + 0.25 * rand(i * 7))); }
    PAS.add(im); }
  const beetAt = (t, dist) => { const d = V3(1, 0, 0.2).normalize(); const bc = BP0.clone().addScaledVector(d, dist); bc.y = pasH(bc.x, bc.z); BALL.position.set(bc.x, bc.y + 0.02, bc.z); BALL.rotation.set(0, 0, -dist / 0.02);
    BETTLE_place(bc, d, t); };
  const BETTLE_place = (bc, d, t) => { const bp = bc.clone().addScaledVector(d, -0.03); bp.y = pasH(bp.x, bp.z); BEETLE.position.copy(bp); BEETLE.position.y += 0.002; BEETLE.rotation.set(0, Math.atan2(d.z, -d.x) + Math.PI, 0.55);
    BEETLE.children.forEach(c => { if (c.userData && c.userData.k !== undefined) { const { k, s } = c.userData; c.rotation.set(s * Math.sin(t * 9 + k * 2.1 + (s > 0 ? 0 : 3.14)) * 0.35, Math.sin(t * 9 + k * 2.1 + (s > 0 ? 0 : 3.14)) * 0.3, 0); } }); };
  const pasLook = (o = {}) => { E.renderer.toneMappingExposure = o.exp ?? 0.95; setStars(0); const sd = o.sun ?? V3(0.5, 0.7, -0.4);
    setEnv({ L: sd, LC: o.LC ?? [1.65, 1.48, 1.22], amb: [0.24, 0.28, 0.36], fog: [0.74, 0.8, 0.9], fogD: o.fogD ?? [300, 2800], key: 1.9, hemi: 0.85 }); setSky({ day: 1, warm: 0.1, haze: [0.72, 0.8, 0.92], sun: sd }); fUni.uDead.value = 0.72; followSky(); };

  // ======================= WH : champ de blé dans le vent (1 u = 1 m) =======================
  const WH = new THREE.Group(); scene.add(WH); WH.position.set(30000, 0, 30000); const WHO = WH.position;
  const whH = (x, z) => 3 * (f2(x / 120 + 4, z / 120) - 0.5) + Math.max(0, -z - 400) * 0.03;
  const windU = { uGust: { value: 1 } };
  const WAVE_GLSL = `float wave(vec2 p, float t){ vec2 d = normalize(vec2(1.0, 0.35)); float a = dot(p, d) * 0.32 - t * 2.1; return (0.55 + 0.45 * sin(a)) * (0.6 + 0.6 * noise(vec3(p * 0.06 - d * t * 0.7, 1.0))); }`;
  const whGroundMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...windU }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + WAVE_GLSL + `uniform float uGust; void main(){ vec2 q = vW.xz - vec2(${WHO.x.toFixed(1)}, ${WHO.z.toFixed(1)}); float det = fbm(vec3(q * 0.05, 1.0)); float fine = noise(vec3(q * 3.0, 2.0)); float micro = noise(vec3(q * 25.0, 3.0));
      float w = wave(q, uT) * uGust; vec3 col = mix(vec3(0.5, 0.38, 0.17), vec3(0.66, 0.52, 0.27), det) * (0.75 + 0.3 * fine) * (0.8 + 0.3 * micro);
      col *= 0.82 + 0.38 * w; float hedge = smoothstep(0.62, 0.66, fbm(vec3(q * 0.004, 7.0))); col = mix(col, vec3(0.06, 0.09, 0.03), hedge * 0.0);
      vec3 N = normalize(vN); float ndl = max(dot(N, uL), 0.0); vec3 V = normalize(cameraPosition - vW); float back = pow(max(dot(-V, uL), 0.0), 3.0);
      vec3 c = col * (uAmb * 1.2 + uLC * (0.45 + 0.55 * ndl)) + uLC * col * back * 0.6 * (0.6 + 0.4 * w);
      gl_FragColor = vec4(fogit(c), 1.0); }` });
  WH.add(new THREE.Mesh(heightGeo(4000, 4000, 260, 260, 0, -1200, whH), whGroundMat));
  const stalkG = (() => { const P = [{ g: new THREE.CylinderGeometry(0.0018, 0.0026, 0.86, 4, 6).translate(0, 0.43, 0), c: 0xb09050 }];
    P.push({ g: ell(0.0065, 0.036, 0.0075, 0, 0.895, 0), c: 0xc8a258 }); for (let i = 0; i < 10; i++) { const y = 0.87 + i * 0.006; P.push({ g: new THREE.PlaneGeometry(0.0008, 0.05).translate(0, 0.025, 0), c: 0xd8bc80, m: MX(0, y, 0, 0, (i % 2 ? 1 : -1) * 0.6 + i, (i % 2 ? 1 : -1) * 0.35) }); }
    P.push({ g: leafG(0.004, 0.18, 0.4), c: 0x9a8a48, m: MX(0, 0.3, 0, -0.9, rand(3) * 6, 0) }); return merge(P); })();
  const stalkMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.3 }), { uniforms: { uT: ENV.uT, ...windU, uLCw: ENV.uLC },
    vHead: 'uniform float uT; uniform float uGust;' + NOISE.split('vec3 bumpN')[0] + WAVE_GLSL, vBody: `vec4 ip = instanceMatrix[3]; vec2 q = ip.xz - vec2(${WHO.x.toFixed(1)}, ${WHO.z.toFixed(1)}); float w = wave(q, uT) * uGust; float hh = transformed.y / 0.9;
      float b = (0.08 + 0.32 * w) * hh * hh; vec2 d = normalize(vec2(1.0, 0.35)); transformed.x += b * d.x + sin(uT * 7.0 + ip.x * 13.0) * 0.006 * hh; transformed.z += b * d.y; transformed.y -= b * b * 0.6;`,
    fHead: 'uniform vec3 uLCw;', fBody: 'diffuseColor.rgb *= 0.85 + 0.3 * noise(vSk * 200.0);', fEmit: 'totalEmissiveRadiance += diffuseColor.rgb * uLCw * 0.07;' });
  const NST = 30000; const STALKS = new THREE.InstancedMesh(stalkG, stalkMat, NST); { let k = 0; for (let i = 0; i < 200000 && k < NST; i++) { const z = 7 - Math.pow(rand(i * 1.3), 0.7) * 20, x = (rand(i * 2.9) - 0.5) * (3 + (7 - z) * 0.75);
    STALKS.setMatrixAt(k, MX(WHO.x + x, whH(x, z) - 0.02 + WHO.y, WHO.z + z, (rand(i * 3.1) - 0.5) * 0.12, rand(i * 4.7) * 6.28, (rand(i * 5.3) - 0.5) * 0.12, 1, 0.85 + 0.3 * rand(i * 6.1), 1)); k++; } }
  STALKS.frustumCulled = false; scene.add(STALKS); const WHSET = [WH, STALKS];
  const whLook = () => { E.renderer.toneMappingExposure = 0.85; setStars(0); setEnv({ L: V3(-0.5, 0.15, -0.85), LC: [1.8, 1.15, 0.6], amb: [0.18, 0.17, 0.19], fog: [0.85, 0.55, 0.32], fogD: [80, 2000], key: 1.8, hemi: 0.7 }); setSky({ day: 0.62, warm: 1.8, haze: [0.95, 0.55, 0.3] }); followSky(); };

  // ======================= helpers =======================
  [L.key, L.rim].forEach(l => { if (!l.target.parent) scene.add(l.target); });
  const GROUPS = { FOREST, FARM, MKT, CAC, PAS, WH };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); STALKS.visible = names.includes('WH'); sky.visible = true; };
  const W = (x, y, z) => V3(x, y, z).add(FO);
  const gy = (x, z) => fH(x, z);
  const fogDof = (n, f) => { const c = ENV.uFog.value; setFog([c.r, c.g, c.b], n, f); ENV.uFogD.value.set(n, f); };
  // feuilles qui tombent (litière)
  const NFALL = 40; const FALL = new THREE.InstancedMesh(deadLeafG, deadLeafMat, NFALL); FALL.frustumCulled = false; LITTER.add(FALL);
  for (let i = 0; i < NFALL; i++) FALL.setColorAt(i, new THREE.Color(...LEAFCOL[i % LEAFCOL.length]));
  const fallLeaves = (t) => { for (let i = 0; i < NFALL; i++) { const ph = (rand(i * 1.7) + t * (0.18 + 0.1 * rand(i * 2.3))) % 1; const x = LP.x + (rand(i * 3.1) - 0.5) * 4 + Math.sin(t * 1.3 + i) * 0.3, z = LP.z + (rand(i * 4.3) - 0.5) * 3;
      const y = fH(x, z) + 3.2 * (1 - ph); FALL.setMatrixAt(i, MX(x, y, z, t * 2 + i, t * 1.5 + i * 2, Math.sin(t * 3 + i) * 0.8, ph > 0.97 ? 0.0001 : 1)); } FALL.instanceMatrix.needsUpdate = true; };
  const fireflies = (t, c, n, a) => { for (let i = 0; i < n; i++) { const r1 = rand(i * 1.1), r2 = rand(i * 2.3), r3 = rand(i * 3.7);
      const p = V3(c.x + (r1 - 0.5) * 9 + Math.sin(t * 0.4 + i) * 0.4, c.y + 0.15 + r2 * 1.4 + Math.sin(t * 0.7 + i * 2) * 0.15, c.z + (r3 - 0.5) * 9 + Math.cos(t * 0.35 + i) * 0.4);
      if (p.distanceTo(cam.position) < 0.7) continue; const off = clamp((a - rand(i * 5.9) * 0.999) * 6); const bl = Math.pow(0.5 + 0.5 * Math.sin(t * (2 + 2 * rand(i * 4.1)) + i * 7), 3) * off; if (bl < 0.02) continue;
      E.dot(p, 0.006, new THREE.Color(0.75, 1.0, 0.3).multiplyScalar(1.3 * bl)); E.dot(p, 0.03, new THREE.Color(0.5, 0.9, 0.2).multiplyScalar(0.05 * bl)); } };

  // ======================= temps (calés sur la voix) =======================
  const T = {
    en: at('En', 2.5), milliards: at('milliards'), imagine: at('Imagine'), effacent: at("s'effacent"), seconde: at('seconde.'),
    au: at('Au'), moustiques: at('moustiques,'), guepes: at('guêpes.'), mais: at('Mais'), fleurs: at('fleurs'), rien: at('rien.'),
    trois: at('Trois'), quatre: at('QUATRE'), fruits: at('Fruits'), rares: at('rares'), prix: at('prix.'),
    etC: at('Et', 26), le: at('Le', 26.8), moucherons: at('moucherons'), epingle: at("d'épingle."), sans: at('Sans', 30), chocolat2: at('chocolat.', 31),
    ensuite: at('Ensuite,'), n400: at('400'), an: at('an.'), leur: at('Leur'), vide: at('vide.'), puis: at('Puis'), bouses: at('bouses.'),
    enA: at('en', 43.9), australie: at('Australie,'), une: at('Une', 48), dix: at('dix', 49), jour: at('jour.'), les2: at('Les', 51), etouffaient: at('étouffaient,'),
    etB: at('et', 52.4), bousiers2: at('bousiers', 53), sans2: at('Sans', 54.5), effondrer: at("s'effondrer."), petit: at('Petit'), ble: at('blé,'), vent: at('vent.'),
    tu: at('Tu'), triste: at('triste.'), etV: at('Et', 67.5), question: at('question.'), enG: at('En', 70.5), allemagne: at('Allemagne,'), n63: at('63'), n75: at('75'), n27: at('27'),
    alors: at('Alors'), abeille: at('abeille'), bosser: at('bosser.'), etT: at('Et', 80.5), envoie: at('Envoie') };
  const HD = FL.daisy[0].head.clone();   // cœur de la marguerite héroïne (repère FOREST)

  const shots = [
    // 1 — ACCROCHE : une abeille sur une marguerite, prairie dorée à contre-jour
    { name: 'accroche', start: 0, noFlash: true,
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('golden'); fogDof(2.0, 90); setNear(0.004, 3000);
        const u = easeIO(clamp(t / T.en)); look(W(HD.x + lerp(0.11, 0.085, u), HD.y + lerp(0.045, 0.035, u), HD.z + lerp(0.15, 0.115, u)), W(HD.x - 0.01, HD.y + 0.004, HD.z - 0.02), 40);
        beePose(0, t); for (let i = 1; i < BEES.length; i++) beePose(i, t);
        LADY.visible = true; const lh = FL.daisy[1].head; LADY.position.copy(W(lh.x + 0.004, lh.y + 0.0015, lh.z)); LADY.rotation.set(0, t * 0.3, 0);
        BUTTER.forEach((b, i) => { b.visible = true; butterAt(b, W(-0.6 + lt * 0.25 + i * 0.5, gy(0, 0) + 0.55 + 0.1 * Math.sin(t * 2 + i), -0.6 - i * 0.8), V3(1, 0.1, 0.2), t, i); });
        glints(t, W(0, gy(0, 0) + 0.6, -0.3), 3, 1.0, 2.5, 600, 0.9, 1); sunGlow(ENV.uL.value, 0.8); },
      hud(t) { fadeBlack(1 - t / 0.3); } },
    // 2 — 10 MILLIARDS DE MILLIARDS… puis ils s'effacent tous : la prairie vue de plus haut, poussière dorée
    { name: 'essaim', start: T.en, filter: dipIn(0.3),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('golden'); setNear(0.02, 9000);
        const u = easeIO(clamp((t - T.en) / (T.seconde + 0.8 - T.en))); look(W(lerp(0.6, 1.6, u), gy(0, 3) + lerp(0.55, 1.7, u), lerp(2.6, 5.2, u)), W(lerp(-0.2, -0.8, u), gy(0, -4) + lerp(0.3, 0.1, u), -4.5), 44);
        const dk = (i) => smooth(T.effacent + rand(i * 3.7) * 0.7, T.effacent + rand(i * 3.7) * 0.7 + 1.1, t);
        BEES.forEach((b, i) => { beePose(i, t); dissolveBee(b, dk(i), t, i); });
        BUTTER.forEach((b, i) => { const kk = dk(i + 40); b.visible = kk < 0.25; butterAt(b, W(-1.2 + lt * 0.3 + i * 0.9, gy(0, 0) + 0.6 + 0.12 * Math.sin(t * 2 + i), -1.2 - i * 0.7), V3(1, 0.1, 0.25), t, i);
          if (kk > 0) for (let j = 0; j < 30; j++) { const uu = clamp((kk - rand(j) * 0.2) / 0.8); E.dot(b.position.clone().add(V3((rand(j * 2) - 0.5) * 0.05 + uu * 0.05, uu * 0.08 * rand(j * 3), (rand(j * 4) - 0.5) * 0.04)), 0.0012, new THREE.Color(1, 0.7, 0.35).multiplyScalar(1.2 * (1 - uu) * Math.min(1, uu * 8))); } });
        const g = 1 - smooth(T.effacent + 0.3, T.seconde + 0.4, t); const fl = smooth(T.effacent - 0.1, T.effacent + 0.3, t) * (1 - smooth(T.effacent + 0.3, T.seconde, t));
        glints(t, W(-0.5, gy(0, -2) + 0.8, -2), 7, 1.6, 7, 1500, g * (1 + 0.8 * fl), 2, 0.0022); sunGlow(ENV.uL.value, 0.8); },
      hud(t) { label(540, 470, '≈ 10 000 000 000 000 000 000 insectes', ease((t - T.milliards + 0.1) / 0.4) * 0.92 * (1 - ease((t - T.imagine + 0.2) / 0.4)), 30, '#ffe1a0'); } },
    // 3 — C'EST LE RÊVE : plus de moustiques, plus de guêpes (crépuscule)
    { name: 'reve', start: T.au, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('dusk', { exp: 1.0 }); setNear(0.01, 9000); fogDof(3, 300);
        const u = easeIO(k); const cp = W(lerp(0.4, 0.2, u), gy(0.3, 2.2) + 0.62, lerp(2.4, 2.2, u)); look(cp, W(lerp(0.1, -0.1, u), gy(0, -1.5) + lerp(0.95, 0.85, u), -1.5), 44);
        const sk = smooth(T.moustiques - 0.1, T.moustiques + 0.6, t); const cs = W(0.15, gy(0, -1.4) + 1.05, -1.4);
        specks(t, cs, 0.7, 0.9, 0.7, Math.floor(420 * (1 - sk)), 0.95, 3, 0.0045, [0.05, 0.035, 0.025]);
        if (sk > 0) for (let j = 0; j < 220; j++) { const uu = clamp((sk - rand(j) * 0.3) / 0.7); if (uu <= 0 || uu >= 1) continue; E.dot(cs.clone().add(V3((rand(j * 2) - 0.5) * 0.7, (rand(j * 3) - 0.5) * 0.9 + uu * 0.3, (rand(j * 4) - 0.5) * 0.7)), 0.003, new THREE.Color(1, 0.7, 0.4).multiplyScalar(1.1 * (1 - uu))); }
        cam.updateMatrixWorld(); WASP.visible = true; WASP.scale.setScalar(0.01); const wp = V3(-0.035 + Math.sin(t * 1.7) * 0.008, -0.03 + Math.sin(t * 2.3) * 0.006, -0.3).applyMatrix4(cam.matrixWorld); WASP.position.copy(wp);
        WASP.lookAt(wp.clone().add(V3(0.6, 0, 1).applyQuaternion(cam.quaternion).setY(0))); beeWings(WASP, true, t, 7); dissolveBee(WASP, smooth(T.guepes - 0.05, T.guepes + 0.7, t), t, 9, [1, 0.8, 0.35]);
        sunGlow(ENV.uL.value, 0.9); },
      hud(t) {} },
    // 4 — LES FLEURS ATTENDENT… POUR RIEN : travelling le long des fleurs, elles commencent à faner
    { name: 'fleurs', start: T.mais, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('golden', { wilt: 0.5 * smooth(T.fleurs, T.rien + 0.6, t), exp: 0.95 }); setNear(0.005, 6000); fogDof(1.6, 50);
        ENV.uLC.value.multiplyScalar(0.85); const u = easeIO(k); look(W(lerp(-0.55, 0.35, u), gy(0, 1.9) + 0.4, lerp(1.95, 1.9, u)), W(lerp(-0.25, 0.25, u), gy(0, 1.2) + 0.33, 1.15), 42);
        glints(t, W(0, gy(0, 0) + 0.6, 0), 4, 1, 3, 60, 0.4, 5); },
      hud(t) {} },
    // 5 — 3 CULTURES SUR 4 : le bocage vu d'un drone, les cultures pollinisées s'allument
    { name: 'cultures', start: T.trois, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FARM'); ENV.uT.value = t; farmLook(); farmUni.uHi.value = smooth(T.quatre - 0.2, T.quatre + 0.5, t);
        const u = easeIO(k); look(FAO.clone().add(V3(lerp(-260, -120, u), lerp(330, 300, u), lerp(760, 600, u))), FAO.clone().add(V3(lerp(-60, 0, u), farmH(0, 0), lerp(-60, -100, u))), 46); },
      hud(t) { label(540, 470, 'cultures qui dépendent des pollinisateurs', ease((t - T.quatre - 0.1) / 0.4) * 0.92, 28, '#ffe1a0'); } },
    // 6 — FRUITS ET LÉGUMES RARES ET HORS DE PRIX : l'étal se vide
    { name: 'marche', start: T.fruits, filter: dipIn(0.35),
      update(t, lt, k) { show('MKT'); mktLook(); setNear(0.02, 200); CHOC.visible = false; fruitsVanish(t, T.rares - 0.6, T.prix + 0.3);
        CRATES.forEach((C, i) => { const s = easeBack(clamp((t - T.prix + 0.15 - i * 0.07) / 0.3)); C.card.scale.setScalar(Math.max(s, 1e-4)); C.card.visible = s > 0.01; });
        const u = easeIO(k); look(MKO.clone().add(V3(lerp(-0.4, 0.25, u), lerp(1.95, 1.85, u), lerp(1.65, 1.5, u))), MKO.clone().add(V3(0, 0.95, -0.08)), 44); },
      hud(t) {} },
    // 7 — ET LE CHOCOLAT ? : une tablette sur une planche, lumière chaude
    { name: 'chocolat', start: T.etC, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('MKT'); chocLook(); setNear(0.01, 200); CHOC.visible = true; chocCrumble(0, 999, 1); BAR.visible = true; PLATE.visible = false;
        const u = easeIO(k); const c = CHO().add(V3(-0.02, 0.93, 0)); look(c.clone().add(V3(lerp(0.27, 0.22, u), lerp(0.2, 0.17, u), lerp(0.2, 0.26, u))), c, 40); },
      hud(t) {} },
    // 8 — LE CACAOYER, POLLINISÉ PAR DES MOUCHERONS : sous-bois tropical, puis plongée vers une fleur
    { name: 'cacaoyer', start: T.le, filter: dipIn(0.35),
      update(t, lt, k) { show('CAC'); ENV.uT.value = t; cacLook(); const zoomK = easeIO(clamp((t - T.moucherons + 0.35) / 1.25)); setNear(lerp(0.02, 0.0015, zoomK), 1500);
        const MW = MIDGE_AT.clone().applyMatrix4(CTREE.matrixWorld); const tr = CTREE.matrixWorld; CTREE.updateMatrixWorld(true);
        const trunk = CAO.clone().add(CTREE.position).add(V3(0.05, 1.2, 0));
        const p0 = trunk.clone().add(V3(lerp(1.7, 1.5, clamp(lt / 1.5)), 0.5, 1.9)); const out = MW.clone().sub(trunk).setY(0).normalize();
        const p1 = MW.clone().addScaledVector(out, 0.045).add(V3(0.022, 0.008, 0.02));
        look(p0.clone().lerp(p1, zoomK), trunk.clone().lerp(MW, Math.min(1, zoomK * 1.3)), lerp(46, 40, zoomK));
        MIDGE.visible = true; MIDGE.position.copy(MW).add(V3(0.006 + Math.sin(t * 3.1) * 0.0015, 0.004 + Math.sin(t * 4.3) * 0.001, Math.cos(t * 2.7) * 0.0015)); MIDGE.rotation.y = 0.8 + Math.sin(t * 2) * 0.4;
        MIDGE.children.forEach((c, i) => { if (c.material === wingMat) c.rotation.x = (rand(Math.floor(t * 25) + i) - 0.5) * 1.5; });
        for (let i = 0; i < 160; i++) { const ph = (rand(i * 1.9) + t * 0.03) % 1; E.dot(CAO.clone().add(V3(-5 + rand(i * 2.3) * 10, 0.3 + ph * 5, -6 + rand(i * 3.1) * 8)), 0.006, new THREE.Color(1, 0.9, 0.6).multiplyScalar(0.25 * Math.sin(ph * 3.14))); } },
      hud(t) { const MW = MIDGE.position; tagP(MW, 'moucheron · taille d\'une tête d\'épingle', ease((t - T.epingle + 0.5) / 0.35) * 0.92, -150, 26, '#ffe1a0'); } },
    // 9 — SANS EUX, PLUS DE CHOCOLAT : la tablette tombe en poussière
    { name: 'poussiere', start: T.sans, filter: zoomIn(0.25, 10),
      update(t, lt, k) { show('MKT'); chocLook(); setNear(0.01, 200); CHOC.visible = true; BAR.visible = true; PLATE.visible = false; chocCrumble(t, T.sans + 0.15, 1.15);
        const u = easeIO(k); const c = CHO().add(V3(-0.02, 0.93, 0)); look(c.clone().add(V3(lerp(0.2, 0.24, u), lerp(0.14, 0.18, u), lerp(0.26, 0.3, u))), c.clone().add(V3(0.02, 0, 0)), 40); },
      hud(t) {} },
    // 10 — LES OISEAUX : 400 À 500 MILLIONS DE TONNES D'INSECTES PAR AN
    { name: 'oiseaux', start: T.ensuite, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('dusk', { exp: 1.0 }); setNear(0.05, 9000); BIRDS.visible = true;
        const u = easeIO(k); look(W(lerp(-6, 2, u), gy(0, -300) + 3, -300), W(lerp(-30, 25, u), gy(0, -300) + lerp(26, 30, u), -420), 50);
        birdsAt(W(-75, gy(0, -300) + 28, -440), V3(1, 0.06, 0.1), lt, 2.6, 10); sunGlow(ENV.uL.value, 0.9); },
      hud(t) { label(540, 470, '400 à 500 millions de tonnes / an', ease((t - T.n400 + 0.1) / 0.4) * 0.92, 30, '#ffe1a0'); } },
    // 11 — LEUR GARDE-MANGER EST VIDE : un nid vide sur une branche
    { name: 'nid', start: T.leur, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('dusk', { exp: 1.05 }); setNear(0.01, 9000); fogDof(4, 200); BIRDS.visible = true; NEST.visible = true;
        const n = NP.clone().add(FO).add(V3(0, 0.05, 0)); const u = easeIO(k); look(n.clone().add(V3(lerp(0.5, 0.36, u), lerp(0.34, 0.3, u), lerp(0.32, 0.4, u))), n.clone().add(V3(0, -0.01, 0)), 42);
        birdsAt(W(-60, gy(0, -60) + 22, -70), V3(1, 0.05, 0.2), lt + 3, 1.6, 10); },
      hud(t) {} },
    // 12 — LES DÉCHETS S'ACCUMULENT : feuilles mortes et bois mort, en accéléré
    { name: 'litiere', start: T.puis, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('day', { exp: 0.95 }); setNear(0.02, 9000); fogDof(6, 300); LITTER.visible = true;
        const sa = lerp(-0.8, 0.9, k); setEnv({ L: V3(Math.sin(sa), 0.55, -Math.cos(sa) * 0.6), LC: [1.45, 1.3, 1.1], amb: [0.2, 0.24, 0.3], fog: [0.5, 0.56, 0.6], fogD: [6, 300], key: 1.7, hemi: 0.8 });
        leafI.count = Math.floor(lerp(500, NL, smooth(T.puis + 0.2, T.bouses + 0.4, t))); fallLeaves(t * 2.5);
        const c = LP.clone().add(FO); const u = easeIO(k); look(c.clone().add(V3(lerp(1.4, 1.0, u), lerp(1.15, 0.85, u), lerp(2.3, 2.0, u))), c.clone().add(V3(0, 0.05, -0.2)), 44); },
      hud(t) {} },
    // 13 — EN AUSTRALIE : pâturage, vaches, bouses que les bousiers locaux n'arrivent pas à recycler
    { name: 'australie', start: T.enA, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('PAS'); ENV.uT.value = t; pasLook(); setNear(0.05, 9000); PATS.count = 700;
        COWS.forEach((c, i) => { c.userData.head.rotation.x = Math.sin(t * 0.8 + i) * 0.08; });
        const c0 = C0.position.clone().add(PAO); const sd = V3(0, 0, 1).applyAxisAngle(V3(0, 1, 0), C0.rotation.y); const u = easeIO(k); const cp = c0.clone().addScaledVector(sd, lerp(16, 14, u)).add(V3(lerp(-4, -2, u), 0, 0)); cp.y = pasH(cp.x - PAO.x, cp.z - PAO.z) + PAO.y + 1.1;
        look(cp, c0.clone().add(V3(lerp(-3, -1.5, u), 0.9, -4)), 46); },
      hud(t) { label(540, 470, 'Australie', ease((t - T.australie) / 0.4) * 0.9 * (1 - ease((t - T.australie - 2.2) / 0.4)), 30, '#ffffff'); } },
    // 14 — UNE VACHE : 10 À 12 BOUSES PAR JOUR (accéléré), puis les champs étouffent (grue)
    { name: 'vache', start: T.une, filter: dipIn(0.35),
      update(t, lt, k) { show('PAS'); ENV.uT.value = t; const day = clamp((t - T.une) / (T.les2 - T.une)); const az = lerp(-1.2, 1.4, day); pasLook({ sun: V3(Math.sin(az) * 0.7, 0.62 - 0.12 * Math.abs(day - 0.5), -Math.cos(az) * 0.7) });
        setNear(0.05, 9000); const n12 = Math.floor(12.99 * smooth(T.une + 0.4, T.jour + 0.2, t)); const cr = easeIO(clamp((t - T.les2 + 0.1) / (T.etB - T.les2 + 0.1)));
        PATS.count = cr > 0.01 ? Math.floor(lerp(700, NPAT, cr)) : n12; pasMat.uniforms.uSmother.value = cr;
        const c0 = C0.position.clone().add(PAO); C0.userData.head.rotation.x = Math.sin(t * 2) * 0.05;
        const sd = V3(0, 0, 1).applyAxisAngle(V3(0, 1, 0), C0.rotation.y); const p0 = c0.clone().addScaledVector(sd, lerp(8.5, 7.5, day)).add(V3(lerp(-1.6, -0.8, day), 1.4, 0)); const p1 = c0.clone().add(V3(-8, 24, 16)); look(p0.clone().lerp(p1, cr), c0.clone().add(V3(0, 0.6, 0)).lerp(c0.clone().add(V3(0, 0, -14)), cr), lerp(46, 50, cr)); },
      hud(t) { const n = Math.floor(12.99 * smooth(T.une + 0.4, T.jour + 0.2, t)); label(540, 470, `${n} bouse${n > 1 ? 's' : ''} · 1 journée`, ease((t - T.une - 0.4) / 0.3) * 0.9 * (1 - ease((t - T.les2) / 0.3)), 30, '#ffe1a0'); } },
    // 15 — IMPORTER DES BOUSIERS : macro d'un bousier qui roule sa boule
    { name: 'bousier', start: T.etB, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('PAS'); ENV.uT.value = t; pasLook({ sun: V3(0.6, 0.55, -0.55), fogD: [0.25, 12], exp: 1.0 }); setNear(0.002, 1500); fogDof(0.35, 9); PATS.count = 700; PASGRASS.visible = false;
        const dist = lt * 0.03; beetAt(t, dist); const b = BALL.position.clone().add(PAO); const d = V3(1, 0, 0.2).normalize(); const side = V3(-d.z, 0, d.x);
        look(b.clone().addScaledVector(side, lerp(0.17, 0.15, k)).addScaledVector(d, lerp(-0.09, -0.02, k)).add(V3(0, 0.045, 0)), b.clone().addScaledVector(d, -0.022).add(V3(0, 0.008, 0)), 40); },
      hud(t) { tagP(BEETLE.position.clone().add(PAO).add(V3(0, 0.02, 0)), 'bousier', ease((t - T.bousiers2 + 0.2) / 0.35) * 0.9, -150, 28, '#ffe1a0'); } },
    // 16 — DES ÉCOSYSTÈMES ENTIERS POURRAIENT S'EFFONDRER : la prairie et la forêt brunissent
    { name: 'effondrement', start: T.sans2, filter: dipIn(0.4),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; const d = smooth(T.sans2 + 0.3, T.effondrer + 0.6, t); meadowLook('day', { dead: d, wilt: d, exp: lerp(0.95, 0.85, d) }); setNear(0.05, 9000);
        setEnv({ L: V3(0.45, 0.55, -0.6), LC: [lerp(1.5, 0.75, d), lerp(1.42, 0.62, d), lerp(1.28, 0.48, d)], amb: [lerp(0.27, 0.2, d), lerp(0.33, 0.18, d), lerp(0.42, 0.15, d)], fog: [lerp(0.62, 0.5, d), lerp(0.72, 0.43, d), lerp(0.86, 0.34, d)], fogD: [60, lerp(1300, 700, d)], key: 1.7, hemi: 0.85 });
        setSky({ day: lerp(1, 0.6, d), warm: lerp(0.05, 0.6, d), haze: [lerp(0.62, 0.55, d), lerp(0.74, 0.45, d), lerp(0.9, 0.33, d)] });
        const u = easeIO(k); look(W(lerp(-20, 15, u), gy(0, -250) + lerp(9, 13, u), -250), W(lerp(-10, 10, u), gy(0, -380) + 10, -420), 48);
        ashFall(t, 300, 25, 0.25, 0.04, _c2.setRGB(0.3, 0.24, 0.16), 0.35 * d, 0.3); },
      hud(t) {} },
    // 17 — LE BLÉ, LE RIZ, LE MAÏS : POLLINISÉS PAR LE VENT — des vagues de vent sur un champ de blé
    { name: 'ble', start: T.petit, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('WH'); ENV.uT.value = t; whLook(); setNear(0.02, 9000); windU.uGust.value = 0.8 + 0.4 * smooth(T.ble, T.vent, t);
        const u = easeIO(k); look(WHO.clone().add(V3(lerp(-0.6, 0.7, u), whH(0, 8) + lerp(1.3, 1.45, u), lerp(8.6, 7.8, u))), WHO.clone().add(V3(lerp(-3, 3, u), whH(0, -10) + 0.7, -12)), 46);
        for (let i = 0; i < 700; i++) { const ph = (rand(i * 1.3) + t * 0.12) % 1; const p = WHO.clone().add(V3(-6 + ph * 12 + (rand(i * 2.1) - 0.5) * 3, whH(0, 0) + 0.9 + rand(i * 3.3) * 1.2 + Math.sin(t * 2 + i) * 0.1, 7 - rand(i * 4.7) * 14));
          E.dot(p, 0.0016, new THREE.Color(1, 0.85, 0.5).multiplyScalar(0.55 * Math.sin(ph * 3.14))); }
        sunGlow(ENV.uL.value, 0.55); },
      hud(t) {} },
    // 18 — TON ASSIETTE SERAIT BIEN TRISTE : riz blanc et une tranche de pain
    { name: 'assiette', start: T.tu, filter: dipIn(0.35),
      update(t, lt, k) { show('MKT'); chocLook(0.85); setNear(0.01, 200); CHOC.visible = true; BAR.visible = false; PLATE.visible = true; BEANS.forEach(b => b.visible = false);
        const c = CHO().add(PLATE.position).add(V3(0, 0.03, 0)); const u = easeIO(k); look(c.clone().add(V3(lerp(0.12, 0.05, u), lerp(0.4, 0.34, u), lerp(0.36, 0.3, u))), c.clone().add(V3(0, -0.01, 0)), 42); },
      hud(t) {} },
    // 19 — CE N'EST PAS QU'UNE QUESTION : prairie de nuit, les lucioles s'éteignent
    { name: 'nuit', start: T.etV, filter: dipIn(0.4),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('night', { exp: 1.25 }); setNear(0.02, 9000); fogDof(3, 160);
        const u = easeIO(k); look(W(lerp(0.6, 0.2, u), gy(0, 3) + 0.55, lerp(3.2, 2.8, u)), W(lerp(-0.3, -0.6, u), gy(0, -3) + 0.6, -3), 46);
        fireflies(t, W(0, gy(0, -1), -1), 170, 1 - smooth(T.question - 0.3, T.question + 0.6, t)); },
      hud(t) {} },
    // 20 — EN ALLEMAGNE, −75 % D'INSECTES VOLANTS EN 27 ANS : l'essaim du soir se clairsème
    { name: 'declin', start: T.enG, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('dusk', { exp: 1.0 }); setNear(0.02, 9000); fogDof(5, 400);
        const u = easeIO(k); look(W(lerp(-1.6, 0.6, u), gy(0, 2) + 1.0, 2.5), W(lerp(-0.8, 0.4, u), gy(0, -3) + 1.1, -3.5), 46);
        const m = 1 - 0.76 * smooth(T.n75 - 1.0, T.n27 + 0.3, t);
        specks(t * 0.6, W(0, gy(0, -2) + 1.3, -2.2), 6, 1.6, 4, Math.floor(700 * m), 0.85, 11, 0.006, [0.04, 0.03, 0.025]);
        glints(t, W(0, gy(0, -2) + 1.2, -2.5), 6, 1.6, 4, Math.floor(700 * m), 0.9, 12, 0.0025, [1, 0.75, 0.45]); sunGlow(ENV.uL.value, 0.9); },
      hud(t) { label(540, 440, '63 réserves naturelles · Allemagne', ease((t - T.allemagne) / 0.4) * 0.88, 28, '#ffffff');
        const y = Math.round(lerp(1989, 2016, smooth(T.n75 - 1.0, T.n27 + 0.3, t))); label(540, 500, `${y}   ·   ${Math.round(-76 * smooth(T.n75 - 1.0, T.n27 + 0.3, t))} %`, ease((t - T.n63) / 0.4) * 0.92, 30, '#ffe1a0'); } },
    // 21 — LAISSE-LA BOSSER : une abeille sur la marguerite, puis elle s'envole
    { name: 'abeille', start: T.alors, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('golden'); fogDof(1.2, 70); setNear(0.003, 3000);
        const u = easeIO(k); look(W(HD.x + lerp(-0.06, -0.075, u), HD.y + lerp(0.035, 0.04, u), HD.z + lerp(0.075, 0.07, u)), W(HD.x, HD.y + 0.005, HD.z), 40);
        for (let i = 1; i < BEES.length; i++) beePose(i, t);
        const b = beePose(0, t); const f = smooth(T.bosser - 0.1, T.bosser + 1.2, t); if (f > 0) { b.position.add(V3(f * 0.05, f * f * 0.09, f * 0.06)); b.lookAt(b.position.clone().add(V3(0.7, 0.35, 0.6))); beeWings(b, true, t, 0); }
        glints(t, W(HD.x, HD.y + 0.2, HD.z - 0.8), 2, 0.6, 1.5, 300, 0.8, 13); sunGlow(ENV.uL.value, 0.7); },
      hud(t) {} },
    // 22 — FIN : la prairie revit, les abeilles volent, la caméra s'élève vers le soleil
    { name: 'fin', start: T.etT, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; meadowLook('golden'); setNear(0.02, 9000);
        const u = easeIO(k); look(W(lerp(0.8, 1.2, u), gy(0, 3) + lerp(0.9, 3.6, u), lerp(3.4, 6.5, u)), W(lerp(-0.4, -0.6, u), gy(0, -4) + lerp(0.4, 1.8, u), -5), 46);
        BEES.forEach((b, i) => beePose(i, t)); BUTTER.forEach((b, i) => { b.visible = true; butterAt(b, W(-1 + lt * 0.25 + i * 0.7, gy(0, 0) + 0.6 + 0.12 * Math.sin(t * 2 + i), 0.5 - i * 0.9), V3(1, 0.1, 0.2), t, i); });
        glints(t, W(0, gy(0, -1) + 0.8, -1), 6, 1.4, 6, 1200, 0.9, 14, 0.002); sunGlow(ENV.uL.value, 0.9); },
      hud(t) { fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.32; E.bloom.radius = 0.5; scene.fog = null; smReset();
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); L.rim.intensity = 0; scene.background.setRGB(0, 0, 0); starGrp.quaternion.identity();
    hideInsects(); BIRDS.visible = false; fUni.uWind.value = 0; fUni.uDead.value = 0; fUni.uSnow.value = 0; flowUni.uWilt.value = 0; farmUni.uHi.value = 0; pasMat.uniforms.uSmother.value = 0;
    BAR.visible = true; PLATE.visible = true; CHOC.visible = true; NEST.visible = false; LITTER.visible = false; PASGRASS.visible = true; BEANS.forEach(b => b.visible = true); leafI.count = NL; CRATES.forEach(C => { C.card.visible = false; });
    u(t, lt, k); followSky(); smFlush(); }; });
  const sfx = [
    { t: 0.1, type: 'rise' }, { t: T.milliards, type: 'pop' }, { t: T.effacent - 0.7, type: 'rise' }, { t: T.effacent, type: 'boom' }, { t: T.moustiques, type: 'pop' },
    { t: T.quatre, type: 'ding' }, { t: T.prix, type: 'pop' }, { t: T.moucherons, type: 'pop' }, { t: T.sans + 0.2, type: 'boom' }, { t: T.n400, type: 'pop' },
    { t: T.dix, type: 'pop' }, { t: T.etouffaient - 0.6, type: 'rise' }, { t: T.etouffaient, type: 'boom' }, { t: T.effondrer, type: 'boom' },
    { t: T.ble, type: 'ding' }, { t: T.n75 - 0.6, type: 'rise' }, { t: T.n75, type: 'boom' }, { t: T.bosser, type: 'ding' },
  ];
  return { shots, sfx };
}
