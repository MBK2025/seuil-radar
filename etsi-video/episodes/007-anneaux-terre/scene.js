// Épisode 007 – Et si la Terre avait des anneaux comme Saturne ? Style classic photoréaliste (base : bibliothèque des épisodes 003 à 006 + anneaux, Saturne, géantes gazeuses, astéroïde).
export async function build(E) {
  const { THREE, V3, clamp, ease, easeIO, lerp, rand } = E;
  const scene = E.scene, cam = E.camera;
  E.mood('space'); E.camera.far = 3000; E.camera.updateProjectionMatrix();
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
  // ======================= ANNEAUX : densité radiale (r en rayons planétaires) + ombre de l'anneau =======================
  // kind 0 = Terre (poussière et roche), 1 = Saturne (glace : anneaux C, B, division de Cassini, A, Encke, F), 2 = Jupiter, 3 = Uranus, 4 = Neptune
  const RINGF = `
    uniform vec3 uRC; uniform vec3 uRN; uniform float uRS; uniform float uROp; uniform float uRK; uniform float uFray;
    float ringD(float r, float kind){
      if (kind < 0.5) {
        float d = smoothstep(1.55, 1.63, r) * (1.0 - smoothstep(2.62, 2.72, r));
        float b = 0.5 + 0.5 * noise(vec3(r * 34.0, 0.5, 0.5)); b *= 0.7 + 0.3 * noise(vec3(r * 150.0, 1.5, 0.5));
        d *= b * mix(0.3, 1.0, smoothstep(1.6, 2.0, r));
        d *= 1.0 - 0.92 * smoothstep(2.12, 2.14, r) * (1.0 - smoothstep(2.21, 2.23, r));
        return clamp(d * 1.15, 0.0, 1.0); }
      else if (kind < 1.5) {
        float c = smoothstep(1.23, 1.25, r) * (1.0 - smoothstep(1.52, 1.53, r)) * (0.10 + 0.10 * noise(vec3(r * 80.0, 0.5, 0.5)));
        float B = smoothstep(1.525, 1.535, r) * (1.0 - smoothstep(1.94, 1.95, r)) * (0.72 + 0.28 * noise(vec3(r * 60.0, 2.5, 0.5))) * (0.82 + 0.18 * noise(vec3(r * 300.0, 1.0, 1.0)));
        float cas = smoothstep(1.95, 1.99, r) * (1.0 - smoothstep(2.0, 2.025, r)) * 0.05;
        float A = smoothstep(2.025, 2.035, r) * (1.0 - smoothstep(2.262, 2.27, r)) * (0.5 + 0.15 * noise(vec3(r * 90.0, 3.5, 0.5)));
        A *= 1.0 - smoothstep(2.206, 2.21, r) * (1.0 - smoothstep(2.218, 2.222, r));
        float F = exp(-pow((r - 2.326) / 0.004, 2.0)) * 0.45;
        return clamp(c + B + cas + A + F, 0.0, 1.0); }
      else if (kind < 2.5) { return smoothstep(1.4, 1.72, r) * (1.0 - smoothstep(1.78, 1.81, r)) * 0.2 + exp(-pow((r - 1.74) / 0.02, 2.0)) * 0.15; }
      else if (kind < 3.5) { float d = exp(-pow((r - 1.64) / 0.004, 2.0)) + exp(-pow((r - 1.67) / 0.003, 2.0)) + exp(-pow((r - 1.73) / 0.003, 2.0)) + exp(-pow((r - 1.84) / 0.003, 2.0)) + exp(-pow((r - 2.0) / 0.008, 2.0)) * 1.2;
        return clamp(d * 0.55, 0.0, 1.0); }
      else { return clamp(exp(-pow((r - 2.15) / 0.01, 2.0)) * 0.3 + exp(-pow((r - 2.54) / 0.012, 2.0)) * 0.4 + smoothstep(1.7, 2.0, r) * (1.0 - smoothstep(2.4, 2.5, r)) * 0.04, 0.0, 1.0); }
    }
    float ringShadow(vec3 wp, vec3 L){ if (uROp < 0.001) return 1.0; vec3 p = wp - uRC; float dn = dot(L, uRN); if (abs(dn) < 1e-4) return 1.0;
      float s = -dot(p, uRN) / dn; if (s <= 0.0) return 1.0; vec3 q = p + s * L; return 1.0 - uROp * ringD(length(q) / uRS, uRK) * 0.9; }`;
  const RSH = { uRC: { value: V3(0, 0, 0) }, uRN: { value: V3(0, 1, 0) }, uRS: { value: 10 }, uROp: { value: 0 }, uRK: { value: 0 }, uFray: { value: 0 } };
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

  // ======================= matériaux « glace », « neige », « roche », « eau » =======================
  // glace massive (falaise, icebergs, blocs) : strates bleues, neige sur le dessus, diffusion sous-surface, partie mouillée
  const iceMat = (sc = 1, bump = 0.6) => new THREE.ShaderMaterial({ uniforms: { ...ENV, uSc: { value: sc }, uBump: { value: bump }, uWL: { value: 0 }, uTop: { value: 1e9 } }, vertexShader: VS, side: THREE.DoubleSide,
    fragmentShader: NOISE + ENVG + `uniform float uSc; uniform float uBump; uniform float uWL; uniform float uTop;
      void main(){ vec3 N = normalize(vN); vec3 w = vW * uSc; vec3 V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N;
        float strata = fbm(vec3(w.x * 0.03, w.y * 0.5, w.z * 0.03)); float det = fbm(w * 0.35); float fine = noise(w * 2.5);
        float streak = fbm(vec3(w.x * 0.6, w.y * 0.05, w.z * 0.6));
        vec3 snow = vec3(0.80, 0.85, 0.91) * (0.92 + 0.1 * det);
        vec3 blue = mix(vec3(0.24, 0.38, 0.47), vec3(0.62, 0.71, 0.78), smoothstep(0.15, 0.85, strata)) * (0.75 + 0.35 * det) * (0.78 + 0.4 * streak);
        blue = mix(blue, vec3(0.70, 0.74, 0.78), smoothstep(0.6, 0.75, strata) * 0.35);
        float top = smoothstep(0.55, 0.85, N.y) + smoothstep(uTop - 1.5, uTop, vW.y) * 0.7;
        vec3 col = mix(blue, snow, clamp(top, 0.0, 1.0));
        vec3 Nb = bumpN(vW, N, det * 0.7 + streak * 1.4 + fine * 0.08, uBump);
        float ndl = max(dot(Nb, uL), 0.0); float wrap = clamp((dot(Nb, uL) + 0.5) / 1.5, 0.0, 1.0);
        vec3 c = col * (uAmb * 1.1 + uLC * ndl * 0.85) + vec3(0.03, 0.12, 0.18) * wrap * 0.35 * (1.0 - clamp(top, 0.0, 1.0));
        vec3 H = normalize(uL + V); float wet = 1.0 - smoothstep(0.0, 2.5, vW.y - uWL);
        c += uLC * pow(max(dot(Nb, H), 0.0), mix(40.0, 160.0, wet)) * mix(0.12, 0.6, wet);
        c *= mix(1.0, 0.55, wet);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  // surface de neige (plateau) : sastrugi, ombres bleutées, mares de fonte ; découpe (falaise ou bloc en coupe)
  const snowMat = (sc = 1) => new THREE.ShaderMaterial({ uniforms: { ...ENV, uSc: { value: sc }, uMelt: { value: 0 }, uCut: { value: 0 }, uCX: { value: 30 }, uCZ: { value: 30 }, uH: { value: 0 } },
    vertexShader: `uniform float uH; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); w.y += uH; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG + `uniform float uSc; uniform float uMelt; uniform float uCut; uniform float uCX; uniform float uCZ;
      float edgeZ(float x){ return 4.0 * sin(x * 0.031) + 2.5 * sin(x * 0.087 + 1.3) + 1.2 * sin(x * 0.21 + 0.4); }
      void main(){ if (uCut > 0.5 && uCut < 1.5 && vW.z > edgeZ(vW.x)) discard; if (uCut > 1.5 && (vW.x > uCX || vW.z > uCZ)) discard;
        vec3 w = vW * uSc; vec3 N = normalize(vN);
        float big = fbm(vec3(w.xz * 0.004, 1.0)); float det = fbm(vec3(w.xz * 0.06, 2.0)); float fine = noise(vec3(w.xz * 0.9, 3.0));
        vec2 wd = normalize(vec2(0.8, 0.35)); float sas = sin(dot(w.xz, wd) * 0.35 + fbm(vec3(w.xz * 0.02, 5.0)) * 9.0); sas = smoothstep(-0.2, 1.0, sas);
        float hgt = sas * 0.12 * smoothstep(0.35, 0.7, fbm(vec3(w.xz * 0.008, 9.0))) + det * 0.9 + fine * 0.06 + big * 2.0;
        vec3 Nb = bumpN(vW, N, hgt, 0.4);
        vec3 col = vec3(0.84, 0.88, 0.93) * (0.9 + 0.12 * det);
        float ndl = dot(Nb, uL); float lit = clamp(ndl, 0.0, 1.0);
        vec3 c = col * (uAmb * 1.15 + uLC * lit * 0.85);
        c = mix(c, c * vec3(0.84, 0.9, 1.0), (1.0 - lit) * 0.35);
        vec3 V = normalize(cameraPosition - vW); vec3 H = normalize(uL + V);
        c += uLC * pow(max(dot(Nb, H), 0.0), 220.0) * step(0.985, fine) * 1.5;
        float pond = smoothstep(0.66 - uMelt * 0.22, 0.68 - uMelt * 0.22, fbm(vec3(w.xz * 0.012, 7.0)) + det * 0.05) * step(0.001, uMelt);
        vec3 pc = mix(vec3(0.02, 0.22, 0.34), vec3(0.08, 0.42, 0.55), det); float fr = 0.03 + 0.97 * pow(1.0 - max(V.y, 0.0), 5.0);
        pc = mix(pc, uFog * 1.1, fr * 0.7) + uLC * pow(max(dot(reflect(-V, vec3(0, 1, 0)), uL), 0.0), 300.0) * 2.0;
        c = mix(c, pc, pond);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  // roche : strates, éboulis, neige au-dessus d'une altitude ; glacier de vallée (MTN)
  const rockMat = (sc = 1) => new THREE.ShaderMaterial({ uniforms: { ...ENV, uSc: { value: sc }, uSnowH: { value: 1e9 }, uWet: { value: 0 }, uDark: { value: 1 } }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uSc; uniform float uSnowH; uniform float uWet; uniform float uDark;
      void main(){ vec3 w = vW * uSc; vec3 N = normalize(vN);
        float big = fbm(w * 0.01); float det = fbm(w * 0.12); float fine = noise(w * 0.9); float str = fbm(vec3(w.x * 0.02, w.y * 0.35, w.z * 0.02));
        vec3 rock = mix(vec3(0.075, 0.075, 0.075), vec3(0.25, 0.235, 0.215), big) * (0.62 + 0.6 * det);
        rock = mix(rock, rock * vec3(1.15, 0.98, 0.82), smoothstep(0.45, 0.7, str) * 0.6);
        float slope = 1.0 - N.y;
        vec3 scree = vec3(0.19, 0.19, 0.2) * (0.7 + 0.5 * fine);
        vec3 col = mix(scree, rock, smoothstep(0.15, 0.35, slope));
        float snow = smoothstep(uSnowH - 4.0, uSnowH + 4.0, vW.y + (det - 0.5) * 18.0) * smoothstep(0.62, 0.32, slope + (fine - 0.5) * 0.2);
        col = mix(col, vec3(0.82, 0.86, 0.92) * (0.9 + 0.1 * det), snow);
        col = mix(col, col * 0.55, uWet);
        vec3 Nb = bumpN(vW, N, det * 1.5 + fine * 0.25 + str * 0.6, 0.7);
        float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 0.9 + uLC * ndl);
        vec3 V = normalize(cameraPosition - vW); c += uLC * pow(max(dot(Nb, normalize(uL + V)), 0.0), 60.0) * 0.15 * (uWet + snow * 0.3);
        c *= uDark;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  // océan : vagues multi-échelles, Fresnel, reflet du soleil, turbidité
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { ...ENV, uTop: { value: new THREE.Color(0.10, 0.22, 0.42) }, uHor: { value: new THREE.Color(0.55, 0.62, 0.70) }, uDeep: { value: new THREE.Color(0.004, 0.022, 0.032) },
      uSharp: { value: 300 }, uGlit: { value: 1 }, uMurk: { value: 0 }, uScale: { value: 1 }, uFreeze: { value: 0 } },
    vertexShader: VS, transparent: true, depthWrite: true,
    fragmentShader: NOISE + ENVG + `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uDeep; uniform float uSharp; uniform float uGlit; uniform float uMurk; uniform float uScale; uniform float uFreeze;
      void main(){ vec2 p = vW.xz * uScale; float t = uT; float dd = length(cameraPosition - vW); float att = 1.0 / (1.0 + dd * 0.006 * uScale);
        vec2 g = vec2(0.0);
        g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 0.22 + t * 1.1) * 0.10;
        g += vec2(-0.3, 0.95) * cos(dot(p, vec2(-0.3, 0.95)) * 0.41 + t * 1.5) * 0.07;
        g += vec2(0.95, -0.2) * cos(dot(p, vec2(0.95, -0.2)) * 0.9 + t * 2.2) * 0.05;
        g += vec2(0.2, 0.98) * cos(dot(p, vec2(0.2, 0.98)) * 1.9 + t * 3.0) * 0.035;
        float n1 = noise(vec3(p * 1.3, t * 0.5)), n2 = noise(vec3(p * 1.3 + 3.3, t * 0.5));
        g += (vec2(n1, n2) - 0.5) * 0.16; g *= att * 1.5;
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vW); vec3 R = reflect(-V, N); R.y = abs(R.y);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 skyc = mix(uHor, uTop, smoothstep(0.0, 0.45, R.y));
        float sp = pow(max(dot(R, uL), 0.0), uSharp);
        vec3 deep = mix(uDeep, vec3(0.03, 0.07, 0.06), uMurk);
        vec3 c = mix(deep + uLC * 0.015 * max(uL.y, 0.0), skyc, fr) + uLC * sp * 3.5 * uGlit;
        float foam = smoothstep(0.78, 0.92, noise(vec3(p * 0.35, t * 0.3)) * fbm3(vec3(p * 2.0, t))) * 0.12;
        c += vec3(0.8) * foam * (0.4 + 0.6 * max(uL.y, 0.1));
        float fzm = fbm(vec3(vW.xz * 0.012, 3.0)); float fz = smoothstep(0.0, 0.06, uFreeze * 1.25 - fzm * 0.9 - 0.08 + fbm3(vec3(vW.xz * 0.2, 1.0)) * 0.04);
        if (fz > 0.001) { float d1 = fbm(vec3(vW.xz * 0.08, 5.0)), d2 = noise(vec3(vW.xz * 1.5, 2.0));
          float crack = smoothstep(0.035, 0.0, abs(fbm3(vec3(vW.xz * 0.03, 7.0)) - 0.5)) * 0.8; float snw = smoothstep(0.45, 0.75, fbm(vec3(vW.xz * 0.04, 9.0)));
          vec3 ic = mix(vec3(0.10, 0.17, 0.22), vec3(0.32, 0.40, 0.46), d1) * (0.85 + 0.25 * d2); ic = mix(ic, vec3(0.72, 0.76, 0.82) * (0.9 + 0.1 * d2), snw * fz);
          ic = mix(ic, vec3(0.05, 0.09, 0.12), crack * (1.0 - snw)); vec3 Nf = bumpN(vW, vec3(0.0, 1.0, 0.0), d1 * 0.6 + snw * 0.5 + d2 * 0.04, 0.5);
          vec3 icl = ic * (uAmb * 1.2 + uLC * max(dot(Nf, uL), 0.0) * 0.9) + uLC * pow(max(dot(reflect(-V, Nf), uL), 0.0), 60.0) * 0.25 * (1.0 - snw);
          c = mix(c, icl, fz); }
        gl_FragColor = vec4(fogit(c), mix(mix(0.97, 0.9, uMurk), 1.0, fz)); }` });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000, 1, 1).rotateX(-Math.PI / 2), waterMat); scene.add(water);

  // ======================= TERRE (vue de l'espace) =======================
  const R = 10;
  const SUN_DIR = V3(1, 0.15, 0.55).normalize();
  const GDIR = V3(-0.42, 0.82, 0.4).normalize();
  const earthMat = new THREE.ShaderMaterial({
    uniforms: { ...RSH, uSun: { value: SUN_DIR.clone() }, uSea: { value: 0 }, uIceN: { value: 1 }, uIceS: { value: 1 }, uG: { value: GDIR.clone() }, uCity: { value: 1 }, uDim: { value: 1 }, uAmbE: { value: 0 }, uFreeze: { value: 0 }, uShift: { value: 0 } },
    vertexShader: VS,
    fragmentShader: NOISE + RINGF + `uniform float uShift; uniform vec3 uSun; uniform float uSea; uniform float uIceN; uniform float uIceS; uniform vec3 uG; uniform float uCity; uniform float uDim; uniform float uAmbE; uniform float uFreeze; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP);
        float h = fbm(p * 2.1 + vec3(3.1, 1.7, 0.4) + (fbm(p * 4.0 + 2.0) - 0.5) * 0.9); float det = fbm(p * 11.0); float lat = abs(p.y);
        float ant = smoothstep(-0.70, -0.80, p.y + (det - 0.5) * 0.12); h = mix(h, max(h, 0.6), ant);
        float gd = dot(p, normalize(uG)) + (det - 0.5) * 0.06; float gre = smoothstep(0.935, 0.952, gd + (fbm(p * 6.0) - 0.5) * 0.05); h = mix(h, max(h, 0.6), gre);
        h = mix(h, min(h, 0.45), smoothstep(0.80, 0.86, p.y) * (1.0 - gre));
        float seaL = uSea + uShift * (1.45 * p.y * p.y - 0.36 + (fbm(p * 3.0 + 9.0) - 0.5) * 0.08);
        float land0 = smoothstep(0.525 + uSea, 0.545 + uSea, h + det * 0.03);
        float land = smoothstep(0.525 + seaL, 0.545 + seaL, h + det * 0.03);
        float shallow = smoothstep(0.38 + seaL - uSea, 0.53 + seaL, h);
        vec3 ocean = mix(vec3(0.003, 0.014, 0.045), vec3(0.008, 0.05, 0.10), shallow);
        ocean = mix(ocean, vec3(0.02, 0.11, 0.15), smoothstep(0.50, 0.53 + uSea, h) * (1.0 - land) * step(0.001, uSea) * 0.8);
        vec3 green = mix(vec3(0.03, 0.08, 0.02), vec3(0.07, 0.11, 0.035), det);
        vec3 desert = mix(vec3(0.36, 0.25, 0.13), vec3(0.50, 0.38, 0.22), det);
        float dry = smoothstep(0.48, 0.66, fbm(p * 2.6 + 7.0)) * (1.0 - smoothstep(0.35, 0.6, lat));
        vec3 lc = mix(green, desert, dry); lc = mix(lc, vec3(0.16, 0.14, 0.11), smoothstep(0.62, 0.74, h + det * 0.1));
        vec3 bare = mix(vec3(0.10, 0.09, 0.08), vec3(0.22, 0.19, 0.16), det);
        lc = mix(lc, bare, max(ant, gre));
        vec3 bed = mix(vec3(0.13, 0.10, 0.07), vec3(0.27, 0.21, 0.14), smoothstep(0.3, 0.7, fbm(p * 7.0 + 3.0))) * (0.8 + 0.3 * det); bed = mix(bed, vec3(0.48, 0.45, 0.4), smoothstep(0.62, 0.8, fbm(p * 14.0)) * 0.3);
        lc = mix(lc, bed, (1.0 - land0) * land);
        float iceA = ant * smoothstep(mix(1.2, 0.76, uIceS), mix(1.2, 0.76, uIceS) + 0.03, -p.y + (det - 0.5) * 0.1);
        float iceG = gre * smoothstep(mix(1.05, 0.94, uIceN), mix(1.05, 0.94, uIceN) + 0.01, gd);
        float seaIce = (1.0 - land) * smoothstep(mix(1.2, 0.955, uIceN), mix(1.2, 0.955, uIceN) + 0.02, p.y + (det - 0.5) * 0.08 + (fbm(p * 5.0) - 0.5) * 0.06);
        float ice = max(max(iceA, iceG), seaIce) * (1.0 - smoothstep(0.2, 0.8, uShift) * (1.0 - land));
        vec3 col = mix(ocean, lc, land); col = mix(col, vec3(0.60, 0.64, 0.70) * (0.92 + 0.1 * det), ice);
        float fz = uFreeze * smoothstep(0.0, 0.15, uFreeze * 1.3 - fbm(p * 3.0 + 4.0) * 0.6 - 0.1 + abs(p.y) * 0.4); col = mix(col, mix(vec3(0.62, 0.68, 0.76), vec3(0.85, 0.88, 0.93), det) * (1.0 - land * 0.15), clamp(fz, 0.0, 1.0)); ice = max(ice, fz);
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, land * (h + det * 0.4) * (1.0 - ice * 0.7), 0.35);
        vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(Nb, L), ndl0 = dot(N, L);
        float rsh = ringShadow(vW, normalize(uSun)); float diff = clamp(ndl, 0.0, 1.0) * smoothstep(-0.08, 0.12, ndl0) * rsh;
        vec3 c = col * diff * 2.2 * uDim + col * uAmbE;
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 260.0) * (1.0 - land) * (1.0 - ice) + pow(max(dot(N, normalize(L + V)), 0.0), 30.0) * (1.0 - land) * 0.04;
        c += vec3(1.0, 0.92, 0.8) * spec * rsh * 0.45 * smoothstep(0.0, 0.2, ndl0) * uDim;
        float term = smoothstep(-0.1, 0.05, ndl0) * (1.0 - smoothstep(0.05, 0.3, ndl0)); c += vec3(0.20, 0.07, 0.02) * term * 0.08 * uDim;
        float night = mix(1.0, 1.0 - smoothstep(-0.12, 0.04, ndl0), uDim);
        float city = step(0.7, noise(p * 90.0)) * smoothstep(0.45, 0.7, fbm(p * 8.0 + 2.0)) * land * (1.0 - ice) * (1.0 - dry * 0.7) * (1.0 - max(ant, gre));
        c += vec3(1.0, 0.62, 0.25) * city * night * 0.9 * uCity * (1.0 - clamp(fz, 0.0, 1.0));
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0); c += vec3(0.25, 0.5, 1.0) * fr * smoothstep(-0.2, 0.4, ndl0) * 0.9 * uDim + vec3(0.25, 0.4, 0.7) * fr * uAmbE * 1.5;
        gl_FragColor = vec4(c, 1.0); }` });
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: { ...RSH, uSun: { value: SUN_DIR.clone() }, uT: { value: 0 }, uDim: { value: 1 } }, vertexShader: VS, transparent: true, depthWrite: false,
    fragmentShader: NOISE + RINGF + `uniform vec3 uSun; uniform float uT; uniform float uDim; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 q = p * 3.2 + vec3(uT * 0.01, 0.0, 0.0);
        float w = fbm(q + fbm(q * 1.5) * 1.4); float a = smoothstep(0.52, 0.76, w) * (0.75 + 0.25 * fbm(p * 20.0));
        a *= 1.0 - smoothstep(0.7, 0.9, abs(p.y)) * 0.85;
        float ndl = dot(normalize(vN), normalize(uSun)); float diff = smoothstep(-0.1, 0.5, ndl) * ringShadow(vW, normalize(uSun));
        gl_FragColor = vec4(vec3(1.0, 0.98, 0.95) * (0.02 + 2.0 * diff * clamp(ndl + 0.15, 0.0, 1.0)) * uDim, a * 0.85 * mix(0.25, 1.0, uDim)); }` });
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN_DIR.clone() }, uDim: { value: 1 } }, vertexShader: VS, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSun; uniform float uDim; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = -normalize(vN);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 1.6); float lit = smoothstep(-0.35, 0.5, dot(-N, normalize(uSun)));
        float a = smoothstep(0.0, 0.35, abs(dot(N, V)));
        gl_FragColor = vec4(mix(vec3(0.5, 0.35, 0.3), vec3(0.25, 0.5, 1.0), smoothstep(-0.25, 0.2, dot(-N, normalize(uSun)))) * a * lit * 1.1 * (1.0 - rim * 0.3) * uDim, 1.0); }` });
  const EARTH = new THREE.Group(); scene.add(EARTH);
  const spin = new THREE.Group(); EARTH.add(spin);
  const earthS = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 80), earthMat); spin.add(earthS);
  const cloudS = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 128, 64), cloudMat); spin.add(cloudS);
  const atmoS = new THREE.Mesh(new THREE.SphereGeometry(R * 1.045, 96, 48), atmoMat); EARTH.add(atmoS);
  const earthLook = (o = {}) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.7 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95;
    const s = (o.sun ?? SUN_DIR); [earthMat, cloudMat, atmoMat].forEach(m => m.uniforms.uSun.value.copy(s));
    earthMat.uniforms.uSea.value = o.sea ?? 0; const dm = o.dim ?? 1; earthMat.uniforms.uDim.value = dm; cloudMat.uniforms.uDim.value = dm; atmoMat.uniforms.uDim.value = dm; earthMat.uniforms.uAmbE.value = o.amb ?? 0; earthMat.uniforms.uFreeze.value = o.freeze ?? 0; earthMat.uniforms.uCity.value = o.city ?? 1; earthMat.uniforms.uIceN.value = o.iceN ?? 1; earthMat.uniforms.uIceS.value = o.iceS ?? 1; earthMat.uniforms.uShift.value = o.shift ?? 0; cloudS.visible = o.clouds ?? true; };
  // la caméra regarde la Terre depuis une direction (latitude, longitude en degrés, dans le repère de la Terre qui tourne)
  const DEG = Math.PI / 180;
  const fitD = (r, fov, frac = 0.62) => 0.8 * r / frac / Math.tan(Math.atan(Math.tan(fov * DEG / 2) * 1080 / 1920));
  const latlon = (la, lo) => V3(Math.cos(la * DEG) * Math.sin(lo * DEG), Math.sin(la * DEG), Math.cos(la * DEG) * Math.cos(lo * DEG));
  const camDir = (dir, dist, look = V3(0, 0, 0), fov = 42, roll = 0) => { cam.position.copy(look).add(dir.clone().normalize().multiplyScalar(dist)); cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotation.z += roll; };
  // lon de Groenland dans le repère de la sphère
  const G_LON = Math.atan2(GDIR.x, GDIR.z) / DEG, G_LAT = Math.asin(GDIR.y) / DEG;

  // ======================= MTN : vallée glaciaire (1 u = 10 m) =======================
  const MTN = new THREE.Group(); scene.add(MTN);
  const vz = x => 25 * Math.sin(x * 0.012);
  const mtnH = (x, z) => { const dz = z - vz(x); const val = 1 - Math.exp(-dz * dz / (2 * 42 * 42)); return 12 - x * 0.12 + val * (40 + 85 * Math.pow(ridge(x / 70 + 1, z / 70 + 4), 1.4)) + 6 * (f2(x / 18, z / 18) - 0.5); };
  const mtnMat = rockMat(10); mtnMat.uniforms.uSnowH.value = 80;
  MTN.add(new THREE.Mesh(heightGeo(1400, 1100, 340, 280, 50, 0, mtnH), mtnMat));
  const glacUni = { uThin: { value: 0 }, uFront: { value: 260 } };
  const glacMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...glacUni }, side: THREE.DoubleSide,
    vertexShader: `attribute float aThick; attribute float aAlong; uniform float uThin; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vAl;
      void main(){ vec3 p = position; p.y -= aThick * uThin; vP = p; vAl = aAlong; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG + `uniform float uFront; varying float vAl;
      void main(){ if (vW.x > uFront + (noise(vec3(vW.z * 0.15, 0.0, 1.0)) - 0.5) * 14.0) discard;
        vec3 N = normalize(vN); vec3 w = vW * 10.0; float det = fbm(w * 0.01); float crev = smoothstep(0.9, 0.98, abs(sin(vW.x * 0.35 + fbm(w * 0.004) * 9.0 + vW.z * 0.05))) * smoothstep(0.4, 0.6, fbm(w * 0.02));
        float deb = smoothstep(0.55, 0.7, fbm(vec3(vW.z * 0.08, vW.x * 0.01, 3.0))) * 0.6 + smoothstep(uFront - 30.0, uFront, vW.x) * 0.5;
        vec3 col = mix(vec3(0.78, 0.84, 0.9), vec3(0.42, 0.6, 0.72), crev * 0.8) * (0.85 + 0.2 * det);
        col = mix(col, vec3(0.28, 0.26, 0.24) * (0.7 + 0.6 * det), clamp(deb, 0.0, 1.0));
        vec3 Nb = bumpN(vW, N, det * 2.0 + crev * 0.6, 0.6); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 1.1 + uLC * ndl * 0.85);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  { const NX = 300, NZ = 24, pos = [], th = [], al = [], idx = [];
    for (let i = 0; i <= NX; i++) { const x = -450 + i * 2.4; const zc = vz(x); const wv = 20 + 6 * Math.sin(x * 0.02);
      for (let j = 0; j <= NZ; j++) { const u = j / NZ * 2 - 1; const z = zc + u * wv * 1.25; const thick = 8 * (1 - u * u); pos.push(x, mtnH(x, z) + thick - 1.2, z); th.push(thick); al.push(x); } }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const a = i * (NZ + 1) + j, b = a + NZ + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aThick', new THREE.Float32BufferAttribute(th, 1)); g.setAttribute('aAlong', new THREE.Float32BufferAttribute(al, 1)); g.setIndex(idx); g.computeVertexNormals();
    MTN.add(new THREE.Mesh(g, glacMat)); }
  const mtnLook = () => { E.renderer.toneMappingExposure = 0.92; setStars(0);
    setEnv({ L: V3(0.35, 0.6, 0.7), LC: [1.35, 1.25, 1.1], amb: [0.28, 0.34, 0.45], fog: [0.68, 0.74, 0.82], fogD: [200, 1300] }); setSky({ day: 1, warm: 0.05, haze: [0.72, 0.78, 0.86] }); followSky(); };

  // ======================= CITY : ville côtière (1 u = 1 m) =======================
  const CITY = new THREE.Group(); scene.add(CITY);
  const COAST_Z = 110;
  const cityH = (x, z) => z < COAST_Z ? 2 + Math.max(0, -z - 150) * 0.055 + 1.5 * (f2(x / 200, z / 200) - 0.5) : 2 - (z - COAST_Z) * 0.09;
  const seaUni = { uSea: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 } };
  const groundMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...seaUni }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uSea; uniform float uNight; uniform float uSnow;
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; vec2 cell = floor((q + vec2(6.0)) / 42.0); vec2 f = mod(q + vec2(6.0), 42.0);
        float street = 1.0 - step(12.0, f.x) * step(12.0, f.y); float walk = (1.0 - step(14.5, f.x) * step(14.5, f.y)) * (1.0 - street) + step(39.5, f.x) + step(39.5, f.y);
        float det = fbm(vec3(q * 0.3, 1.0)); float id = hash(vec3(cell, 4.0));
        vec3 asph = vec3(0.07, 0.072, 0.075) * (0.8 + 0.4 * det); float lane = step(abs(f.x - 6.0), 0.12) * step(0.5, fract(q.y * 0.1)) + step(abs(f.y - 6.0), 0.12) * step(0.5, fract(q.x * 0.1));
        asph += vec3(0.45, 0.42, 0.33) * lane * street;
        vec3 side = vec3(0.32, 0.31, 0.29) * (0.85 + 0.3 * det);
        vec3 lot = id < 0.18 ? mix(vec3(0.06, 0.11, 0.04), vec3(0.12, 0.15, 0.06), det) : vec3(0.2, 0.2, 0.2) * (0.8 + 0.4 * det);
        vec3 col = street > 0.5 ? asph : (walk > 0.5 ? side : lot);
        vec3 sand = vec3(0.62, 0.53, 0.38) * (0.85 + 0.25 * det); float beach = smoothstep(${(COAST_Z - 22).toFixed(1)}, ${(COAST_Z - 18).toFixed(1)}, vW.z);
        col = mix(col, sand, beach); col = mix(col, vec3(0.74, 0.77, 0.83) * (0.85 + 0.2 * det), uSnow * smoothstep(0.3, 0.7, det + (street > 0.5 ? 0.15 : 0.45))); col = mix(col, sand * 0.5, smoothstep(${(COAST_Z + 2).toFixed(1)}, ${(COAST_Z + 6).toFixed(1)}, vW.z));
        float ndl = max(dot(N, uL), 0.0); vec3 c = col * (uAmb + uLC * ndl * 0.9);
        float lamp = (1.0 - street) * walk * step(0.97, hash(vec3(floor(q / 6.0), 2.0))); c += vec3(1.0, 0.7, 0.4) * lamp * uNight * 0.6;
        float d = uSea - vW.y; c = mix(c, vec3(0.015, 0.04, 0.045), smoothstep(0.0, 6.0, d) * 0.92);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  CITY.add(new THREE.Mesh(heightGeo(2600, 2600, 260, 260, 0, -500, cityH), groundMat));
  const bldMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...seaUni, uHero: { value: V3(1e5, 0, 0) } }, side: THREE.FrontSide,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec3 vI; varying vec3 vS;
      void main(){ vP = position; mat4 m = modelMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); vW = w.xyz; vI = (m * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vS = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz)); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG.replace('varying vec3 vP; varying vec3 vN; varying vec3 vW;', 'varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec3 vI; varying vec3 vS;') + `uniform float uSea; uniform float uNight; uniform vec3 uHero; uniform float uSnow;
      void main(){ vec3 N = normalize(vN); float id = hash(vec3(floor(vI.xz), 1.0)); float id2 = hash(vec3(floor(vI.xz), 7.0));
        vec3 V = normalize(cameraPosition - vW); vec3 c;
        float yb = vW.y - vI.y;
        if (N.y > 0.5) { float det = fbm(vec3(vW.xz * 0.5, 3.0)); vec3 roof = vec3(0.22, 0.215, 0.2) * (0.7 + 0.5 * det);
          vec2 rq = vW.xz - vI.xz; float edge = step(vS.x * 0.5 - 0.6, abs(rq.x)) + step(vS.z * 0.5 - 0.6, abs(rq.y)); roof = mix(roof, vec3(0.3), clamp(edge, 0.0, 1.0));
          float unit = step(0.6, hash(vec3(floor(rq / 3.0), id))) * step(abs(rq.x), vS.x * 0.3) * step(abs(rq.y), vS.z * 0.3); roof = mix(roof, vec3(0.38, 0.38, 0.37), unit * 0.6); roof = mix(roof, vec3(0.76, 0.79, 0.85) * (0.85 + 0.2 * det), uSnow * 0.92);
          c = roof * (uAmb + uLC * max(dot(N, uL), 0.0) * 0.9); }
        else { float u = abs(N.x) > 0.5 ? vW.z : vW.x; float fh = 3.2; float style = id; float fw = style > 0.7 ? 1.5 : (style > 0.4 ? 2.4 : 3.6);
          vec2 f = vec2(fract(u / fw), fract(yb / fh)); float floorI = floor(yb / fh); float colI = floor(u / fw);
          float win;
          if (style > 0.7) win = step(0.04, f.x) * step(0.10, f.y);                       // mur-rideau vitré
          else if (style > 0.4) win = step(0.12, f.x) * step(f.x, 0.88) * step(0.28, f.y) * step(f.y, 0.9);   // bandeaux
          else win = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.85);  // immeuble ancien
          win *= step(1.0, floorI) + step(floorI, 0.5) * step(0.12, f.x) * step(f.x, 0.88) * step(f.y, 0.8);   // rez-de-chaussée : vitrines
          vec3 wall = style < 0.2 ? vec3(0.50, 0.45, 0.38) : (style < 0.4 ? vec3(0.40, 0.38, 0.35) : (style < 0.7 ? vec3(0.34, 0.35, 0.36) : vec3(0.18, 0.2, 0.22)));
          wall *= (0.75 + 0.3 * id2) * (0.8 + 0.3 * fbm(vec3(u * 0.15, yb * 0.15, id * 10.0))); wall *= mix(0.7, 1.0, smoothstep(0.0, 4.0, yb));
          wall *= 1.0 - 0.18 * smoothstep(0.85, 1.0, f.y) * step(style, 0.7);
          float fr = 0.06 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 4.0); vec3 R = reflect(-V, N);
          vec3 skyr = mix(uFog * 0.75, vec3(0.16, 0.25, 0.4), smoothstep(0.0, 0.5, R.y));
          float pane = hash(vec3(colI, floorI, id * 31.0));
          vec3 inside = mix(vec3(0.035, 0.035, 0.04), vec3(0.09, 0.08, 0.07), pane) * (style > 0.7 ? 0.6 : 1.0);
          vec3 glass = mix(inside, skyr * (0.75 + 0.35 * pane), fr * (style > 0.7 ? 1.0 : 0.75) + (style > 0.7 ? 0.25 : 0.0)) + uLC * pow(max(dot(R, uL), 0.0), 300.0) * 1.2;
          glass *= 0.85 + 0.25 * step(0.5, fract(pane * 7.0));
          glass += vec3(1.0, 0.72, 0.42) * step(0.7, pane) * uNight * 0.7;
          float ndl = max(dot(N, uL), 0.0);
          vec3 wc = wall * (uAmb + uLC * ndl * 0.85);
          c = mix(wc, glass, win);
          float hero = step(distance(vI.xz, uHero.xz), 1.0); c = mix(c, c * vec3(1.15, 1.08, 0.95), hero * 0.0); }
        float d = uSea - vW.y; c = mix(c, vec3(0.012, 0.035, 0.04), smoothstep(0.0, 5.0, d) * 0.93);
        float ao = mix(0.55, 1.0, smoothstep(0.0, 8.0, vW.y - vI.y + 0.0)); c *= N.y > 0.5 ? 1.0 : ao;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  const blds = [];
  for (let bx = -14; bx <= 14; bx++) for (let bz = -22; bz <= 2; bz++) {
    const x0 = bx * 42 + 6, z0 = bz * 42 + 6; if (z0 + 36 > COAST_Z - 20) continue;
    const dC = Math.hypot(bx * 42, bz * 42 + 200); const park = rand(bx * 13.1 + bz * 7.7) < 0.12; if (park) continue;
    const n = 1 + Math.floor(rand(bx * 3.7 + bz * 1.3) * 3.99);
    for (let k = 0; k < n; k++) { const w = n === 1 ? 26 : 12 + rand(k + bx * 5 + bz) * 3, d = n === 1 ? 26 : (n > 2 ? 12 : 26);
      const cx = x0 + 8 + (n === 1 ? 13 : (k % 2) * 14 + 6), cz = z0 + 8 + (n === 1 ? 13 : (n > 2 ? Math.floor(k / 2) * 14 + 6 : 13));
      const tall = Math.exp(-dC * dC / (2 * 380 * 380)); const floors = Math.max(3, Math.round(3 + 34 * tall * Math.pow(rand(bx * 9.1 + bz * 4.3 + k), 1.5) + 4 * rand(k * 7 + bx)));
      blds.push({ x: cx, z: cz, w, d, h: floors * 3.2 + 0.8, y: cityH(cx, cz) }); } }
  const HERO = { x: 6 * 42 + 6 + 21, z: -1 * 42 + 6 + 21 }; // immeuble de 20 étages
  { const b = blds.find(b => Math.hypot(b.x - HERO.x, b.z - HERO.z) < 15); if (b) { b.h = 20 * 3.2 + 0.8; b.w = 22; b.d = 22; b.x = HERO.x; b.z = HERO.z; b.y = cityH(b.x, b.z); } else blds.push({ x: HERO.x, z: HERO.z, w: 22, d: 22, h: 64.8, y: cityH(HERO.x, HERO.z) }); }
  bldMat.uniforms.uHero.value.set(HERO.x, 0, HERO.z);
  const bldI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bldMat, blds.length);
  blds.forEach((b, i) => { M.compose(V3(b.x, b.y - 0.5, b.z), Q.identity(), V3(b.w, b.h, b.d)); bldI.setMatrixAt(i, M); }); CITY.add(bldI);
  // plage : parasols, transats ; ponton et bateaux (flottent avec la mer)
  const UMB = new THREE.Group(); CITY.add(UMB);
  { const cols = [0xc2452d, 0x2f6f9a, 0xe0c060, 0xf0ece0, 0x3c8a5a]; const pole = new THREE.MeshStandardMaterial({ color: 0xdcd6c8, roughness: 0.6 });
    for (let i = 0; i < 46; i++) { const x = -300 + rand(i * 3.3) * 600, z = COAST_Z - 14 + rand(i * 5.1) * 12; const y = cityH(x, z);
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.55, 12, 1, true), new THREE.MeshStandardMaterial({ color: cols[i % 5], roughness: 0.8, side: THREE.DoubleSide })); m.position.set(x, y + 2.3, z); UMB.add(m);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), pole); p.position.set(x, y + 1.15, z); UMB.add(p);
      const towel = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 1.8), new THREE.MeshStandardMaterial({ color: cols[(i + 2) % 5], roughness: 0.9 })); towel.position.set(x + 1.2, y + 0.02, z + 0.3); towel.rotation.y = rand(i) * 0.6; UMB.add(towel); } }
  const PIER = new THREE.Mesh(new THREE.BoxGeometry(6, 1, 120), new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.85, map: woodTex })); PIER.position.set(160, 2.2, COAST_Z + 50); CITY.add(PIER);
  const BOATS = [];
  { const hullGeo = new THREE.LatheGeometry([[0, -0.9], [0.9, -0.7], [1.35, -0.1], [1.45, 0.6], [1.4, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)), 24); hullGeo.scale(1, 1, 3.2);
    const hullCols = [0xe8e6e0, 0x1f3550, 0xb0402a, 0xe8e6e0, 0x2d4a3a];
    for (let i = 0; i < 9; i++) { const b = new THREE.Group(); const hull = new THREE.Mesh(hullGeo, new THREE.MeshPhysicalMaterial({ color: hullCols[i % 5], roughness: 0.35, clearcoat: 0.8 })); b.add(hull);
      const cab = new THREE.Mesh(new E.RoundedBoxGeometry(1.6, 1.0, 2.2, 2, 0.15), new THREE.MeshPhysicalMaterial({ color: 0xf0f0ee, roughness: 0.4, clearcoat: 0.5 })); cab.position.set(0, 1.2, -0.6); b.add(cab);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.6, roughness: 0.3 })); mast.position.set(0, 4.5, 0.5); if (i % 2) b.add(mast);
      b.position.set(152 + (i % 2) * 16, 0, COAST_Z + 20 + Math.floor(i / 2) * 22); b.rotation.y = (rand(i) - 0.5) * 0.3; CITY.add(b); BOATS.push(b); } }
  const cityLook = (sea, mode = 'day') => { E.renderer.toneMappingExposure = 0.92; setStars(0);
    if (mode === 'night') { setEnv({ L: V3(-0.3, 0.6, 0.6), LC: [0.07, 0.08, 0.12], amb: [0.035, 0.042, 0.065], fog: [0.02, 0.025, 0.04], fogD: [250, 1400] }); setSky({ day: 0, milky: 0.8 }); setStars(1); seaUni.uNight.value = 1;
      waterMat.uniforms.uTop.value.setRGB(0.02, 0.03, 0.05); waterMat.uniforms.uHor.value.setRGB(0.05, 0.05, 0.07); waterMat.uniforms.uSharp.value = 300; }
    else if (mode === 'rise') { setEnv({ L: V3(0.15, 0.09, -0.99), LC: [1.6, 0.95, 0.55], amb: [0.2, 0.23, 0.33], fog: [0.62, 0.52, 0.5], fogD: [300, 1600] }); setSky({ day: 0.85, warm: 1.2, haze: [0.85, 0.62, 0.48] }); seaUni.uNight.value = 0.35;
      waterMat.uniforms.uTop.value.setRGB(0.12, 0.16, 0.3); waterMat.uniforms.uHor.value.setRGB(0.75, 0.52, 0.42); waterMat.uniforms.uSharp.value = 140; }
    else if (mode === 'dusk') { setEnv({ L: V3(-0.6, 0.14, -0.78), LC: [1.5, 0.9, 0.55], amb: [0.2, 0.24, 0.36], fog: [0.6, 0.5, 0.48], fogD: [300, 1600] }); setSky({ day: 0.85, warm: 1.0, haze: [0.8, 0.6, 0.5] }); seaUni.uNight.value = 0.7;
      waterMat.uniforms.uTop.value.setRGB(0.12, 0.16, 0.3); waterMat.uniforms.uHor.value.setRGB(0.7, 0.52, 0.44); waterMat.uniforms.uSharp.value = 140; }
    else { setEnv({ L: V3(0.5, 0.5, 0.7), LC: [1.4, 1.3, 1.15], amb: [0.28, 0.36, 0.5], fog: [0.6, 0.7, 0.84], fogD: [350, 2000] }); setSky({ day: 1, warm: 0.05, haze: [0.58, 0.72, 0.9] }); seaUni.uNight.value = 0;
      waterMat.uniforms.uTop.value.setRGB(0.12, 0.26, 0.48); waterMat.uniforms.uHor.value.setRGB(0.62, 0.7, 0.78); waterMat.uniforms.uSharp.value = 300; }
    seaUni.uSea.value = sea; water.position.y = sea; waterMat.uniforms.uMurk.value = clamp(sea / 6); waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uGlit.value = 1;
    BOATS.forEach((b, i) => { b.position.y = Math.max(sea, 0) + 0.25 + Math.sin(ENV.uT.value * 1.3 + i) * 0.12; b.rotation.z = Math.sin(ENV.uT.value * 0.9 + i * 2) * 0.04; });
    followSky(); };
  // ----------- particules opaques (fumée, vapeur) : Points à mélange normal -----------
  const mkSmoke = (n, col, op = 0.5) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); g.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(col) }, uOp: { value: op }, uLit: { value: new THREE.Color(0, 0, 0) } }, transparent: true, depthWrite: false,
      vertexShader: `attribute float aS; attribute float aA; varying float vA; varying float vH; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * 900.0 / -mv.z; vH = position.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: NOISE + `uniform vec3 uC; uniform float uOp; uniform vec3 uLit; varying float vA; varying float vH; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); if (d > 0.5) discard;
        float n = fbm(vec3(gl_PointCoord * 3.0, vA * 7.0)); float a = smoothstep(0.5, 0.1, d) * (0.45 + 0.55 * n) * vA * uOp; gl_FragColor = vec4(uC * (0.75 + 0.5 * n) + uLit * (1.0 - gl_PointCoord.y), a); }` });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.userData.n = n; p.userData.set = (i, v, s, a) => { const P = g.attributes.position.array; P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; g.attributes.aS.array[i] = s; g.attributes.aA.array[i] = a; };
    p.userData.done = () => { g.attributes.position.needsUpdate = true; g.attributes.aS.needsUpdate = true; g.attributes.aA.needsUpdate = true; }; return p; };
  // neige qui tombe autour de la caméra (particules lumineuses discrètes)
  const snowFall = (t, n = 1500, spd = 1.2, size = 0.05, box = 30, col = 0x9aa3b0, wind = 0.4) => { const c = cam.position; const B = box * 2; const md = (v) => ((v % B) + B) % B;
    for (let i = 0; i < n; i++) { const v = 0.7 + 0.6 * rand(i * 5.1);
      const x = c.x - box + md(rand(i * 1.31) * B + t * wind + Math.sin(t * 0.7 + i) * 0.3), y = c.y - box + md(rand(i * 2.17) * B - t * spd * v), z = c.z - box + md(rand(i * 3.71) * B);
      E.dot(V3(x, y, z), size * (0.6 + 0.8 * rand(i * 5.3)), col); } };

  const moonUni = { uSun: { value: V3(1, 0, 0) }, uOn: { value: 1 }, uAmb: { value: 0 } };
  const moonMat = new THREE.ShaderMaterial({ uniforms: moonUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uOn; uniform float uAmb; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      float crater(vec3 p, float s, float seed){ vec3 q = p * s + seed; vec3 i = floor(q); vec3 f = fract(q); float h = 0.0;
        vec3 cc = vec3(0.4) + 0.2 * vec3(hash(i + 1.3), hash(i + 7.1), hash(i + 3.7)); float r = 0.12 + 0.2 * hash(i + 9.9); float d = length(f - cc);
        if (hash(i + 4.4) < 0.55) { h = -smoothstep(r, 0.0, d) * 0.9 + smoothstep(r * 0.75, r, d) * smoothstep(r * 1.45, r, d) * 0.55; } return h * r; }
      void main(){ vec3 p = normalize(vP);
        float h = crater(p, 3.0, 1.0) * 1.6 + crater(p, 7.0, 3.0) + crater(p, 15.0, 5.0) * 0.5 + fbm(p * 12.0) * 0.04;
        float mare = smoothstep(0.5, 0.62, fbm(p * 1.7 + vec3(2.0, 0.0, 1.0)));
        float det = fbm(p * 12.0);
        vec3 col = mix(vec3(0.46, 0.45, 0.43), vec3(0.17, 0.17, 0.18), mare) * (0.8 + 0.35 * det);
        col = mix(col, vec3(0.62, 0.61, 0.59), smoothstep(0.02, 0.06, h) * 0.5);
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, h * 3.0 * (1.0 - mare * 0.6), 1.0);
        float ndl = max(dot(Nb, normalize(uSun)), 0.0); float ndl0 = dot(N, normalize(uSun));
        vec3 c = col * ndl * smoothstep(-0.05, 0.1, ndl0) * 2.1 * uOn + col * uAmb;
        gl_FragColor = vec4(c, 1.0); }` });
  // ======================= MOON : la Lune en gros plan (rayon 6) =======================
  const MOON = new THREE.Group(); scene.add(MOON);
  const moonBig = new THREE.Mesh(new THREE.SphereGeometry(6, 200, 100), moonMat); MOON.add(moonBig);
  const moonLook = (on) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.8 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95; moonUni.uOn.value = on; };

  // ======================= FOREST : forêt de conifères et prairie (1 u = 1 m) =======================
  const FOREST = new THREE.Group(); scene.add(FOREST); FOREST.position.set(0, 0, -6000);
  const FO = FOREST.position;
  const fH = (x, z) => 8 * (f2(x / 160 + 3, z / 160) - 0.5) + 30 * Math.max(0, f2(x / 400 + 9, z / 400) - 0.45) * (z < -150 ? 1 : 0.2) + Math.max(0, -z - 200) * 0.12;
  const fUni = { uDead: { value: 0 }, uSnow: { value: 0 }, uOff: { value: FO.clone() }, uWind: { value: 0 } };
  const fGroundMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...fUni }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uDead; uniform float uSnow;
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; float det = fbm(vec3(q * 0.15, 1.0)); float fine = noise(vec3(q * 3.0, 2.0)); float big = fbm(vec3(q * 0.01, 4.0));
        vec3 grass = mix(vec3(0.05, 0.09, 0.025), vec3(0.11, 0.14, 0.04), det) * (0.75 + 0.4 * fine);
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
        float die = step(0.5, vId) * uDead; vec3 col = mix(green, brown, die * 0.8);
        float sn = uSnow * smoothstep(0.1, 0.6, N.y + (nd - 0.5) * 0.8); col = mix(col, vec3(0.72, 0.76, 0.82) * (0.85 + 0.2 * fine), clamp(sn, 0.0, 1.0));
        float ao = 0.35 + 0.65 * smoothstep(0.0, 0.45, vH) * (0.6 + 0.4 * smoothstep(-0.2, 0.6, N.y));
        vec3 Nb = bumpN(vW, N, nd * 0.5 + fine * 0.3, 0.4); float ndl = max(dot(Nb, uL), 0.0); float wrap = clamp(dot(Nb, uL) * 0.5 + 0.5, 0.0, 1.0);
        vec3 c = col * (uAmb * 1.1 + uLC * (ndl * 0.8 + wrap * 0.25)) * ao;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  const TREES = []; for (let i = 0; i < 4200; i++) { const x = (rand(i * 1.7) - 0.5) * 1400, z = -40 - rand(i * 2.9) * 900; if (Math.abs(x) < 40 && z > -120) continue; if (f2(x / 120, z / 120) < 0.42) continue;
    const big = rand(i * 4.1); TREES.push({ x, z, h: 10 + big * big * 22, id: rand(i * 6.3) }); }
  // grands arbres au premier plan (plan « les grands arbres »)
  [[-14, -60, 34], [10, -75, 38], [-30, -95, 31], [26, -110, 36], [-4, -125, 40], [-48, -70, 28], [40, -82, 30]].forEach(([x, z, h], i) => TREES.push({ x, z, h, id: 0.2 + 0.05 * i }));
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
        c += uLC * 0.12 * pow(clamp(dot(normalize(cameraPosition - vW), -uL), 0.0, 1.0), 4.0) * vH * (1.0 - uSnow);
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

  // ----------- SATS : satellites GPS autour de la Terre -----------
  const SATS = new THREE.Group(); EARTH.add(SATS);
  const foilTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b8902a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${rand(i) > 0.5 ? '255,230,150' : '90,60,10'},${0.15 + rand(i * 2.3) * 0.3})`; g.beginPath(); const x = rand(i * 1.3) * w, y = rand(i * 3.1) * h; g.moveTo(x, y); g.lineTo(x + (rand(i * 4.4) - 0.5) * 50, y + (rand(i * 5.5) - 0.5) * 50); g.lineTo(x + (rand(i * 6.6) - 0.5) * 50, y + (rand(i * 7.7) - 0.5) * 50); g.fill(); } }, 1);
  const cellTex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#0a1430'; g.fillRect(0, 0, w, h); for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) { g.fillStyle = `rgb(${18 + rand(x * 9 + y) * 14},${30 + rand(x + y * 7) * 20},${70 + rand(x * 3 + y) * 40})`; g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); g.strokeStyle = 'rgba(150,170,200,0.25)'; g.beginPath(); g.moveTo(x * 32 + 16, y * 32 + 2); g.lineTo(x * 32 + 16, y * 32 + 30); g.stroke(); } }, 1);
  const mkSat = () => { const s = new THREE.Group(); const foil = new THREE.MeshPhysicalMaterial({ map: foilTex, color: 0xffffff, metalness: 1, roughness: 0.32, envMapIntensity: 0.6 }); const white = new THREE.MeshPhysicalMaterial({ color: 0x9a9ca2, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.4 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.7), foil); s.add(b); const top = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.72), white); top.position.y = 0.27; s.add(top);
    const panM = new THREE.MeshPhysicalMaterial({ map: cellTex, metalness: 0.6, roughness: 0.25, clearcoat: 1, envMapIntensity: 0.8 });
    [-1, 1].forEach(k => { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), white); arm.rotation.z = Math.PI / 2; arm.position.x = k * 0.5; s.add(arm); const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.6), panM); p.position.x = k * 1.55; s.add(p); });
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 16), white); ant.rotation.x = Math.PI / 2; ant.position.z = 0.4; s.add(ant);
    const ant2 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 8), white); ant2.rotation.x = Math.PI / 2; ant2.position.z = 0.55; s.add(ant2); return s; };
  const BIGSAT = mkSat(); scene.add(BIGSAT);

  // =====================================================================================
  // ÉPISODE 007 – Et si la Terre avait des anneaux ? Zones ajoutées :
  //  anneau de la Terre (espace), arche dans le ciel vue du sol, SATURNE, champ de blocs de glace, Terre–Lune,
  //  astéroïde qui se brise, géantes gazeuses (Jupiter, Uranus, Neptune)
  // =====================================================================================
  // ----------- matériau d'anneau (vue de l'espace) -----------
  const mkRingMat = (kind, k = 1) => new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN_DIR.clone() }, uC: { value: V3(0, 0, 0) }, uN: { value: V3(0, 1, 0) }, uPR: { value: 10 }, uOp: { value: 1 }, uK: { value: k }, uKind: { value: kind }, uFr: { value: 0 }, uT: { value: 0 },
      uRC: { value: V3() }, uRN: { value: V3() }, uRS: { value: 1 }, uROp: { value: 0 }, uRK: { value: 0 }, uFray: { value: 0 } },
    vertexShader: VS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    fragmentShader: NOISE + RINGF + `varying vec3 vP; varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform vec3 uC; uniform vec3 uN; uniform float uPR; uniform float uOp; uniform float uK; uniform float uKind; uniform float uFr; uniform float uT;
      void main(){ vec3 p = vW - uC; float r = length(p) / uPR; float d = ringD(r, uKind);
        if (uFr > 0.001) { float a = atan(dot(p, normalize(cross(uN, vec3(0.3, 0.1, 1.0)))), dot(p, normalize(cross(uN, cross(uN, vec3(0.3, 0.1, 1.0))))));
          float cl = fbm(vec3(cos(a) * 3.0 + r * 4.0, sin(a) * 3.0, r * 2.0 + uT * 0.05)); d *= 1.0 - uFr * smoothstep(0.35, 0.65, cl) * 0.95; d *= 1.0 - uFr * 0.45; }
        if (d < 0.004) discard;
        vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float sl = dot(uN, L), sv = dot(uN, V);
        float n1 = noise(vec3(r * 50.0, 4.5, 0.5)), n2 = noise(vec3(r * 420.0, 1.0, 2.0));
        vec3 base;
        if (uKind < 0.5) base = mix(vec3(0.40, 0.37, 0.33), vec3(0.62, 0.57, 0.50), n1) * (0.85 + 0.3 * n2);
        else if (uKind < 1.5) { base = r < 1.53 ? vec3(0.46, 0.43, 0.39) : (r < 1.95 ? vec3(0.90, 0.81, 0.66) : vec3(0.78, 0.72, 0.62)); base *= 0.85 + 0.25 * n1 + 0.1 * n2; }
        else if (uKind < 2.5) base = vec3(0.62, 0.50, 0.38);
        else if (uKind < 3.5) base = vec3(0.40, 0.40, 0.42);
        else base = vec3(0.50, 0.50, 0.56);
        float front = step(0.0, sl * sv);
        float lit = front * (0.18 + 0.82 * abs(sl)) + (1.0 - front) * (0.10 + 0.9 * pow(max(dot(-V, L), 0.0), 4.0)) * (1.0 - d * 0.8) * (0.2 + 0.8 * abs(sl));
        float al = dot(p, L); float pd = length(p - al * L); float sh = al < 0.0 ? smoothstep(uPR * 1.012, uPR * 0.985, pd) : 0.0;
        vec3 c = base * lit * uK * 1.9 * (1.0 - sh * 0.97) + base * 0.004;
        gl_FragColor = vec4(c, clamp(d * uOp * (0.88 + 0.12 * n2), 0.0, 1.0)); }` });
  const ringMesh = (rIn, rOut, mat) => { const g = new THREE.RingGeometry(rIn, rOut, 720, 6); g.rotateX(-Math.PI / 2); return new THREE.Mesh(g, mat); };
  // anneau de la Terre : plan de l'équateur (eqG suit l'inclinaison de spin, pas sa rotation)
  const eqG = new THREE.Group(); EARTH.add(eqG);
  const ringEMat = mkRingMat(0, 1.0); ringEMat.uniforms.uPR.value = R;
  const RING_E = ringMesh(R * 1.5, R * 2.8, ringEMat); eqG.add(RING_E);
  const setEarth = (tx, ry, tz = 0) => { spin.rotation.set(tx, ry, tz); eqG.rotation.set(tx, 0, tz); EARTH.updateMatrixWorld(true);
    const n = V3(0, 1, 0).applyQuaternion(eqG.getWorldQuaternion(new THREE.Quaternion())); RSH.uRN.value.copy(n); ringEMat.uniforms.uN.value.copy(n);
    RSH.uRC.value.copy(EARTH.position); ringEMat.uniforms.uC.value.copy(EARTH.position); return n; };
  const ringE = (op, sun) => { RING_E.visible = op > 0.002; ringEMat.uniforms.uOp.value = op; RSH.uROp.value = op; RSH.uRK.value = 0; RSH.uRS.value = R; if (sun) ringEMat.uniforms.uSun.value.copy(sun); };

  // ----------- arche vue du sol : dôme transparent calculé à partir de la latitude de l'observateur -----------
  const skyRingMat = new THREE.ShaderMaterial({
    uniforms: { uLat: { value: 46 * DEG }, uYaw: { value: 0 }, uSunE: { value: V3(0, 1, 0) }, uDay: { value: 0 }, uOp: { value: 1 }, uK: { value: 1 }, uHaze: { value: new THREE.Color(0.7, 0.78, 0.88) },
      uRC: { value: V3() }, uRN: { value: V3() }, uRS: { value: 1 }, uROp: { value: 0 }, uRK: { value: 0 }, uFray: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + RINGF + `uniform float uLat; uniform float uYaw; uniform vec3 uSunE; uniform float uDay; uniform float uOp; uniform float uK; uniform vec3 uHaze; varying vec3 vD;
      void main(){ vec3 d0 = normalize(vD); float cy = cos(uYaw), sy = sin(uYaw); vec3 d = vec3(cy * d0.x - sy * d0.z, d0.y, sy * d0.x + cy * d0.z);
        float sp = sin(uLat), cp = cos(uLat); vec3 W = vec3(-1.0, 0.0, 0.0), U = vec3(0.0, sp, cp), No = vec3(0.0, cp, -sp);
        vec3 D = W * d.x + U * d.y + No * d.z; if (D.y * sign(U.y + 1e-6) > -1e-6) discard;
        float s = -U.y / D.y; vec3 Q = U + s * D; float r = length(Q);
        float dens = ringD(r, 0.0); if (dens < 0.003) discard;
        vec3 S = normalize(uSunE); float al = dot(Q, S); float sh = al < 0.0 ? smoothstep(1.03, 0.97, length(Q - al * S)) : 0.0;
        float front = step(0.0, U.y * S.y); float inc = abs(S.y);
        float lit = front * (0.12 + 0.88 * inc) + (1.0 - front) * (0.06 + 0.5 * inc) * (1.0 - dens * 0.7);
        float n1 = noise(vec3(r * 50.0, 4.5, 0.5)), n2 = noise(vec3(r * 420.0, 1.0, 2.0));
        vec3 base = mix(vec3(0.40, 0.37, 0.33), vec3(0.62, 0.57, 0.50), n1) * (0.85 + 0.3 * n2);
        vec3 c = base * lit * uK * (1.0 - sh * 0.96);
        float ext = smoothstep(0.0, 0.3, d.y); c *= mix(vec3(1.0, 0.5, 0.3), vec3(1.0), ext);
        float a = dens * uOp * smoothstep(-0.004, 0.06, d.y) * mix(0.55, 1.0, smoothstep(0.0, 0.2, d.y));
        c = mix(c, c * 0.65 + uHaze * 0.32 * (1.0 - sh), uDay * 0.6); a *= mix(1.0, 0.8, uDay);
        a *= mix(1.0, 0.75, sh * (1.0 - uDay));
        gl_FragColor = vec4(c, a); }`,
    transparent: true, depthWrite: false, side: THREE.BackSide, fog: false });
  const skyRing = new THREE.Mesh(new THREE.SphereGeometry(985, 128, 64), skyRingMat); skyRing.renderOrder = -8; skyRing.frustumCulled = false; scene.add(skyRing);
  // étoiles en filé (copies tournées des étoiles brillantes)
  const TRAIL = new THREE.Group(); scene.add(TRAIL);
  const trailCopies = []; for (let i = 0; i < 180; i++) { const p = new THREE.Points(starsB.geometry, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, opacity: 0 })); p.renderOrder = -9; TRAIL.add(p); trailCopies.push(p); }
  // soleil (repère Terre, observateur à la longitude 0) → direction dans la scène
  const SKY = { lat: 46 * DEG, yaw: 0 };
  const sunE = (H, dec) => V3(Math.cos(dec) * Math.sin(-H), Math.sin(dec), Math.cos(dec) * Math.cos(-H));
  const toScene = (v) => { const sp = Math.sin(SKY.lat), cp = Math.cos(SKY.lat); const W = V3(-1, 0, 0), U = V3(0, sp, cp), No = V3(0, cp, -sp);
    const c = V3(v.dot(W), v.dot(U), v.dot(No)); const cy = Math.cos(SKY.yaw), sy = Math.sin(SKY.yaw); return V3(cy * c.x + sy * c.z, c.y, -sy * c.x + cy * c.z).normalize(); };
  const poleScene = () => toScene(V3(0, 1, 0));
  // angle de rotation des étoiles : on choisit le signe qui fait tourner le Soleil comme les étoiles
  const starSign = (() => { SKY.lat = 46 * DEG; SKY.yaw = 0; const a = 0.7; const s0 = toScene(sunE(0, 0.2)), s1 = toScene(sunE(a, 0.2)); const q = new THREE.Quaternion().setFromAxisAngle(poleScene(), a);
    return s0.clone().applyQuaternion(q).distanceTo(s1) < 0.01 ? 1 : -1; })();
  // règle ciel + lumière pour un soleil à l'angle horaire H (0 = midi), déclinaison dec, latitude lat (deg), cap yaw
  const skyAt = (o) => { SKY.lat = (o.lat ?? 46) * DEG; SKY.yaw = o.yaw ?? 0; const H = o.H ?? 0.6, dec = (o.dec ?? 12) * DEG; const SE = sunE(H, dec); const L0 = toScene(SE);
    const s = L0.y; const day = smooth(-0.14, 0.22, s); const warm = smooth(0.42, 0.04, Math.abs(s)) * smooth(-0.16, 0.0, s);
    setEnv({ L: L0.y < 0.03 ? V3(L0.x, 0.03, L0.z).normalize() : L0, LC: [lerp(0.08, 1.35, day) + warm * 0.4, lerp(0.09, 1.2, day) - warm * 0.15, lerp(0.15, 1.05, day) - warm * 0.45], amb: [lerp(0.03, 0.27, day), lerp(0.038, 0.32, day), lerp(0.065, 0.43, day)],
      fog: [lerp(0.018, 0.66, day) + warm * 0.18, lerp(0.022, 0.71, day) - warm * 0.02, lerp(0.04, 0.8, day) - warm * 0.22], fogD: o.fogD ?? [300, 1900], key: lerp(0.12, 1.6, day) });
    setSky({ day, warm: warm * 1.3, milky: 1.0, sun: L0, haze: [0.72 + warm * 0.2, 0.78 - warm * 0.08, 0.86 - warm * 0.3] }); setStars(1 - smooth(0.0, 0.5, day));
    const u = skyRingMat.uniforms; u.uLat.value = SKY.lat; u.uYaw.value = SKY.yaw; u.uSunE.value.copy(SE); u.uDay.value = day; u.uOp.value = o.ring ?? 1; u.uK.value = o.ringK ?? 1.25; u.uHaze.value.setRGB(0.72 + warm * 0.2, 0.78, 0.88 - warm * 0.3);
    skyRing.visible = (o.ring ?? 1) > 0.001;
    const q = new THREE.Quaternion().setFromAxisAngle(poleScene(), starSign * H); starGrp.quaternion.copy(q);
    followSky(); skyRing.position.copy(cam.position); TRAIL.position.copy(cam.position); return { L: L0, day, q }; };
  const trails = (H, span, op = 1) => { TRAIL.visible = true; const ax = poleScene(); trailCopies.forEach((p, i) => { p.quaternion.setFromAxisAngle(ax, starSign * (H - span * i / trailCopies.length)); p.material.opacity = op * (0.9 - 0.6 * i / trailCopies.length); }); };

  // ----------- SATURNE et géantes gazeuses : shader de bandes nuageuses -----------
  const mkGasMat = (o) => new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN_DIR.clone() }, uC1: { value: new THREE.Color(o.c1) }, uC2: { value: new THREE.Color(o.c2) }, uC3: { value: new THREE.Color(o.c3) }, uBF: { value: o.bf ?? 14 }, uTurb: { value: o.turb ?? 1 },
      uSpot: { value: o.spot ?? 0 }, uSpotC: { value: new THREE.Color(o.spotC ?? 0x8a3a20) }, uHaze: { value: new THREE.Color(o.haze ?? 0x88aadd) }, uT: { value: 0 },
      uRC: { value: V3() }, uRN: { value: V3(0, 1, 0) }, uRS: { value: 10 }, uROp: { value: 0 }, uRK: { value: o.kind ?? 1 }, uFray: { value: 0 } },
    vertexShader: VS,
    fragmentShader: NOISE + RINGF + `varying vec3 vP; varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform float uBF; uniform float uTurb; uniform float uSpot; uniform vec3 uSpotC; uniform vec3 uHaze; uniform float uT;
      void main(){ vec3 p = normalize(vP); float lat = p.y;
        float w = fbm(p * 3.0 + vec3(uT * 0.01, 0.0, 0.0)); float sw = fbm(vec3(p.x * 6.0, lat * 30.0, p.z * 6.0));
        float bl = lat + (w - 0.5) * uTurb * 0.10 + (sw - 0.5) * uTurb * 0.025;
        float b1 = noise(vec3(bl * uBF, 0.5, 0.5)); float b2 = noise(vec3(bl * uBF * 3.3, 2.5, 0.5)); float b3 = noise(vec3(bl * uBF * 9.0, 7.5, 0.5));
        vec3 col = mix(uC1, uC2, smoothstep(0.2, 0.8, b1)); col = mix(col, uC3, smoothstep(0.55, 0.9, b2) * 0.55); col *= 0.9 + 0.14 * b3 + 0.08 * (sw - 0.5);
        col = mix(col, uC1 * 0.75, smoothstep(0.85, 0.98, abs(lat)) * 0.6);
        if (uSpot > 0.0) { vec3 sp = normalize(vec3(cos(-0.38) * sin(0.6), sin(-0.38), cos(-0.38) * cos(0.6))); vec3 dd = (p - sp); float ds = length(vec2(length(dd.xz) * 0.62, dd.y));
          float sw2 = fbm(p * 25.0); col = mix(col, uSpotC * (0.85 + 0.3 * sw2), smoothstep(0.13, 0.07, ds) * uSpot); col = mix(col, uC1 * 1.05, smoothstep(0.16, 0.13, ds) * smoothstep(0.11, 0.13, ds) * 0.5 * uSpot); }
        vec3 N = normalize(vN); vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW); float ndl = dot(N, L); float mu = max(dot(N, V), 0.0);
        float diff = pow(max(ndl, 0.0), 0.85) * smoothstep(-0.06, 0.1, ndl) * ringShadow(vW, L);
        vec3 c = col * diff * 1.75 * (0.55 + 0.45 * pow(mu, 0.35));
        float fr = pow(1.0 - mu, 3.0); c += uHaze * fr * smoothstep(-0.15, 0.4, ndl) * 0.25;
        c += col * 0.004;
        gl_FragColor = vec4(c, 1.0); }` });
  const SAT = new THREE.Group(); scene.add(SAT);
  const RSAT = 10;
  const satTilt = new THREE.Group(); SAT.add(satTilt); satTilt.rotation.set(0.47, 0, 0.12);
  const satMat = mkGasMat({ c1: 0xc9ab78, c2: 0xe2cfa0, c3: 0x9a7c52, bf: 16, turb: 0.6, haze: 0x9fb3d8, kind: 1 });
  const satBody = new THREE.Mesh(new THREE.SphereGeometry(RSAT, 192, 96), satMat); satBody.scale.set(1, 0.902, 1); satTilt.add(satBody);
  const satRingMat = mkRingMat(1, 1.0); satRingMat.uniforms.uPR.value = RSAT;
  const SAT_RING = ringMesh(RSAT * 1.2, RSAT * 5.6, satRingMat); satTilt.add(SAT_RING);
  const satLook = (sun, o = {}) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.6 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95;
    SAT.updateMatrixWorld(true); const n = V3(0, 1, 0).applyQuaternion(satTilt.getWorldQuaternion(new THREE.Quaternion())); const c = SAT.getWorldPosition(V3());
    satMat.uniforms.uSun.value.copy(sun); satRingMat.uniforms.uSun.value.copy(sun); satRingMat.uniforms.uN.value.copy(n); satRingMat.uniforms.uC.value.copy(c);
    const u = satMat.uniforms; u.uRC.value.copy(c); u.uRN.value.copy(n); u.uRS.value = RSAT; u.uROp.value = o.ring ?? 1; satRingMat.uniforms.uOp.value = o.ring ?? 1; satRingMat.uniforms.uFr.value = o.fray ?? 0; return n; };
  // pluie d'anneau : lignes de champ (dipôle) de l'anneau intérieur vers les latitudes moyennes
  const ringRain = (t, a) => { satTilt.updateMatrixWorld(true); for (let i = 0; i < 90; i++) { const ang = rand(i * 2.7) * Math.PI * 2, Lr = 1.32 + rand(i * 1.9) * 0.18; const lmax = Math.acos(Math.sqrt(1 / Lr)) * (rand(i * 3.1) > 0.5 ? 1 : -1);
      for (let k = 0; k < 7; k++) { const ph = ((t * 0.18 + rand(i * 5.3)) + k * 0.018) % 1; const lam = lmax * ph; const r = Lr * Math.cos(lam) * Math.cos(lam) * RSAT;
        const p = satTilt.localToWorld(V3(r * Math.cos(lam) * Math.cos(ang), r * Math.sin(lam) * 0.902, r * Math.cos(lam) * Math.sin(ang)));
        E.dot(p, 0.14 * (1 - k / 8), new THREE.Color(0.6, 0.75, 1.0).multiplyScalar(a * (1 - k / 7) * Math.sin(ph * Math.PI) * 1.1)); } } };

  // ----------- JUN : Jupiter, Uranus, Neptune alignées -----------
  const JUN = new THREE.Group(); scene.add(JUN);
  const mkGiant = (pos, r, gas, kind, rIn, rOut, tilt, k) => { const g = new THREE.Group(); g.position.copy(pos); g.rotation.set(tilt[0], tilt[1], tilt[2]); JUN.add(g);
    const m = mkGasMat(gas); m.uniforms.uRK.value = kind; const b = new THREE.Mesh(new THREE.SphereGeometry(r, 160, 80), m); g.add(b);
    const rm = mkRingMat(kind, k); rm.uniforms.uPR.value = r; const ring = ringMesh(r * rIn, r * rOut, rm); g.add(ring); return { g, m, rm, r }; };
  const JUP = mkGiant(V3(0, 0, 0), 10, { c1: 0xd9c4a2, c2: 0xb07a4f, c3: 0xf1e6d2, bf: 22, turb: 1.6, spot: 1, spotC: 0xb2583a, haze: 0xa0b8e0 }, 2, 1.38, 1.83, [0.05, 0, 0.05], 2.2);
  const URA = mkGiant(V3(42, -2, -18), 4.2, { c1: 0xa8d8dc, c2: 0x93c9d0, c3: 0xc4e6e6, bf: 8, turb: 0.15, haze: 0xc8f0ff }, 3, 1.55, 2.06, [0.2, 0, 1.7], 1.6);
  const NEP = mkGiant(V3(74, 1, -40), 4.1, { c1: 0x3a62c8, c2: 0x2d4fa8, c3: 0x8fb0ee, bf: 10, turb: 0.8, spot: 0.8, spotC: 0x1a2a6a, haze: 0x9fc0ff }, 4, 1.65, 2.6, [0.35, 0, 0.3], 2.4);
  const junLook = (sun) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.7 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 1.0; JUN.updateMatrixWorld(true);
    [JUP, URA, NEP].forEach(P => { const n = V3(0, 1, 0).applyQuaternion(P.g.getWorldQuaternion(new THREE.Quaternion())); const c = P.g.getWorldPosition(V3());
      P.m.uniforms.uSun.value.copy(sun); P.rm.uniforms.uSun.value.copy(sun); P.rm.uniforms.uN.value.copy(n); P.rm.uniforms.uC.value.copy(c);
      const u = P.m.uniforms; u.uRC.value.copy(c); u.uRN.value.copy(n); u.uRS.value = P.r; u.uROp.value = 1; }); };

  // ----------- ICEF : blocs de glace et de roche dans l'anneau de Saturne (1 u = 1 m) -----------
  const ICEF = new THREE.Group(); scene.add(ICEF); ICEF.position.set(8000, 0, 0);
  const rockGeo = (det, seed, amp = 0.35) => { const sg = [6, 12, 20, 32, 48, 64][det]; const g = new THREE.SphereGeometry(1, sg, Math.round(sg * 0.75)); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)).normalize(); const k = 1 + amp * (f2(v.x * 1.6 + seed, v.y * 1.6 + v.z * 1.3) - 0.5) + amp * 0.4 * (f2(v.x * 5 + seed * 2, v.z * 5 - v.y * 3) - 0.5); p.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k); }
    g.computeVertexNormals(); return g; };
  const iceRockTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#b9bcc0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = rand(i * 1.3); g.fillStyle = v > 0.7 ? `rgba(240,244,250,${0.25 + rand(i) * 0.3})` : `rgba(${80 + v * 60},${76 + v * 55},${70 + v * 50},${0.12 + rand(i * 2) * 0.2})`; g.beginPath(); g.arc(rand(i * 3.1) * w, rand(i * 4.7) * h, 1 + rand(i * 5.9) * 9, 0, 7); g.fill(); } }, 1);
  const iceRockMat0 = new THREE.MeshPhysicalMaterial({ map: iceRockTex, color: 0xe8eef5, roughness: 0.5, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xbfd8ff), envMapIntensity: 0.3 });
  // glace sale procédurale (texture dans le repère de l'objet, relief calculé, diffusion sous-surface, givre brillant)
  const mkIceShader = () => new THREE.ShaderMaterial({ uniforms: { uL: { value: V3(0.75, 0.35, 0.55).normalize() }, uSat: { value: new THREE.Color(0.5, 0.42, 0.3) } },
    vertexShader: `varying vec3 vO; varying vec3 vW; varying vec3 vN; varying float vId;
      void main(){ vO = position; mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix; vId = fract(instanceMatrix[3][0] * 0.137 + instanceMatrix[3][2] * 0.071);
        #else
          vId = 0.37;
        #endif
        vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform vec3 uL; uniform vec3 uSat; varying vec3 vO; varying vec3 vW; varying vec3 vN; varying float vId;
      void main(){ vec3 q = vO * 2.2 + vId * 17.0; float big = fbm(q * 0.8); float det = fbm(q * 3.0); float fine = noise(q * 14.0);
        float dirt = smoothstep(0.45, 0.75, fbm(q * 1.3 + 4.0) + (vId - 0.5) * 0.3);
        vec3 ice = mix(vec3(0.70, 0.76, 0.82), vec3(0.88, 0.91, 0.95), det); vec3 grime = mix(vec3(0.30, 0.27, 0.24), vec3(0.45, 0.41, 0.36), det);
        vec3 col = mix(ice, grime, dirt * 0.75) * (0.85 + 0.2 * fine);
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, big * 1.2 + det * 0.5 + fine * 0.06, 0.9);
        vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(uL);
        float ndl = max(dot(Nb, L), 0.0); float wrap = clamp((dot(Nb, L) + 0.4) / 1.4, 0.0, 1.0);
        vec3 c = col * vec3(1.0, 0.97, 0.92) * ndl * 1.45 + col * uSat * 0.10 * (0.5 + 0.5 * Nb.y);
        c += vec3(0.25, 0.45, 0.6) * (wrap - ndl) * 0.35 * (1.0 - dirt);
        float sp = pow(max(dot(reflect(-L, Nb), V), 0.0), 60.0) * (1.0 - dirt) * (0.4 + 0.6 * step(0.6, fine)); c += vec3(1.0) * sp * 0.7;
        c += vec3(0.6, 0.75, 0.9) * pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.08 * ndl;
        gl_FragColor = vec4(c, 1.0); }` });
  const iceRockMat = mkIceShader(), iceHouseMat = mkIceShader();
  const NICE = 1400; const iceI = new THREE.InstancedMesh(rockGeo(2, 3.3), iceRockMat, NICE); ICEF.add(iceI);
  const ICEP = []; for (let i = 0; i < NICE; i++) { const big = Math.pow(rand(i * 7.1), 7); const s = 0.04 + big * 2.2 + rand(i * 3.9) * 0.06;
    const px = (rand(i * 1.7) - 0.5) * 140; ICEP.push({ x: px + (Math.abs(px + 1) < 4 && s > 0.5 ? 9 * Math.sign(px + 1.01) : 0), y: (rand(i * 2.3) - 0.5) * 7 * (0.3 + rand(i * 9.1)), z: -rand(i * 3.1) * 160 + 12, s, r: V3(rand(i), rand(i * 2), rand(i * 3)).multiplyScalar(6.28), w: V3(rand(i * 4) - 0.5, rand(i * 5) - 0.5, rand(i * 6) - 0.5).multiplyScalar(0.5), sq: 0.7 + rand(i * 8.7) * 0.5 }); }
  const HOUSE = { x: 2.6, y: 0.6, z: -30, s: 4.6 };   // le bloc « gros comme une maison » (≈ 10 m)
  const houseRock = new THREE.Mesh(rockGeo(5, 7.7, 0.42), iceHouseMat); ICEF.add(houseRock);
  const updIce = (t) => { ICEP.forEach((p, i) => { EU.set(p.r.x + p.w.x * t, p.r.y + p.w.y * t, p.r.z + p.w.z * t); Q.setFromEuler(EU); M.compose(V3(p.x + Math.sin(t * 0.1 + i) * 0.3, p.y, p.z + t * 0.6 * ((i % 5) / 5 - 0.4)), Q, V3(p.s, p.s * p.sq, p.s)); iceI.setMatrixAt(i, M); }); iceI.instanceMatrix.needsUpdate = true;
    houseRock.position.set(HOUSE.x, HOUSE.y, HOUSE.z); houseRock.scale.set(HOUSE.s, HOUSE.s * 0.85, HOUSE.s * 1.1); houseRock.rotation.set(0.3 + t * 0.03, 0.8 + t * 0.05, 0.1); };
  const satFar = new THREE.Mesh(new THREE.SphereGeometry(600, 128, 64), satMat); satFar.scale.set(1, 0.902, 1); ICEF.add(satFar); satFar.position.set(-500, -80, -2600);
  const iceLook2 = (sun) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.5 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 1.0;
    L.key.color.setRGB(1.0, 0.97, 0.92); L.key.intensity = 2.6; L.key.position.copy(sun).multiplyScalar(200).add(cam.position); L.key.target.position.copy(cam.position); L.hemi.color.setRGB(0.55, 0.45, 0.32); L.hemi.groundColor.setRGB(0.02, 0.02, 0.03); L.hemi.intensity = 0.18;
    satMat.uniforms.uSun.value.copy(sun); satMat.uniforms.uROp.value = 0; iceRockMat.uniforms.uL.value.copy(sun); iceHouseMat.uniforms.uL.value.copy(sun); };
  const iceDust = (t, n = 2500) => { const c = cam.position; for (let i = 0; i < n; i++) { const x = (rand(i * 1.31) - 0.5) * 60, y = (rand(i * 2.17) - 0.5) * 5, z = -rand(i * 3.71) * 90 + 8; E.dot(V3(x + ICEF.position.x, y, z + ((t * 0.4 * (i % 3)) % 6)), 0.012 + 0.02 * rand(i * 5.3), new THREE.Color(0.32, 0.31, 0.29).multiplyScalar(0.6 + 0.4 * rand(i * 6.1))); } };

  // ----------- EM : Terre et Lune (comparaison de distance) -----------
  const EM = new THREE.Group(); scene.add(EM); EM.position.set(0, 0, -9000);
  const emEarth = new THREE.Group(); EM.add(emEarth); emEarth.position.set(0, -30, 0); emEarth.scale.setScalar(0.33);
  emEarth.add(new THREE.Mesh(new THREE.SphereGeometry(R, 96, 48), earthMat), new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 64, 32), cloudMat), new THREE.Mesh(new THREE.SphereGeometry(R * 1.045, 64, 32), atmoMat));
  const emMoon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 64, 32), moonMat); EM.add(emMoon); emMoon.position.set(0, 30, 0);

  // ----------- AST : astéroïde qui frôle la Terre et se brise (dans EARTH) -----------
  const astTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#6e6760'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const v = rand(i * 1.7); g.fillStyle = `rgba(${60 + v * 90},${55 + v * 82},${50 + v * 72},${0.2 + rand(i) * 0.4})`; g.beginPath(); g.arc(rand(i * 3.3) * w, rand(i * 4.1) * h, 1 + rand(i * 5.1) * 12, 0, 7); g.fill(); }
    for (let i = 0; i < 60; i++) { const x = rand(i * 9.1) * w, y = rand(i * 8.3) * h, r = 4 + rand(i * 7.7) * 22; g.strokeStyle = 'rgba(20,18,16,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.fillStyle = 'rgba(15,13,12,0.35)'; g.beginPath(); g.arc(x + 1, y + 1, r * 0.8, 0, 7); g.fill(); } }, 1);
  const astMat = new THREE.MeshStandardMaterial({ map: astTex, color: 0xffffff, roughness: 0.95, metalness: 0.02, envMapIntensity: 0.2 });
  const AST = new THREE.Mesh(rockGeo(5, 2.2, 0.55), astMat); EARTH.add(AST); AST.visible = false;
  const NFR = 900; const fragI = new THREE.InstancedMesh(rockGeo(1, 5.5, 0.5), astMat, NFR); fragI.frustumCulled = false; EARTH.add(fragI); fragI.visible = false;
  const FR = []; for (let i = 0; i < NFR; i++) FR.push({ s: 0.015 + Math.pow(rand(i * 3.3), 4) * 0.22, dv: V3(rand(i * 1.1) - 0.5, (rand(i * 1.2) - 0.5) * 0.25, rand(i * 1.3) - 0.5), lag: rand(i * 2.9), r: V3(rand(i * 4), rand(i * 5), rand(i * 6)).multiplyScalar(6.28) });
  // trajectoire : arrive de loin, passe à ~1,6 R (sous la limite de Roche), les débris s'étirent le long de l'orbite
  const astPath = (u) => { const a = lerp(-1.25, 1.9, u); const r = R * (1.62 + 1.6 * Math.pow(Math.max(0, -a + 0.2) * 0.8, 1.6)); return V3(Math.cos(a) * r, 0.9 - u * 0.9, Math.sin(a) * r); };

  // ----------- éclats lumineux (cratères, météores) -----------
  const craters = []; for (let i = 0; i < 21; i++) craters.push({ la: (rand(i * 3.7) - 0.5) * 54, lo: -50 + rand(i * 5.9) * 110 });

  // ======================= helpers =======================
  [L.key, L.rim].forEach(l => { if (!l.target.parent) scene.add(l.target); });
  const GROUPS = { EARTH, MTN, CITY, MOON, FOREST, SAT, JUN, ICEF, EM };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); water.visible = names.includes('CITY') || names.includes('SEA'); sky.visible = true; };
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
  const tagP = (v, s, a = 1, dy = -70, size = 28, col = '#ffffff') => { const [x, y, z] = E.proj(v); if (z > 1) return; label(clamp(x, 160, 920), y + dy, s, a, size, col); };
  const latLineW = (lat, h = 1.006) => { spin.updateMatrixWorld(true); const a = []; for (let i = 0; i <= 240; i++) { const o = i / 240 * Math.PI * 2; a.push(spin.localToWorld(V3(Math.cos(lat * DEG) * Math.sin(o), Math.sin(lat * DEG), Math.cos(lat * DEG) * Math.cos(o)).multiplyScalar(R * h))); } return a; };
  const sunRel = (n, dec, az = 0.0) => { const p1 = new THREE.Vector3().crossVectors(n, V3(0, 0, 1)).normalize(); const p2 = new THREE.Vector3().crossVectors(n, p1).normalize();
    return n.clone().multiplyScalar(Math.sin(dec * DEG)).add(p1.multiplyScalar(Math.cos(dec * DEG) * Math.cos(az))).add(p2.multiplyScalar(Math.cos(dec * DEG) * Math.sin(az))).normalize(); };
  const earthSun = (s, o = {}) => { earthLook({ sun: s, city: o.city ?? 0.3, amb: o.amb ?? 0.004 }); ringEMat.uniforms.uSun.value.copy(s); };
  // soleil placé par rapport à la caméra (cd = direction Terre → caméra) : az = décalage autour de l'axe de l'anneau, dec = hauteur au-dessus du plan de l'anneau
  const sunCam = (n, dec, cd, az = 0.9) => { const p = cd.clone().normalize().sub(n.clone().multiplyScalar(cd.clone().normalize().dot(n))).normalize().applyAxisAngle(n, az); return n.clone().multiplyScalar(Math.sin(dec * DEG)).add(p.multiplyScalar(Math.cos(dec * DEG))).normalize(); };
  const keyFromSun = (s, k = 1.8) => { L.key.position.copy(s).multiplyScalar(300); L.key.target.position.set(0, 0, 0); L.key.target.updateMatrixWorld(); L.key.color.setRGB(1, 0.97, 0.92); L.key.intensity = k; L.hemi.color.setRGB(0.15, 0.2, 0.3); L.hemi.groundColor.setRGB(0, 0, 0); L.hemi.intensity = 0.12; };
  // ville : vue sur la mer (le sud est vers +z), arche au-dessus de l'horizon
  const cityNightMix = (day) => { seaUni.uNight.value = 1 - smooth(0.1, 0.6, day); waterMat.uniforms.uTop.value.setRGB(lerp(0.02, 0.12, day), lerp(0.03, 0.24, day), lerp(0.05, 0.45, day)); waterMat.uniforms.uHor.value.setRGB(lerp(0.05, 0.62, day), lerp(0.05, 0.68, day), lerp(0.07, 0.78, day)); };
  const cityLookAt = (o) => { cityLook(0, 'day'); const r = skyAt({ yaw: Math.PI, ...o }); cityNightMix(r.day); E.renderer.toneMappingExposure = lerp(1.25, 0.92, r.day); return r; };

  // ======================= temps (calés sur la voix) =======================
  const T = {
    saturne1: at('Saturne'), leve: at('Lève'), france: at('France'), arche: at('arche'), traverser: at('traverser'), ciel1: atN('ciel', 0), de0: atN('De', 0), jour: at('jour'), nuit: at('nuit'),
    elle: at('Elle'), leverait: at('lèverait'), coucherait: at('coucherait'), mais0: atN('Mais', 0), equ1: atN("l'équateur", 0), trait: at('trait'), monte: at('monte'), ciel2: atN('ciel', 1),
    pour: at('Pour'), regarde: at('regarde'), ses: at('Ses'), n282: at('282'), km: at('kilomètres'), presque: at('Presque'), quarts: at('quarts'), distance: at('distance'), terre2: atN('Terre', 1), lune1: atN('Lune', 0),
    pourtant: at('pourtant'), n10: at('10'), epais: at("d'épaisseur"), des0: at('Des', 29), milliards: at('milliards'), glace: at('glace'), roche: at('roche'), poussiere: at('poussière'), blocs: at('blocs'), maison: at('maison'),
    chez: at('Chez'), tournerait: at('tournerait'), equ2: atN("l'équateur", 1), ombre: at('ombre'), moitie: at('moitié'), hiver1: at("l'hiver"), resultat: at('Résultat'), froids: at('froids'), nord: at('nord'), sud: at('sud'),
    et3: at('Et', 45), satellites: at('satellites'), eviter: at('éviter'), debris1: atN('débris', 0), mais1: atN('Mais', 1), rebond: at('rebondissement'), anneau1: at('anneau', 51), il: at('Il', 51.9), n466: at('466'),
    asteroide: at('astéroïde'), brise: at('brisé'), pres: at('près'), des1: at('Des', 57), n21: at('21'), crateres: at('cratères'), equ3: atN("l'équateur", 2), exactement: at('Exactement'), debris2: atN('débris', 1), retombes: at('retombés'),
    auj: at("Aujourd'hui"), lune2: atN('Lune', 1), empecherait: at('empêcherait'), durer: at('durer'), et5: at('Et', 68.8), saturne3: atN('Saturne', 2), perdre: at('perdre'), n100: at('100'), n300: at('300'),
    le: at('Le', 72.5), fou: at('fou'), jupiter: at('Jupiter'), uranus: at('Uranus'), neptune: at('Neptune'), anneaux4: at('anneaux', 76), discrets: at('discrets'),
    alors: at('Alors'), anneau5: at('anneau', 79), magnifique: at('magnifique'), flippant: at('flippant'), envoie: at('Envoie'), abonne: at('abonne-toi'),
  };
  const HOOK_TILT = 0.38; const s0cd = V3(-0.35, 0.55, 1);

  const shots = [
    // 1 — ACCROCHE : la Terre entourée d'un anneau, vue de l'espace
    { name: 'terre-anneau', start: 0, noFlash: true,
      update(t, lt, k) { show('EARTH'); const n = setEarth(HOOK_TILT, 2.2 + t * 0.03); const u = easeIO(clamp(t / T.leve)); const cd = V3(lerp(-0.5, -0.32, u), lerp(0.5, 0.38, u), 1);
        const s = sunCam(n, 16, cd, 0.6); earthSun(s); ringE(1, s); cloudMat.uniforms.uT.value = t; camDir(cd, lerp(R * 9.2, R * 8.2, u), V3(0, 0, 0), 42); },
      hud(t) { fadeBlack(1 - t / 0.45); } },
    // 2 — LÈVE LES YEUX : bord de mer en France, la caméra monte de la mer vers l'arche
    { name: 'leve-yeux', start: T.leve, filter: dipIn(0.35),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLookAt({ H: 114 * DEG, dec: 18, ringK: 1.6 }); const u = easeIO(smooth(T.leve, T.traverser + 0.4, t));
        const p = V3(lerp(-30, -14, k), 9, COAST_Z + 25); const tg = p.clone().add(V3(lerp(0.25, 0.8, u), lerp(-0.02, 0.36, u), lerp(1, 0.6, u))); look(p, tg, 52); followSky(); skyRing.position.copy(cam.position); },
      hud(t) {} },
    // 3 — DE JOUR COMME DE NUIT : accéléré du jour à la nuit, l'arche ne bouge pas
    { name: 'jour-nuit', start: T.de0, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; const H = lerp(40, 215, easeIO(k)) * DEG; cityLookAt({ H, dec: 18, ringK: 1.6 }); const s = easeIO(k);
        look(V3(lerp(-330, -310, s), 150, lerp(30, 40, s)), V3(260, 210, 760), 52); followSky(); skyRing.position.copy(cam.position); },
      hud(t) {} },
    // 4 — ELLE NE SE LÈVERAIT JAMAIS : nuit en forêt, les étoiles tournent, l'anneau reste immobile
    { name: 'filé-étoiles', start: T.elle, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0, 0, 'night'); const H = (140 + lt * 8) * DEG; skyAt({ H, dec: 18, yaw: 0.25, ringK: 1.6 }); setEnv({ L: V3(0.2, 0.5, -0.6), LC: [0.10, 0.11, 0.15], amb: [0.035, 0.042, 0.06], fog: [0.02, 0.025, 0.04], fogD: [80, 900] });
        trails(H, lerp(0.02, 0.35, easeIO(k)), 0.9); E.renderer.toneMappingExposure = 1.15; const s = easeIO(k);
        look(V3(GR.x + lerp(-1, 1, s), fH(0, 7) + 2.2, 8).add(FO), V3(GR.x - 10, fH(0, -40) + lerp(30, 34, s), -60).add(FO), 52); followSky(); skyRing.position.copy(cam.position); TRAIL.position.copy(cam.position); },
      hud(t) {} },
    // 5 — À L'ÉQUATEUR : un trait fin qui monte tout droit depuis l'horizon de l'océan
    { name: 'equateur', start: T.mais0, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SEA'); ENV.uT.value = t; water.position.y = 0; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uGlit.value = 1;
        const r = skyAt({ lat: 0.35, yaw: -Math.PI / 2, H: 86 * DEG, dec: 20, ringK: 3.0, fogD: [400, 2400] }); waterMat.uniforms.uTop.value.setRGB(0.10, 0.16, 0.32); waterMat.uniforms.uHor.value.setRGB(0.7, 0.55, 0.5); waterMat.uniforms.uSharp.value = 120;
        const u = easeIO(smooth(T.monte - 0.2, T.ciel2 + 0.3, t)); look(V3(0, 4, lerp(0, -12, k)), V3(lerp(0.0, 0.0, u), 4 + lerp(0.08, 0.9, u), -1 - lerp(0, -0.4, u)).add(V3(0, 0, lerp(0, -12, k))), 50); followSky(); skyRing.position.copy(cam.position); },
      hud(t) {} },
    // 6 — REGARDE SATURNE
    { name: 'saturne', start: T.pour, filter: dipIn(0.4),
      update(t, lt, k) { show('SAT'); const sun = V3(0.6, 0.22, 0.75).normalize(); satLook(sun); satMat.uniforms.uT.value = t; const s = easeIO(k);
        camDir(V3(lerp(-0.6, -0.42, s), lerp(0.2, 0.26, s), 1), lerp(RSAT * 8.6, RSAT * 7.6, s), V3(0, 0, 0), 40); },
      hud(t) {} },
    // 7 — 282 000 KM : vue plongeante, une règle part de la planète jusqu'aux anneaux les plus ténus
    { name: 'saturne-mesure', start: T.ses, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SAT'); const sun = V3(1, 0.3, 0.2).normalize(); const n = satLook(sun); satMat.uniforms.uT.value = t; const s = easeIO(k);
        camDir(V3(lerp(-0.3, -0.2, s), 1.0, lerp(0.45, 0.5, s)), lerp(RSAT * 13.5, RSAT * 14.5, s), V3(0, 0, 0), 42);
        satTilt.updateMatrixWorld(true); const g = smooth(T.n282 - 0.4, T.km, t); const a = satTilt.localToWorld(V3(-RSAT * 1.02, 0, 0)), b = satTilt.localToWorld(V3(-RSAT * 4.85, 0, 0));
        if (g > 0) E.line3(0, [a, a.clone().lerp(b, g)], 0xffd890, 0.9, 1); },
      hud(t) { satTilt.updateMatrixWorld(true); const b = satTilt.localToWorld(V3(-RSAT * 4.85, 0, 0)); const m = satTilt.localToWorld(V3(-RSAT * 2.9, 0, 0)); tagP(m, '282 000 km', ease((t - T.n282) / 0.4) * 0.95, -60, 34, '#ffe1a0'); } },
    // 8 — LES TROIS QUARTS DE LA DISTANCE TERRE–LUNE
    { name: 'terre-lune', start: T.presque, filter: dipIn(0.35),
      update(t, lt, k) { show('EM'); const sun = V3(0.8, 0.2, 0.6).normalize(); earthLook({ sun, city: 0.3 }); ringE(0); RSH.uROp.value = 0; moonUni.uSun.value.copy(sun); moonUni.uOn.value = 1; moonUni.uAmb.value = 0.0; cloudMat.uniforms.uT.value = t;
        emEarth.rotation.y = 1 + t * 0.05; const s = easeIO(k); const c = EM.position.clone(); look(c.clone().add(V3(lerp(-12, -8, s), -3, lerp(102, 96, s))), c.clone().add(V3(1.5, -3, 0)), 46);
        const e = EM.localToWorld(V3(0, -30, 0)), m = EM.localToWorld(V3(0, 30, 0)); const g0 = smooth(T.presque - 0.2, T.quarts, t), g1 = smooth(T.quarts, T.distance + 0.3, t);
        E.line3(0, [e.clone().add(V3(9, 3.6, 0)), m.clone().add(V3(9, -1.2, 0))], 0xbfd8ff, 0.55, g0);
        if (g1 > 0) E.line3(1, [e.clone().add(V3(10.5, 3.6, 0)), e.clone().add(V3(10.5, 3.6, 0)).lerp(m.clone().add(V3(10.5, -1.2, 0)), 0.734 * g1)], 0xffd890, 0.95, 1); },
      hud(t) { const e = EM.localToWorld(V3(0, -30, 0)), m = EM.localToWorld(V3(0, 30, 0)); tagP(e, 'Terre', ease((t - T.terre2) / 0.3) * 0.9, 110, 28); tagP(m, 'Lune', ease((t - T.lune1) / 0.3) * 0.9, -70, 28);
        label(540, 470, 'anneaux de Saturne ≈ 3/4 de la distance Terre – Lune', ease((t - T.quarts) / 0.4) * 0.9, 28, '#ffe1a0'); } },
    // 9 — 10 MÈTRES D'ÉPAISSEUR : les anneaux vus par la tranche
    { name: 'tranche', start: T.pourtant, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SAT'); const sun = V3(0.8, 0.45, 0.4).normalize(); satLook(sun); satMat.uniforms.uT.value = t; satTilt.updateMatrixWorld(true); const n = V3(0, 1, 0).applyQuaternion(satTilt.getWorldQuaternion(new THREE.Quaternion()));
        const el = lerp(0.12, 0.004, easeIO(smooth(T.pourtant, T.n10, t))); const side = new THREE.Vector3().crossVectors(n, V3(1, 0, 0)).normalize(); const dir = side.clone().multiplyScalar(Math.cos(el)).add(n.clone().multiplyScalar(Math.sin(el))).applyAxisAngle(n, -0.5 + lt * 0.02);
        camDir(dir, RSAT * lerp(6.8, 6.3, k), V3(0, 0, 0), 40); cam.up.copy(n); cam.lookAt(0, 0, 0); },
      hud(t) { label(540, 470, '≈ 10 m d\'épaisseur', ease((t - T.n10) / 0.4) * 0.95, 36, '#ffe1a0'); } },
    // 10 — DES MILLIARDS DE MORCEAUX : vol au milieu des blocs de glace, jusqu'au bloc « gros comme une maison »
    { name: 'blocs-glace', start: T.des0, filter: dipIn(0.35),
      update(t, lt, k) { show('ICEF'); const sun = V3(0.75, 0.35, 0.55).normalize(); iceLook2(sun); updIce(t); iceDust(t); const s = easeIO(k); const o = ICEF.position;
        look(o.clone().add(V3(lerp(-1.5, -1.0, s), lerp(1.6, 1.4, s), lerp(16, 3, s))), o.clone().add(V3(lerp(-0.5, HOUSE.x, s), lerp(0.2, HOUSE.y, s), lerp(-20, HOUSE.z, s))), 44); },
      hud(t) { tagP(ICEF.position.clone().add(V3(HOUSE.x, HOUSE.y + HOUSE.s * 0.9, HOUSE.z)), 'bloc ≈ 10 m : une maison', ease((t - T.maison) / 0.3) * 0.9, -40, 28, '#ffe1a0'); } },
    // 11 — CHEZ NOUS, AU-DESSUS DE L'ÉQUATEUR ; L'OMBRE TOMBE SUR L'HÉMISPHÈRE EN HIVER
    { name: 'equateur-ombre', start: T.chez, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const n = setEarth(0.42, 1.1 + t * 0.02); const dec = lerp(0, -23.4, easeIO(smooth(T.ombre - 0.1, T.hiver1, t))); const cd = s0cd; const s = sunCam(n, dec, cd, 0.75); earthSun(s); ringE(1, s); cloudMat.uniforms.uT.value = t;
        const a = smooth(T.tournerait, T.equ2 + 0.3, t) * (1 - smooth(T.ombre, T.ombre + 0.6, t)); if (a > 0.01) E.line3(0, latLineW(0, 1.012), 0xffd890, 0.8 * a, 1);
        const u = easeIO(k); camDir(cd, lerp(R * 6.6, R * 5.6, u), V3(0, 0, 0), 42); },
      hud(t) { label(540, 470, 'équateur', ease((t - T.equ2) / 0.3) * (1 - ease((t - T.ombre) / 0.4)) * 0.9, 32, '#ffe1a0'); tagP(spin.localToWorld(latlon(42, 40).multiplyScalar(R)), 'hiver', ease((t - T.hiver1) / 0.4) * 0.95, -80, 34, '#bfe4ff'); } },
    // 12 — DES HIVERS PLUS FROIDS : vallée enneigée sous l'arche, la neige tombe
    { name: 'hiver', start: T.resultat, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0, 1, 'last'); const r = skyAt({ lat: 46, yaw: 0.15, H: -0.35, dec: -23.4, ringK: 2.2, fogD: [60, 800] });
        ENV.uLC.value.multiplyScalar(0.5); L.key.intensity *= 0.5; E.renderer.toneMappingExposure = 1.0; fUni.uSnow.value = 1; const s = easeIO(k);
        look(V3(GR.x + lerp(-2, 1, s), fH(0, 7) + lerp(2.0, 3.5, s), 8).add(FO), V3(GR.x - 8, fH(0, -40) + lerp(26, 34, s), -60).add(FO), 50); snowFall(t, 2200, 1.1, 0.035, 22, 0xb8c0cc, 0.5); followSky(); skyRing.position.copy(cam.position); },
      hud(t) {} },
    // 13 — LES SATELLITES DEVRAIENT ÉVITER CE CHAMP DE DÉBRIS
    { name: 'satellite', start: T.et3, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const n = setEarth(0.0, 0.6 + t * 0.01); const s = sunCam(n, 18, V3(0.3, 0.4, 1.0), 0.35); earthSun(s); ringE(1, s); cloudMat.uniforms.uT.value = t; keyFromSun(s, 2.2);
        const sp = V3(R * 0.1, R * 0.12, R * 1.85); BIGSAT.visible = true; BIGSAT.position.copy(sp); BIGSAT.scale.setScalar(0.16); BIGSAT.rotation.set(0.3, 0.4 + lt * 0.05, 0.1);
        fragI.visible = true; FR.forEach((f, i) => { const a0 = (rand(i * 1.7) - 0.5) * 0.35 + 0.05 + t * 0.006 * (1 + rand(i) * 0.3), rr = R * (1.62 + rand(i * 2.3) * 0.5); EU.set(f.r.x + t * 0.3, f.r.y, f.r.z + t * 0.2); Q.setFromEuler(EU);
          M.compose(V3(Math.sin(a0) * rr, (rand(i * 3.9) - 0.5) * 0.05, Math.cos(a0) * rr), Q, V3(1, 1, 1).multiplyScalar(f.s * 0.4)); fragI.setMatrixAt(i, M); }); fragI.instanceMatrix.needsUpdate = true;
        const u = easeIO(k); look(sp.clone().add(V3(lerp(1.3, 0.9, u), lerp(1.6, 1.3, u), lerp(2.6, 2.2, u))), sp.clone().add(V3(-0.4, -0.9, -1.6)), 44); },
      hud(t) {} },
    // 14 — REBONDISSEMENT : la Terre a peut-être déjà eu un anneau (il apparaît, fantomatique)
    { name: 'rebond', start: T.mais1, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('EARTH'); const n = setEarth(0.3, 3.4 + t * 0.03); const cd = V3(0.4, 0.35, 1); const s = sunCam(n, 10, cd, 0.85); earthSun(s, { city: 0 }); cloudMat.uniforms.uT.value = t; const g = smooth(T.anneau1 - 0.2, T.anneau1 + 0.7, t); ringE(g * 0.6, s);
        const u = easeIO(k); camDir(cd, lerp(R * 3.6, R * 7.5, u), V3(0, 0, 0), 42); },
      hud(t) {} },
    // 15 — IL Y A 466 MILLIONS D'ANNÉES : un astéroïde frôle la Terre et se brise
    { name: 'asteroide', start: T.il, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const n = setEarth(0.0, 0.5 + t * 0.02); const s = V3(0.55, 0.3, 0.8).normalize(); earthSun(s, { city: 0 }); ringE(0); cloudMat.uniforms.uT.value = t; keyFromSun(s, 2.4);
        const u = clamp((t - T.n466 + 0.3) / (T.des1 - T.n466 + 0.3)); const ub = (T.brise - T.n466 + 0.3) / (T.des1 - T.n466 + 0.3); const p = astPath(Math.min(u, ub));
        AST.visible = u < ub + 0.01; AST.position.copy(p); const st = 1 + smooth(ub - 0.18, ub, u) * 0.5; AST.scale.set(0.85 * st, 0.85 / Math.sqrt(st), 0.85 / Math.sqrt(st)); AST.lookAt(V3(0, 0, 0)); AST.rotateY(Math.PI / 2); AST.rotation.z += t * 0.2;
        if (u > ub) { fragI.visible = true; const w = u - ub; FR.forEach((f, i) => { const q = astPath(clamp(ub + w * (0.25 + 1.1 * f.lag))); q.add(f.dv.clone().multiplyScalar(w * 9)); EU.set(f.r.x + t * 2, f.r.y + t, f.r.z); Q.setFromEuler(EU); M.compose(q, Q, V3(1, 1, 1).multiplyScalar(f.s * 3.6)); fragI.setMatrixAt(i, M); }); fragI.instanceMatrix.needsUpdate = true;
          for (let i = 0; i < 1400; i++) { const q = astPath(clamp(ub + w * (0.1 + 1.3 * rand(i * 3.1)))); q.add(V3(rand(i) - 0.5, (rand(i * 2) - 0.5) * 0.3, rand(i * 3) - 0.5).multiplyScalar(w * 10)); E.dot(q, 0.035, new THREE.Color(0.32, 0.29, 0.26).multiplyScalar(1.2 - w)); } }
        const fl = u > ub ? Math.exp(-(u - ub) * 25) : 0; if (fl > 0.01) E.dot(p, 0.25 + (1 - fl) * 0.4, new THREE.Color(1, 0.9, 0.75).multiplyScalar(fl * 0.8));
        const c = V3(R * 0.6, 0, R * 0.3); look(V3(R * lerp(1.0, 0.6, easeIO(k)), R * 1.9, R * lerp(7.4, 7.0, easeIO(k))), c, 46); shake(t, t > T.brise ? 0.6 * Math.exp(-(t - T.brise) * 3) : 0); },
      hud(t) { label(540, 470, 'il y a 466 millions d\'années', ease((t - T.n466) / 0.4) * 0.9, 34, '#ffe1a0'); } },
    // 16 — 21 CRATÈRES, TOUS PROCHES DE L'ÉQUATEUR
    { name: 'crateres', start: T.des1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); const n = setEarth(0.25, 0.25 + t * 0.012); const cd = V3(0.15, 0.1, 1).applyAxisAngle(V3(0, 1, 0), 0.5); const s = sunCam(n, 6, cd, 0.55); earthSun(s, { city: 0 }); ringE(0); cloudMat.uniforms.uT.value = t; cloudS.visible = false;
        const bandA = smooth(T.n21 - 0.3, T.n21 + 0.5, t); [30, -30].forEach((la, j) => E.line3(j, latLineW(la, 1.006), 0xffd890, 0.55 * bandA, 1));
        craters.forEach((c, i) => { const ti = T.n21 + i * (T.equ3 - T.n21) / 21; const a = smooth(ti, ti + 0.15, t); if (a <= 0) return; const p = spin.localToWorld(latlon(c.la, c.lo).multiplyScalar(R * 1.004)); const nn = p.clone().normalize();
          E.dot(p, 0.16 * a, new THREE.Color(1, 0.62, 0.3).multiplyScalar(a)); E.ring(i, p, 0.25 + 0.6 * clamp((t - ti) * 2), 0xffb070, 0.8 * (1 - clamp((t - ti) * 1.2)), nn); });
        const u = easeIO(k); camDir(cd, lerp(R * 5.0, R * 4.6, u), V3(0, 0, 0), 42); },
      hud(t) { label(540, 470, '21 cratères près de l\'équateur', ease((t - T.crateres) / 0.4) * 0.9, 32, '#ffe1a0'); } },
    // 17 — EXACTEMENT LÀ OÙ LES DÉBRIS SERAIENT RETOMBÉS : des débris tombent de l'anneau vers l'équateur
    { name: 'retombees', start: T.exactement, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const n = setEarth(0.25, 0.4 + t * 0.012); const cd = V3(-0.5, 0.45, 1); const s = sunCam(n, 8, cd, 0.8); earthSun(s, { city: 0 }); ringE(0.55, s); cloudMat.uniforms.uT.value = t; eqG.updateMatrixWorld(true);
        const a = smooth(T.exactement, T.debris2 + 0.4, t);
        for (let i = 0; i < 70; i++) { const ph = ((t - T.exactement) * 0.32 + rand(i * 2.1)) % 1; const ang = rand(i * 5.7) * 6.28 + ph * 0.8;
          for (let j = 0; j < 9; j++) { const pp = clamp(ph - j * 0.012); const r = lerp(1.6, 1.0, pp * pp) * R; const p = eqG.localToWorld(V3(Math.sin(ang + pp * 0.8) * r, (rand(i * 9.3) - 0.5) * 0.4 * (1 - pp), Math.cos(ang + pp * 0.8) * r));
            const hot = smooth(1.12, 1.02, r / R); E.dot(p, (0.1 + hot * 0.12) * (1 - j / 10), new THREE.Color().setRGB(lerp(0.5, 1.0, hot), lerp(0.47, 0.6, hot), lerp(0.42, 0.3, hot)).multiplyScalar(a * (1 - j / 9) * (0.5 + hot))); } }
        const u = easeIO(k); camDir(cd, lerp(R * 7.0, R * 6.4, u), V3(0, 0, 0), 42); },
      hud(t) {} },
    // 18 — NOTRE LUNE EMPÊCHERAIT UN GRAND ANNEAU DE DURER : la Lune passe, l'anneau se disperse
    { name: 'lune-disperse', start: T.auj, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH', 'MOON'); const n = setEarth(0.3, 2.0 + t * 0.03); const s = sunCam(n, 12, V3(-0.4, 0.4, 1), 0.9); earthSun(s); ringE(1, s); cloudMat.uniforms.uT.value = t;
        const fr = easeIO(smooth(T.empecherait, T.durer + 0.6, t)); ringEMat.uniforms.uFr.value = fr; ringEMat.uniforms.uT.value = t; RSH.uROp.value = 1 - fr * 0.6;
        MOON.position.set(lerp(95, 55, easeIO(k)), 10, lerp(-120, -70, easeIO(k))); MOON.scale.setScalar(0.45); moonUni.uSun.value.copy(s); moonUni.uOn.value = 1; moonUni.uAmb.value = 0;
        for (let i = 0; i < 900; i++) { const ang = rand(i * 1.3) * 6.28 + t * 0.03, r = R * (1.6 + rand(i * 2.7) * 1.1 + fr * rand(i * 4.1) * 1.8); E.dot(eqG.localToWorld(V3(Math.sin(ang) * r, (rand(i * 3.3) - 0.5) * fr * 3, Math.cos(ang) * r)), 0.05, new THREE.Color(0.42, 0.39, 0.35).multiplyScalar(fr * 0.8)); }
        const u = easeIO(k); look(V3(lerp(-34, -24, u), 40, lerp(100, 92, u)), V3(lerp(10, 16, u), 0, -14), 44); },
      hud(t) {} },
    // 19 — SATURNE POURRAIT PERDRE LES SIENS : pluie d'anneau qui tombe dans la planète
    { name: 'pluie-anneau', start: T.et5, filter: dipIn(0.35),
      update(t, lt, k) { show('SAT'); const sun = V3(0.9, 0.2, 0.5).normalize(); const fade = smooth(T.n100, T.n300 + 0.8, t); satLook(sun, { ring: 1 - fade * 0.55 }); satMat.uniforms.uT.value = t; ringRain(t, smooth(T.perdre - 0.3, T.perdre + 0.3, t));
        const u = easeIO(k); camDir(V3(lerp(0.5, 0.35, u), lerp(0.16, 0.24, u), 1), lerp(RSAT * 7.5, RSAT * 6.6, u), V3(0, 0, 0), 42); },
      hud(t) { label(540, 470, 'dans 100 à 300 millions d\'années ?', ease((t - T.n100) / 0.4) * 0.9, 32, '#ffe1a0'); } },
    // 20 — JUPITER, URANUS ET NEPTUNE ONT AUSSI DES ANNEAUX
    { name: 'geantes', start: T.le, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('JUN'); const sun = V3(-0.85, 0.25, 0.45).normalize(); junLook(sun); [JUP, URA, NEP].forEach(P => { P.m.uniforms.uT.value = t; });
        const K = [[T.le, JUP, 6.6, V3(-0.2, 0.18, 1)], [T.uranus - 0.15, URA, 7.4, V3(-0.3, 0.2, 1)], [T.neptune - 0.15, NEP, 7.6, V3(-0.25, 0.15, 1)]];
        const pose = (P, d, dir) => { const c = P.g.getWorldPosition(V3()); return [c.clone().add(dir.clone().normalize().multiplyScalar(P.r * d)), c]; };
        let [p, c] = pose(K[0][1], K[0][2], K[0][3]);
        for (let i = 1; i < 3; i++) { const u = easeIO(smooth(K[i][0], K[i][0] + 0.55, t)); if (u > 0) { const [p2, c2] = pose(K[i][1], K[i][2], K[i][3]); p = p.clone().lerp(p2, u); c = c.clone().lerp(c2, u); } }
        const w = easeIO(smooth(T.anneaux4 - 0.2, T.alors, t)); if (w > 0) { const nc = NEP.g.getWorldPosition(V3()); p.lerp(nc.clone().add(V3(-0.25, 0.3, 1).normalize().multiplyScalar(NEP.r * 10.5)), w); }
        p.add(V3(0, 0, 0.6 * Math.sin(t * 0.3))); look(p, c, 42); },
      hud(t) { const a = 1 - ease((t - T.anneaux4) / 0.4); tagP(JUP.g.getWorldPosition(V3()).add(V3(0, 10, 0)), 'Jupiter', ease((t - T.jupiter) / 0.3) * a * 0.9, -60, 30); tagP(URA.g.getWorldPosition(V3()).add(V3(0, 4.5, 0)), 'Uranus', ease((t - T.uranus) / 0.3) * a * 0.9, -60, 30);
        tagP(NEP.g.getWorldPosition(V3()).add(V3(0, 4.5, 0)), 'Neptune', ease((t - T.neptune) / 0.3) * a * 0.9, -60, 30); } },
    // 21 — UN ANNEAU DANS LE CIEL : magnifique ou flippant ? La ville la nuit sous l'arche
    { name: 'final-nuit', start: T.alors, filter: dipIn(0.4),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLookAt({ H: 135 * DEG, dec: 18, ringK: 1.8 }); E.renderer.toneMappingExposure = 1.3; const s = easeIO(k);
        const p = V3(lerp(40, 20, s), lerp(12, 16, s), COAST_Z + 30); look(p, p.clone().add(V3(lerp(-0.9, -0.75, s), lerp(0.12, 0.3, s), 0.7)), 52); followSky(); skyRing.position.copy(cam.position); },
      hud(t) {} },
    // 22 — ENVOIE ÇA / ABONNE-TOI : la Terre et son anneau
    { name: 'fin', start: T.envoie, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('EARTH'); const n = setEarth(HOOK_TILT, 2.0 + t * 0.04); const u = easeIO(k); const cd = V3(lerp(-0.2, 0.15, u), lerp(0.3, 0.42, u), 1);
        const s = sunCam(n, 16, cd, -0.9); earthSun(s); ringE(1, s); cloudMat.uniforms.uT.value = t; camDir(cd, lerp(R * 9, R * 12, u), V3(0, 0, 0), 42); },
      hud(t) { fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.32; E.bloom.radius = 0.5; scene.fog = null;
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); TRAIL.visible = false; skyRing.visible = false; AST.visible = false; fragI.visible = false; BIGSAT.visible = false; SATS.visible = false;
    cloudS.visible = true; ringEMat.uniforms.uFr.value = 0; mtnMat.uniforms.uSnowH.value = 80; starGrp.quaternion.identity(); scene.background.setRGB(0, 0, 0); RSH.uROp.value = 0; RING_E.visible = false;
    u(t, lt, k); }; });
  const sfx = [
    { t: T.arche - 0.6, type: 'rise' }, { t: T.arche, type: 'pop' }, { t: T.n282, type: 'boom' }, { t: T.n10, type: 'ding' },
    { t: T.maison, type: 'pop' }, { t: T.hiver1, type: 'boom' }, { t: T.satellites, type: 'pop' }, { t: T.rebond, type: 'rise' }, { t: T.anneau1, type: 'ding' }, { t: T.brise, type: 'boom' },
    { t: T.n21, type: 'pop' }, { t: T.durer, type: 'ding' }, { t: T.n100, type: 'boom' }, { t: T.jupiter, type: 'pop' }, { t: T.uranus, type: 'pop' }, { t: T.neptune, type: 'pop' }, { t: T.magnifique, type: 'ding' },
  ];
  return { shots, sfx };
}
