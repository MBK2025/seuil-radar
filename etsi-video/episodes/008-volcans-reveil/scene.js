// Épisode 008 – Et si tous les volcans se réveillaient en même temps ? Style classic photoréaliste
// (base : bibliothèque des épisodes 003 à 007 : ciel, eau, ville, forêt ; ajouts : volcans, panaches, lave, éclairs, cendre en macro, aéroport, dorsale océanique).
export async function build(E) {
  const { THREE, V3, clamp, ease, easeIO, lerp, rand } = E;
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

  // =====================================================================================
  // ÉPISODE 008 – Et si tous les volcans se réveillaient en même temps ?
  // Zones : VOL (volcans, panaches, lave, éclairs), EARTH (vue de l'espace : volcans, voile de soufre, lumières),
  //         ASH (éclats de cendre en macro), AIR (aéroport sous la cendre), SEAF (fond océanique, dorsale),
  //         CITY / FOREST (bibliothèque des épisodes précédents)
  // =====================================================================================
  E.camera.far = 14000; E.camera.near = 0.05; E.camera.updateProjectionMatrix();

  // ======================= VOL : paysage volcanique (1 u = 10 m) =======================
  const VOL = new THREE.Group(); scene.add(VOL);
  const CONES = [
    { x: 0, z: 0, H: 290, w: 300 },          // volcan principal (≈ 2 900 m)
    { x: -1900, z: -2700, H: 230, w: 270 }, { x: 1600, z: -3300, H: 270, w: 320 }, { x: -3900, z: -1300, H: 190, w: 250 },
    { x: 3700, z: -1700, H: 210, w: 260 }, { x: 300, z: -5200, H: 300, w: 380 }, { x: -2800, z: -4600, H: 240, w: 300 },
  ];
  const coneH = (x, z, c) => { const r = Math.hypot(x - c.x, z - c.z); const a = Math.atan2(z - c.z, x - c.x);
    const gul = 1 + 0.05 * Math.sin(a * 23 + 3 * f2(r / 200, a)) * Math.min(1, r / c.w);
    let h = c.H / Math.pow(1 + Math.pow(r / c.w, 2), 1.1) * gul;
    h -= c.H * 0.2 * Math.exp(-Math.pow(r / (c.w * 0.13), 2)); return h; };
  const volH = (x, z) => { let h = 15 * (f2(x / 700, z / 700) - 0.5) + 40 * Math.max(0, f2(x / 1300 + 3, z / 1300) - 0.5);
    for (const c of CONES) h += coneH(x, z, c);
    h += 12 * (f2(x / 90, z / 90) - 0.5) + 5 * (ridge(x / 35, z / 35) - 0.5); return h; };
  const volUni = { uSnowH: { value: 1e9 }, uLava: { value: 0 }, uVeg: { value: 1 }, uCrat: { value: 0 }, uAshC: { value: 0 } };
  const volMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...volUni }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uSnowH; uniform float uLava; uniform float uVeg; uniform float uCrat; uniform float uAshC;
      void main(){ vec3 w = vW * 10.0; vec3 N = normalize(vN);
        float big = fbm(w * 0.0015); float det = fbm(w * 0.03); float fine = noise(w * 0.3); float str = fbm(vec3(w.x * 0.01, w.y * 0.08, w.z * 0.01));
        float slope = 1.0 - N.y; float rr = length(vW.xz); float alt = vW.y;
        vec3 basalt = mix(vec3(0.045, 0.043, 0.042), vec3(0.15, 0.14, 0.13), big) * (0.65 + 0.6 * det);
        vec3 ox = vec3(0.22, 0.11, 0.06) * (0.7 + 0.5 * det); basalt = mix(basalt, ox, smoothstep(0.55, 0.75, str) * smoothstep(120.0, 230.0, alt) * 0.7);
        vec3 ashc = vec3(0.21, 0.20, 0.19) * (0.75 + 0.4 * fine);
        vec3 col = mix(ashc, basalt, smoothstep(0.12, 0.32, slope + (det - 0.5) * 0.2));
        float veg = uVeg * smoothstep(110.0, 40.0, alt + (det - 0.5) * 60.0) * smoothstep(0.45, 0.2, slope) * smoothstep(0.35, 0.6, fbm(w * 0.004 + 3.0) + 0.2);
        vec3 green = mix(vec3(0.035, 0.06, 0.02), vec3(0.09, 0.1, 0.04), det) * (0.7 + 0.5 * fine);
        col = mix(col, green, veg);
        float snow = smoothstep(uSnowH - 15.0, uSnowH + 15.0, alt + (det - 0.5) * 50.0) * smoothstep(0.75, 0.35, slope + (fine - 0.5) * 0.25);
        col = mix(col, vec3(0.80, 0.84, 0.9) * (0.88 + 0.12 * det), snow);
        col = mix(col, vec3(0.16, 0.155, 0.15) * (0.85 + 0.3 * fine), uAshC * smoothstep(0.7, 0.2, slope));
        vec3 Nb = bumpN(vW, N, det * 2.5 + fine * 0.3 + str * 1.0, 0.8);
        float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 0.9 + uLC * ndl);
        vec3 V = normalize(cameraPosition - vW); c += uLC * pow(max(dot(Nb, normalize(uL + V)), 0.0), 60.0) * 0.12 * snow;
        // lave : chenaux qui descendent du cratère principal, croûte sombre fissurée
        float a = atan(vW.z, vW.x); float wig = fbm(vec3(vW.xz * 0.006, 1.0)) * 2.2;
        float lane = abs(fract(a * 1.273 + wig * 0.35 + rr * 0.0007) - 0.5);
        float wid = 0.035 + 0.03 * noise(vec3(rr * 0.01, a * 3.0, 2.0));
        float chan = 1.0 - smoothstep(wid * 0.4, wid, lane);
        float id = hash(vec3(floor(a * 1.273 + wig * 0.35 + rr * 0.0007), 3.0, 1.0));
        float reach = uLava * (240.0 + 520.0 * id);
        chan *= smoothstep(reach, reach - 60.0, rr) * smoothstep(20.0, 40.0, rr);
        float crk = smoothstep(0.62, 0.8, 1.0 - abs(noise(vec3(vW.xz * 0.25, 4.0)) * 2.0 - 1.0));
        float hot = smoothstep(reach, 0.0, rr);
        vec3 lava = mix(vec3(1.0, 0.18, 0.02), vec3(1.0, 0.62, 0.12), hot * crk) * (0.25 + 2.6 * crk * (0.4 + 0.6 * hot));
        c = mix(c, lava, chan * 0.95);
        c += vec3(1.0, 0.3, 0.05) * chan * 0.15 * smoothstep(0.0, 1.0, hot);
        // lueur du cratère
        float cg = smoothstep(55.0, 10.0, rr) * smoothstep(150.0, 240.0, alt);
        c += vec3(1.0, 0.35, 0.06) * cg * uCrat * (0.6 + 1.6 * crk);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  const NEAR = 2600;
  VOL.add(new THREE.Mesh(heightGeo(16000, 16000, 360, 360, 0, -3000, (x, z) => volH(x, z) - (Math.abs(x) < NEAR / 2 - 40 && Math.abs(z) < NEAR / 2 - 40 ? 6 : 0)), volMat));
  VOL.add(new THREE.Mesh(heightGeo(NEAR, NEAR, 420, 420, 0, 0, volH), volMat));
  const CRATER = (c) => V3(c.x, volH(c.x, c.z) + 4, c.z);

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
  // panache éruptif : base, hauteur H, nombre de particules, k = croissance 0→1, o = options
  const plume = (seed, base, H, n, t, k = 1, o = {}) => {
    const wind = o.wind ?? V3(0.25, 0, 0.05), um = o.um ?? 1, dark = o.dark ?? V3(0.10, 0.095, 0.09), lit = o.lit ?? V3(0.36, 0.33, 0.30), fire = o.fire ?? 1, spd = o.spd ?? 0.06, w0 = o.w0 ?? H * 0.05, size = o.size ?? 1;
    const Hk = H * k;
    for (let j = 0; j < n; j++) { const rj = rand(j * 1.37 + seed * 11.1); let ph = (rj + t * spd * (0.8 + 0.4 * rand(j * 2.9 + seed))) % 1;
      const y = Hk * Math.pow(ph, 0.75); const top = y / H; const umb = um * smooth(0.72, 1.0, ph) * smooth(0.55, 0.9, k);
      const rad = w0 * (0.6 + 1.9 * top) + umb * H * 0.55 * Math.pow(smooth(0.72, 1, ph), 0.6) * (0.6 + 0.6 * rand(j * 5.3 + seed));
      const a = rand(j * 3.1 + seed) * 6.283 + t * 0.08 * (rand(j) - 0.5) + ph * 1.5;
      const rr = rad * Math.sqrt(0.15 + 0.85 * rand(j * 4.7 + seed));
      _v.set(base.x + Math.cos(a) * rr + wind.x * y, base.y + y - umb * H * 0.06 * rand(j * 6.1), base.z + Math.sin(a) * rr + wind.z * y);
      const s = (w0 * 0.9 + top * H * 0.16 + umb * H * 0.14) * (0.7 + 0.6 * rand(j * 7.7 + seed)) * size;
      const al = smooth(0.0, 0.04, ph) * (1 - smooth(0.93, 1.0, ph)) * (o.alpha ?? 0.9);
      const glow = fire * Math.exp(-top * 9) ;
      _c1.setRGB(lerp(dark.x, lit.x, rand(j * 8.3)), lerp(dark.y, lit.y, rand(j * 8.3)), lerp(dark.z, lit.z, rand(j * 8.3)));
      _c1.r += glow * 0.9; _c1.g += glow * 0.28; _c1.b += glow * 0.05;
      puff(_v, s, al, _c1, rj); } };
  // pluie de cendres autour de la caméra
  const ashFall = (t, n, box, spd, size, col, a = 0.8, wind = 0.5) => { const c = cam.position; const B = box * 2; const md = v => ((v % B) + B) % B;
    for (let i = 0; i < n; i++) { const v = 0.7 + 0.6 * rand(i * 5.1); _v.set(c.x - box + md(rand(i * 1.31) * B + t * wind), c.y - box + md(rand(i * 2.17) * B - t * spd * v), c.z - box + md(rand(i * 3.71) * B));
      puff(_v, size * (0.5 + rand(i * 5.3)), a * (0.6 + 0.4 * rand(i * 9.1)), col, rand(i)); } };
  // fontaine de lave : bombes incandescentes (lumineuses)
  const fountain = (base, t, n, h, k = 1) => { for (let j = 0; j < n; j++) { const ph = (rand(j * 1.9) + t * (0.45 + 0.3 * rand(j * 3.3))) % 1; const a = rand(j * 4.1) * 6.283, sp = h * (0.15 + 0.35 * rand(j * 5.7));
      const vy = h * (0.6 + 0.6 * rand(j * 6.1)); const tt = ph * 2.2; const y = vy * tt - 0.5 * (2 * vy / 1.8) * tt * tt; if (y < -5) continue;
      const hot = 1 - ph; E.dot(V3(base.x + Math.cos(a) * sp * tt, base.y + y, base.z + Math.sin(a) * sp * tt), (1.2 + 2.2 * rand(j * 7.3)) * k, new THREE.Color(1, 0.35 + 0.4 * hot, 0.08 * hot).multiplyScalar(0.6 + 0.8 * hot)); } };
  // éclair dans le panache
  const bolt = (i, a, b, t, seed, on) => { if (on <= 0.02) return; const pts = []; const n = 26; const d = b.clone().sub(a); const side = V3(-d.z, 0, d.x).normalize(); const L0 = d.length();
    for (let k = 0; k <= n; k++) { const u = k / n; const off = (rand(k * 3.7 + seed * 11 + Math.floor(t * 12)) - 0.5) * L0 * 0.16 * Math.sin(u * Math.PI); pts.push(a.clone().lerp(b, u).add(side.clone().multiplyScalar(off)).add(V3(0, (rand(k * 9.1 + seed) - 0.5) * L0 * 0.05, 0))); }
    E.line3(i, pts, 0xdfe8ff, on, 1); for (let k = 0; k < pts.length - 1; k++) for (let m = 0; m < 3; m++) E.dot(pts[k].clone().lerp(pts[k + 1], m / 3), L0 * 0.006 * (0.6 + on), new THREE.Color(0.55, 0.62, 1).multiplyScalar(on * 0.8)); };
  const volLook = (mode) => { E.renderer.toneMappingExposure = 1.0; setStars(0); volUni.uSnowH.value = 1e9; volUni.uVeg.value = 1; volUni.uAshC.value = 0;
    if (mode === 'dusk') { setEnv({ L: V3(-0.75, 0.10, -0.65), LC: [1.25, 0.62, 0.32], amb: [0.10, 0.10, 0.14], fog: [0.30, 0.20, 0.17], fogD: [1500, 9000] }); setSky({ day: 0.55, warm: 1.3, haze: [0.55, 0.32, 0.22] }); }
    else if (mode === 'night') { setEnv({ L: V3(0.3, 0.5, -0.6), LC: [0.05, 0.05, 0.08], amb: [0.02, 0.022, 0.035], fog: [0.03, 0.025, 0.03], fogD: [1500, 9000] }); setSky({ day: 0, milky: 0.7 }); setStars(1); }
    else if (mode === 'ice') { setEnv({ L: V3(0.6, 0.35, 0.7), LC: [1.3, 1.22, 1.12], amb: [0.26, 0.3, 0.4], fog: [0.62, 0.66, 0.72], fogD: [2000, 11000] }); setSky({ day: 1, warm: 0.1, haze: [0.7, 0.74, 0.8] }); volUni.uSnowH.value = 120; volUni.uVeg.value = 0; }
    else { setEnv({ L: V3(0.55, 0.55, 0.6), LC: [1.35, 1.25, 1.1], amb: [0.26, 0.32, 0.45], fog: [0.62, 0.68, 0.78], fogD: [2000, 12000] }); setSky({ day: 1, warm: 0.05, haze: [0.65, 0.72, 0.82] }); }
    followSky(); };

  // ======================= EARTH : la Terre vue de l'espace =======================
  const R = 10; const SUN_DIR = V3(1, 0.15, 0.55).normalize();
  const earthUni = { uSun: { value: SUN_DIR.clone() }, uVolc: { value: 0 }, uErupt: { value: 0 }, uCity: { value: 0.3 }, uDim: { value: 1 }, uVeil: { value: 0 }, uCool: { value: 0 }, uT: { value: 0 }, uAmbE: { value: 0.003 } };
  const earthMat = new THREE.ShaderMaterial({ uniforms: earthUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uVolc; uniform float uErupt; uniform float uCity; uniform float uDim; uniform float uVeil; uniform float uCool; uniform float uT; uniform float uAmbE; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP);
        float h = fbm(p * 2.1 + vec3(3.1, 1.7, 0.4) + (fbm(p * 4.0 + 2.0) - 0.5) * 0.9); float det = fbm(p * 11.0); float lat = abs(p.y);
        float ant = smoothstep(-0.70, -0.80, p.y + (det - 0.5) * 0.12); h = mix(h, max(h, 0.6), ant);
        float land = smoothstep(0.52, 0.55, h + det * 0.03); float shallow = smoothstep(0.38, 0.53, h);
        vec3 ocean = mix(vec3(0.003, 0.014, 0.045), vec3(0.008, 0.05, 0.10), shallow);
        vec3 green = mix(vec3(0.03, 0.08, 0.02), vec3(0.07, 0.11, 0.035), det); vec3 desert = mix(vec3(0.36, 0.25, 0.13), vec3(0.50, 0.38, 0.22), det);
        float dry = smoothstep(0.48, 0.66, fbm(p * 2.6 + 7.0)) * (1.0 - smoothstep(0.35, 0.6, lat));
        vec3 lc = mix(green, desert, dry); lc = mix(lc, vec3(0.16, 0.14, 0.11), smoothstep(0.62, 0.74, h + det * 0.1));
        float ice = max(ant, (1.0 - land) * smoothstep(0.93, 0.96, p.y + (det - 0.5) * 0.08)); ice = max(ice, land * smoothstep(0.86, 0.9, p.y));
        vec3 col = mix(ocean, lc, land); col = mix(col, vec3(0.60, 0.64, 0.70) * (0.92 + 0.1 * det), ice);
        col = mix(col, col * vec3(0.75, 0.85, 1.15) + vec3(0.0, 0.01, 0.03), uCool);
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, land * (h + det * 0.4), 0.35);
        vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(Nb, L), ndl0 = dot(N, L);
        float diff = clamp(ndl, 0.0, 1.0) * smoothstep(-0.08, 0.12, ndl0);
        vec3 c = col * diff * 2.2 * uDim + col * uAmbE;
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 260.0) * (1.0 - land) * (1.0 - ice);
        c += vec3(1.0, 0.92, 0.8) * spec * 0.45 * smoothstep(0.0, 0.2, ndl0) * uDim;
        float night = 1.0 - smoothstep(-0.12, 0.04, ndl0);
        float city = step(0.7, noise(p * 90.0)) * smoothstep(0.45, 0.7, fbm(p * 8.0 + 2.0)) * land * (1.0 - ice) * (1.0 - dry * 0.7);
        c += vec3(1.0, 0.62, 0.25) * city * night * 0.9 * uCity;
        // volcans : points incandescents sur les terres (chaînes le long de « ceintures »)
        vec3 cell = floor(p * 46.0); vec3 cc = (cell + 0.5 + (vec3(hash(cell + 1.3), hash(cell + 2.7), hash(cell + 5.1)) - 0.5) * 0.6) / 46.0;
        float belt = smoothstep(0.035, 0.0, abs(fbm(p * 1.6 + 11.0) - 0.5)) + smoothstep(0.92, 1.0, hash(cell + 8.8));
        float pick = step(1.0 - uVolc * 0.85, hash(cell + 3.3)) * step(0.35, belt) * land * (1.0 - ant);
        float dv = length(p - normalize(cc)) * 46.0;
        float fl = 0.6 + 0.4 * sin(uT * 7.0 + hash(cell) * 40.0);
        float vg = pick * (smoothstep(0.2, 0.0, dv) * (0.8 + 1.4 * uErupt) + smoothstep(0.42, 0.0, dv) * 0.25 * uErupt) * fl;
        c += vec3(1.0, 0.32, 0.05) * vg * mix(0.8, 1.5, night);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0); c += vec3(0.25, 0.5, 1.0) * fr * smoothstep(-0.2, 0.4, ndl0) * 0.9 * uDim;
        // voile de soufre / cendres
        vec3 veil = vec3(0.30, 0.25, 0.18) * (0.6 + 0.6 * fbm(p * 5.0 + uT * 0.02)) * (diff * 1.6 * uDim + 0.02);
        c = mix(c, veil, clamp(uVeil, 0.0, 1.0) * 0.85 * (0.45 + 0.55 * smoothstep(0.2, 0.8, fbm(p * 3.0 + vec3(uT * 0.01, 0.0, 0.0)) + uVeil * 0.6)));
        gl_FragColor = vec4(c, 1.0); }` });
  const cloudMat = new THREE.ShaderMaterial({ uniforms: { uSun: earthUni.uSun, uT: earthUni.uT, uDim: earthUni.uDim, uVeil: earthUni.uVeil }, vertexShader: VS, transparent: true, depthWrite: false,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uT; uniform float uDim; uniform float uVeil; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 q = p * 3.2 + vec3(uT * 0.01, 0.0, 0.0);
        float w = fbm(q + fbm(q * 1.5) * 1.4); float a = smoothstep(0.52, 0.76, w) * (0.75 + 0.25 * fbm(p * 20.0)); a *= 1.0 - smoothstep(0.7, 0.9, abs(p.y)) * 0.85;
        float ndl = dot(normalize(vN), normalize(uSun)); float diff = smoothstep(-0.1, 0.5, ndl);
        vec3 col = mix(vec3(1.0, 0.98, 0.95), vec3(0.72, 0.62, 0.48), uVeil);
        gl_FragColor = vec4(col * (0.02 + 2.0 * diff * clamp(ndl + 0.15, 0.0, 1.0)) * uDim, a * 0.85); }` });
  const atmoMat = new THREE.ShaderMaterial({ uniforms: { uSun: earthUni.uSun, uDim: earthUni.uDim, uVeil: earthUni.uVeil }, vertexShader: VS, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSun; uniform float uDim; uniform float uVeil; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = -normalize(vN);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 1.6); float lit = smoothstep(-0.35, 0.5, dot(-N, normalize(uSun)));
        float a = smoothstep(0.0, 0.35, abs(dot(N, V)));
        vec3 col = mix(vec3(0.5, 0.35, 0.3), vec3(0.25, 0.5, 1.0), smoothstep(-0.25, 0.2, dot(-N, normalize(uSun)))); col = mix(col, vec3(0.75, 0.6, 0.4), uVeil * 0.7);
        gl_FragColor = vec4(col * a * lit * 1.1 * (1.0 - rim * 0.3) * uDim, 1.0); }` });
  // couche d'aérosols (stratosphère) : fine bande jaunâtre visible au limbe
  const veilMat = new THREE.ShaderMaterial({ uniforms: { uSun: earthUni.uSun, uK: { value: 0 }, uT: earthUni.uT }, vertexShader: VS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uK; uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN); float mu = abs(dot(N, V));
        float limb = pow(1.0 - mu, 5.0); float lit = smoothstep(-0.2, 0.4, dot(N, normalize(uSun)));
        float n = 0.6 + 0.6 * fbm(normalize(vP) * 6.0 + vec3(uT * 0.03, 0.0, 0.0));
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * (limb * 1.6 + 0.05) * lit * n * uK, 1.0); }` });
  const EARTH = new THREE.Group(); scene.add(EARTH);
  const spin = new THREE.Group(); EARTH.add(spin);
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 160, 80), earthMat));
  const cloudS = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 128, 64), cloudMat); spin.add(cloudS);
  EARTH.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.045, 96, 48), atmoMat));
  const veilS = new THREE.Mesh(new THREE.SphereGeometry(R * 1.022, 128, 64), veilMat); EARTH.add(veilS);
  const DEG = Math.PI / 180;
  const camDir = (dir, dist, lookAt = V3(0, 0, 0), fov = 42) => { cam.position.copy(lookAt).add(dir.clone().normalize().multiplyScalar(dist)); cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(lookAt); };
  const earthLook = (o = {}) => { lightsOff(); setSky({ space: 1, milky: 0.7 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95;
    earthUni.uSun.value.copy(o.sun ?? SUN_DIR); earthUni.uVolc.value = o.volc ?? 0; earthUni.uErupt.value = o.erupt ?? 0; earthUni.uCity.value = o.city ?? 0.3; earthUni.uDim.value = o.dim ?? 1;
    earthUni.uVeil.value = o.veil ?? 0; earthUni.uCool.value = o.cool ?? 0; veilMat.uniforms.uK.value = o.band ?? 0; spin.rotation.set(0.35, o.rot ?? 0, 0); };
  const sunGlow = (dir, d, k = 1) => { const p = dir.clone().normalize().multiplyScalar(d); E.dot(p, d * 0.009, new THREE.Color(1, 0.96, 0.9).multiplyScalar(1.4 * k)); for (let i = 1; i <= 6; i++) E.dot(p, d * 0.009 * (1 + i * 0.5), new THREE.Color(1, 0.8, 0.55).multiplyScalar(0.05 * k)); return p; };

  // ======================= ASH : éclats de cendre en macro (1 u = 0,1 mm) =======================
  const ASH = new THREE.Group(); scene.add(ASH); ASH.position.set(0, 3000, 0);
  const shardGeo = (seed, n) => { const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(); const p = g.attributes.position;
    const ax = V3(rand(seed) - 0.5, rand(seed + 1) - 0.5, rand(seed + 2) - 0.5).normalize();
    for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 0.5 + 0.9 * rand(Math.round(v.x * 7) * 13.1 + Math.round(v.y * 7) * 7.7 + Math.round(v.z * 7) * 3.3 + seed); const d = v.dot(ax);
      v.multiplyScalar(k); v.add(ax.clone().multiplyScalar(d * 1.6)); p.setXYZ(i, v.x, v.y * 0.55, v.z); }
    g.computeVertexNormals(); return g; };
  const ashGlass = new THREE.MeshPhysicalMaterial({ color: 0x2a2622, roughness: 0.12, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.08, transmission: 0.25, thickness: 0.8, ior: 1.5, envMapIntensity: 1.4, flatShading: true });
  const ashRock = new THREE.MeshPhysicalMaterial({ color: 0x4a4540, roughness: 0.75, metalness: 0.0, envMapIntensity: 0.5, flatShading: true });
  const ashGlassL = new THREE.MeshPhysicalMaterial({ color: 0x8a8070, roughness: 0.05, metalness: 0.0, clearcoat: 1, transmission: 0.55, thickness: 0.5, ior: 1.5, envMapIntensity: 1.6, flatShading: true });
  const NSH = 160; const SHARDS = [];
  for (let i = 0; i < NSH; i++) { const m = new THREE.Mesh(shardGeo(i * 3.3, 1), i % 3 === 0 ? ashRock : (i % 3 === 1 ? ashGlass : ashGlassL)); const s = 0.5 + Math.pow(rand(i * 4.4), 2) * 3.2;
    const o = { x: (rand(i * 1.1) - 0.5) * 60, y: (rand(i * 2.2) - 0.5) * 80, z: -rand(i * 3.3) * 90 + 8, s, r: V3(rand(i), rand(i * 2), rand(i * 3)).multiplyScalar(6.28), w: V3(rand(i * 4) - 0.5, rand(i * 5) - 0.5, rand(i * 6) - 0.5) };
    m.scale.set(s, s * (0.6 + 0.6 * rand(i * 7.7)), s); ASH.add(m); SHARDS.push({ m, o }); }
  const ashBack = new THREE.Mesh(new THREE.PlaneGeometry(190, 330), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, depthWrite: false,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uT; varying vec2 vU; void main(){ vec2 q = vU;
      float n = fbm(vec3(q * 3.0, uT * 0.05)); float glow = exp(-pow(length((q - vec2(0.66, 0.62)) * vec2(1.0, 1.6)) * 4.5, 2.0));
      vec3 c = mix(vec3(0.006, 0.006, 0.007), vec3(0.04, 0.025, 0.018), n) + vec3(0.42, 0.16, 0.05) * glow * (0.5 + 0.6 * n);
      for (int i = 0; i < 18; i++) { float fi = float(i); vec2 bp = vec2(hash(vec3(fi, 1.0, 2.0)), hash(vec3(fi, 3.0, 4.0))); float r = 0.02 + 0.05 * hash(vec3(fi, 5.0, 6.0));
        c += vec3(0.5, 0.3, 0.15) * smoothstep(r, r * 0.8, length((q - bp) * vec2(1.0, 1.75))) * 0.06; }
      gl_FragColor = vec4(c, 1.0); }` }));
  ashBack.position.set(0, 0, -150); ASH.add(ashBack);
  const ashLook = (t) => { lightsOff(); setSky({ space: 1, milky: 0 }); setStars(0); followSky(); sky.visible = false; E.renderer.toneMappingExposure = 1.05; ashBack.material.uniforms.uT.value = t;
    L.key.color.setRGB(1.0, 0.62, 0.32); L.key.intensity = 3.2; L.key.position.copy(ASH.position).add(V3(60, 40, -120)); L.key.target.position.copy(ASH.position); L.key.target.updateMatrixWorld();
    L.rim.color.setRGB(0.55, 0.65, 1.0); L.rim.intensity = 1.4; L.rim.position.copy(ASH.position).add(V3(-80, 20, 40)); L.rim.target.position.copy(ASH.position); L.rim.target.updateMatrixWorld();
    L.hemi.color.setRGB(0.25, 0.2, 0.18); L.hemi.groundColor.setRGB(0.02, 0.02, 0.02); L.hemi.intensity = 0.3;
    SHARDS.forEach(({ m, o }, i) => { m.position.set(o.x + Math.sin(t * 0.2 + i) * 0.8, o.y - t * 1.6 * (0.6 + 0.4 * rand(i)), o.z); m.rotation.set(o.r.x + o.w.x * t * 0.8, o.r.y + o.w.y * t * 0.8, o.r.z + o.w.z * t * 0.8); }); };

  // ======================= AIR : aéroport sous la cendre (1 u = 1 m) =======================
  const AIR = new THREE.Group(); scene.add(AIR); AIR.position.set(0, -4000, 0); const AO = AIR.position;
  const airUni = { uAsh: { value: 0 } };
  const apronMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...airUni, uO: { value: AO.clone() } }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uAsh; uniform vec3 uO;
      void main(){ vec2 q = vW.xz - uO.xz; vec3 N = vec3(0.0, 1.0, 0.0); float det = fbm(vec3(q * 0.4, 1.0)); float fine = noise(vec3(q * 4.0, 2.0)); float big = fbm(vec3(q * 0.02, 3.0));
        vec2 sl = fract(q / 7.5); float joint = 1.0 - smoothstep(0.0, 0.012, min(min(sl.x, 1.0 - sl.x), min(sl.y, 1.0 - sl.y)));
        vec3 conc = vec3(0.34, 0.335, 0.32) * (0.8 + 0.25 * det) * (0.92 + 0.12 * fine) * (0.85 + 0.25 * big);
        conc = mix(conc, conc * 0.55, joint * 0.7); conc = mix(conc, vec3(0.12, 0.115, 0.11), smoothstep(0.62, 0.8, fbm(vec3(q * 0.08, 7.0))) * 0.5);
        float line = 0.0; for (int k = 0; k < 4; k++) { float xc = -60.0 + float(k) * 40.0; line = max(line, 1.0 - smoothstep(0.12, 0.2, abs(q.x - xc - 6.0 * sin(q.y * 0.02 + float(k))))); }
        line = max(line, (1.0 - smoothstep(0.15, 0.25, abs(q.y + 34.0))) * step(-90.0, q.x));
        conc = mix(conc, vec3(0.62, 0.48, 0.10), line * 0.85 * (0.7 + 0.3 * fine));
        float asp = step(q.y, -60.0); conc = mix(conc, vec3(0.06, 0.06, 0.065) * (0.8 + 0.4 * det), asp);
        conc = mix(conc, vec3(0.28, 0.27, 0.26) * (0.8 + 0.35 * fine), uAsh * smoothstep(0.25, 0.6, det + uAsh * 0.5));
        vec3 Nb = bumpN(vW, N, fine * 0.03 + det * 0.05, 0.3); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = conc * (uAmb * 1.1 + uLC * ndl * 0.9);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  AIR.add(new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000, 1, 1).rotateX(-Math.PI / 2), apronMat));
  const winTex = canvasTex(1024, 64, (g, w, h) => { g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h); g.fillStyle = '#20242a'; for (let i = 0; i < 46; i++) { g.beginPath(); g.roundRect(60 + i * 19.5, 22, 9, 15, 4); g.fill(); }
    g.fillStyle = '#9aa0a8'; g.fillRect(0, 50, w, 3); g.fillStyle = '#1b2a44'; g.fillRect(0, 54, w, 10); }, 1);
  winTex.wrapS = winTex.wrapT = THREE.ClampToEdgeWrapping; winTex.repeat.set(1, 1);
  const planeWhite = new THREE.MeshPhysicalMaterial({ color: 0xe9e9e6, roughness: 0.32, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 0.9 });
  const planeGrey = new THREE.MeshPhysicalMaterial({ color: 0xa9adb3, roughness: 0.35, metalness: 0.65, clearcoat: 0.3, envMapIntensity: 0.9 });
  const darkM = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5 });
  const mkPlane = (tailCol) => { const g = new THREE.Group();
    const prof = [[0, -20], [0.9, -19.6], [1.7, -18.4], [2.0, -16.5], [2.05, -6], [2.05, 12], [1.85, 15.5], [1.25, 18.3], [0.55, 20.2], [0, 20.6]].map(([r, y]) => new THREE.Vector2(r, y));
    const fus = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), planeWhite); fus.rotation.x = -Math.PI / 2; g.add(fus);
    const winStrip = new THREE.Mesh(new THREE.CylinderGeometry(2.07, 2.07, 30, 32, 1, true, -0.55, 1.1), new THREE.MeshPhysicalMaterial({ map: winTex, roughness: 0.3, clearcoat: 0.8, transparent: false }));
    winStrip.rotation.x = Math.PI / 2; winStrip.rotation.y = Math.PI / 2; winStrip.position.z = -1; const ws2 = winStrip.clone(); ws2.rotation.y = -Math.PI / 2; ws2.scale.x = -1; g.add(winStrip, ws2);
    const cock = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 0.9), darkM); cock.position.set(0, 1.05, -18.3); cock.rotation.x = -0.35; g.add(cock);
    const wingShape = new THREE.Shape(); wingShape.moveTo(0, -3.5); wingShape.lineTo(17, 4.5); wingShape.lineTo(17, 6.3); wingShape.lineTo(0, 4.0); wingShape.lineTo(0, -3.5);
    const wg = new THREE.ExtrudeGeometry(wingShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2 }); wg.rotateX(Math.PI / 2);
    [-1, 1].forEach(s => { const w = new THREE.Mesh(wg, planeGrey); w.scale.x = s; w.position.set(s * 1.2, -0.8, -1); w.rotation.z = s * 0.08; g.add(w);
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.05, 4.4, 28, 1, true), planeWhite); eng.rotation.x = Math.PI / 2; eng.position.set(s * 6.2, -2.1, -3.6); g.add(eng);
      const inl = new THREE.Mesh(new THREE.CircleGeometry(1.2, 28), darkM); inl.position.set(s * 6.2, -2.1, -5.79); inl.rotation.y = Math.PI; g.add(inl);
      const fan = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), planeGrey); fan.position.set(s * 6.2, -2.1, -5.7); fan.rotation.y = Math.PI; g.add(fan);
      const st = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(6, 3); sh.lineTo(6, 4.6); sh.lineTo(0, 3.5); sh.lineTo(0, 0); return sh; })(), { depth: 0.2, bevelEnabled: false }), planeGrey);
      st.rotation.x = Math.PI / 2; st.scale.x = s; st.position.set(s * 0.6, 0.6, 14.5); g.add(st); });
    const fin = new THREE.Mesh(new THREE.ExtrudeGeometry((() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(6.5, 8.5); sh.lineTo(9.3, 8.5); sh.lineTo(7.6, 0); sh.lineTo(0, 0); return sh; })(), { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }),
      new THREE.MeshPhysicalMaterial({ color: tailCol, roughness: 0.35, clearcoat: 0.8 }));
    fin.rotation.y = -Math.PI / 2; fin.position.set(-0.15, 1.6, 11.5); g.add(fin);
    const gearM = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
    [[0, -15.5], [-2.8, 0.5], [2.8, 0.5]].forEach(([x, z]) => { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 18), gearM); wh.rotation.z = Math.PI / 2; wh.position.set(x, -3.5, z); g.add(wh);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 8), planeGrey); leg.position.set(x, -2.6, z); g.add(leg); });
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); return g; };
  const PLANES = []; [[-60, 0, 0x1d3f6e, 0.1], [-20, 4, 0x8a1f2b, -0.05], [20, -2, 0x2a6a4a, 0.08], [60, 3, 0x30353f, -0.1], [100, 1, 0x1d3f6e, 0.05]].forEach(([x, z, c, r]) => { const p = mkPlane(c); p.position.set(x, 4.1, z); p.rotation.y = Math.PI + r; AIR.add(p); PLANES.push(p); });
  // terminal (vitrages) : instance unique du matériau d'immeubles
  const termI = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bldMat, 2);
  M.compose(V3(20, 0, -75), Q.identity(), V3(320, 22, 40)); termI.setMatrixAt(0, M); M.compose(V3(300, 0, -120), Q.identity(), V3(40, 38, 40)); termI.setMatrixAt(1, M); AIR.add(termI);
  const ctrl = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.5, 45, 16), new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.7 })); ctrl.position.set(-170, 22.5, -110); AIR.add(ctrl);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 6, 16), new THREE.MeshPhysicalMaterial({ color: 0x1a2a3a, roughness: 0.1, metalness: 0.5, clearcoat: 1 })); cab.position.set(-170, 48, -110); AIR.add(cab);
  const airLook = (k) => { E.renderer.toneMappingExposure = 1.0; setStars(0);
    setEnv({ L: V3(-0.6, 0.22, -0.75), LC: [lerp(1.2, 0.6, k), lerp(0.75, 0.42, k), lerp(0.45, 0.28, k)], amb: [lerp(0.18, 0.12, k), lerp(0.17, 0.11, k), lerp(0.2, 0.1, k)], fog: [0.32, 0.25, 0.2], fogD: [150, 1600] });
    setSky({ day: 0.7, warm: 1.1, haze: [0.52, 0.36, 0.26] }); L.key.target.position.copy(AO); L.key.target.updateMatrixWorld(); L.key.position.copy(AO).add(ENV.uL.value.clone().multiplyScalar(300)); airUni.uAsh.value = k; followSky(); };

  // ======================= SEAF : fond océanique, dorsale volcanique (1 u = 1 m) =======================
  const SEAF = new THREE.Group(); scene.add(SEAF); SEAF.position.set(0, -9000, 0); const SO = SEAF.position;
  const seaH = (x, z) => { const rift = Math.exp(-Math.pow((x + 6 * Math.sin(z * 0.03)) / 9, 2)); const flank = 8 * smooth(5, 60, Math.abs(x));
    return -rift * 6 + flank + 2.5 * (f2(x / 12, z / 12) - 0.5) + 1.2 * (ridge(x / 4, z / 4) - 0.5) + 10 * (f2(x / 90 + 5, z / 90) - 0.5); };
  const seaUni2 = { uGlow: { value: 1 }, uO: { value: SO.clone() } };
  const seafMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...seaUni2 }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uGlow; uniform vec3 uO;
      vec2 vor(vec2 x){ vec2 n = floor(x), f = fract(x); float md = 8.0, md2 = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = vec2(hash(vec3(n + g, 1.0)), hash(vec3(n + g, 2.0)));
        float d = length(g + o - f); if (d < md) { md2 = md; md = d; } else if (d < md2) md2 = d; } return vec2(md, md2); }
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz - uO.xz; vec2 v = vor(q * 0.55 + fbm(vec3(q * 0.1, 1.0)) * 1.5); float pillow = smoothstep(0.0, 0.9, v.x); float edge = 1.0 - smoothstep(0.0, 0.12, v.y - v.x);
        float det = fbm(vec3(q * 0.8, 3.0)); vec3 rock = mix(vec3(0.03, 0.035, 0.04), vec3(0.09, 0.09, 0.085), det) * (0.6 + 0.5 * (1.0 - pillow));
        rock = mix(rock, vec3(0.14, 0.13, 0.11), smoothstep(0.6, 0.8, fbm(vec3(q * 0.05, 9.0))) * 0.5);
        vec3 Nb = bumpN(vW, N, (1.0 - pillow * pillow) * 0.9 + det * 0.2, 0.9); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = rock * (uAmb * 1.4 + uLC * ndl);
        float rx = abs(q.x + 6.0 * sin(q.y * 0.03)); float hotz = exp(-pow(rx / 3.2, 2.0));
        float fl = 0.75 + 0.25 * sin(uT * 3.0 + hash(vec3(floor(q * 0.55), 4.0)) * 30.0);
        float edge2 = 1.0 - smoothstep(0.0, 0.05, v.y - v.x); c += vec3(1.0, 0.3, 0.04) * edge2 * hotz * uGlow * 1.8 * fl * smoothstep(0.5, 0.7, fbm(vec3(q * 0.12, 5.0)));
        c += vec3(1.0, 0.25, 0.03) * hotz * hotz * 0.08 * uGlow;
        float d = length(cameraPosition - vW); c = mix(c, uFog, 1.0 - exp(-d * 0.022));
        gl_FragColor = vec4(c, 1.0); }` });
  SEAF.add(new THREE.Mesh(heightGeo(700, 700, 360, 360, 0, 0, seaH), seafMat));
  const seafLook = () => { lightsOff(); E.renderer.toneMappingExposure = 1.15; setStars(0); sky.visible = false; scene.background.setRGB(0.004, 0.018, 0.03);
    setEnv({ L: V3(0.2, 1, 0.1), LC: [0.03, 0.08, 0.11], amb: [0.012, 0.03, 0.045], fog: [0.004, 0.02, 0.032], fogD: [5, 120] }); L.key.intensity = 0.4; L.hemi.intensity = 0.2; };

  // ======================= helpers =======================
  [L.key, L.rim].forEach(l => { if (!l.target.parent) scene.add(l.target); });
  const GROUPS = { EARTH, VOL, CITY, FOREST, ASH, AIR, SEAF };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); water.visible = names.includes('SEA'); sky.visible = true; };
  const tagP = (v, s, a = 1, dy = -70, size = 28, col = '#ffffff') => { const [x, y, z] = E.proj(v); if (z > 1) return; label(clamp(x, 170, 910), y + dy, s, a, size, col); };
  const cityNight = () => { cityLook(0, 'night'); E.renderer.toneMappingExposure = 1.25; };
  const bars = (t, t0, a) => { if (a <= 0) return; const o = E.o; o.save(); o.globalAlpha = clamp(a);
    const x = 150, w = 780, y1 = 560, y2 = 660; o.font = '600 28px Inter'; o.textAlign = 'left'; o.textBaseline = 'middle'; o.shadowColor = 'rgba(0,0,0,0.7)'; o.shadowBlur = 10;
    o.fillStyle = '#ffffff'; o.fillText('volcans', x, y1 - 34); o.fillText('humains', x, y2 - 34);
    const g1 = ease((t - t0) / 0.5), g2 = ease((t - t0 - 0.5) / 1.6);
    o.fillStyle = 'rgba(255,255,255,0.12)'; o.fillRect(x, y1 - 8, w, 16); o.fillRect(x, y2 - 8, w, 16);
    o.fillStyle = '#ff8a3d'; o.fillRect(x, y1 - 8, w / 60 * g1, 16); o.fillStyle = '#ffd23f'; o.fillRect(x, y2 - 8, w * g2, 16);
    o.textAlign = 'right'; o.fillStyle = '#ffe1a0'; o.globalAlpha = clamp(a) * clamp((t - t0 - 1.6) / 0.4); o.font = '700 30px Inter'; o.fillText('× 60', x + w, y2 - 36); o.restore(); };

  // ======================= temps (calés sur la voix) =======================
  const T = {
    sur: at('Sur'), n1300: at('300'), actifs: at('actifs'), imagine: at('Imagine-les'), explosent: at('explosent'), jour: at('jour.'),
    dabord: at("D'abord,"), colonnes: at('colonnes'), ciel1: at('ciel.'), celle: at('Celle'), pina1: at('Pinatubo,'), n1991a: at('1991,'), grimpe: at('grimpé'), n35: at('35'), km: at('kilomètres'),
    et1: at('Et', 17.5), suie: at('suie'), minuscules: at('minuscules'), eclats: at('éclats'), verre: at('verre.'),
    les1: at('Les', 22), avions: at('avions'), sol: at('sol.'), en2010: at('En', 24.2), n2010: at('2010,'), islandais: at('islandais'), annuler: at('annuler'), n100: at('100'), vols: at('vols'),
    ensuite: at('Ensuite,'), assombrit: at("s'assombrit."), les2: at('Les', 31), crachent: at('crachent'), soufre: at('soufre,'), voile1: at('voile'), atmo: at("l'atmosphère."),
    et2: at('Et', 35), renvoie: at('renvoie'), lumiere: at('lumière'), espace: at("l'espace."),
    en1991: at('En', 38.5), refroidi: at('refroidi'), planete: at('planète'), demi: at('demi-degré,'), ans: at('ans.'),
    et3: at('Et', 44.6), n1815: at('1815,'), tambora: at('Tambora,'), indonesie: at('Indonésie,'), ete1: at('été.'),
    neige: at('Neige'), amerique: at('Amérique'), recoltes: at('récoltes'), europe: at('Europe.'),
    alors1: at('Alors,'), tous2: at('tous', 53.5),
    les3: at('Les', 55), hiver1: at('hiver'), annees1: at('années.'),
    mais: at('Mais'), rebond: at('rebondissement'), plupart: at('plupart'), vois: at('vois'),
    n8: at('8'), fond: at('fond'), oceans: at('océans.'),
    et4: at('Et', 66), fou: at('fou'), pour: at('Pour'), dioxyde: at('dioxyde'), champions: at('champions.'),
    chaque: at('Chaque'), humains: at('humains'), n60: at('60'), reunis: at('réunis.'),
    alors2: at('Alors,', 74), puissant: at('puissant'), nous: at('nous.'),
    et5: at('Et', 78), toi: at('toi,'), hiver2: at('hiver', 79), envoie: at('Envoie'), abonne: at('abonne-toi'),
  };
  const C0 = CONES[0], TOP = CRATER(C0); const SCALE35 = V3(0, 3500, 0);
  const DIST = CONES.slice(1).map(c => CRATER(c));
  // éruption principale : panache + fontaine + lave
  const mainErupt = (t, k, o = {}) => { volUni.uCrat.value = o.crat ?? 1; volUni.uLava.value = o.lava ?? 0.8;
    plume(1, TOP, o.H ?? 1800, o.n ?? 1500, t, k, { w0: 70, wind: o.wind ?? V3(0.18, 0, 0.04), lit: o.lit, dark: o.dark, um: o.um ?? 0.8, spd: o.spd ?? 0.05, fire: o.fire ?? 1, size: o.size ?? 1 });
    if (o.fount !== false) fountain(TOP, t, o.nf ?? 260, 55, 1); };

  const shots = [
    // 1 — ACCROCHE : un volcan géant en éruption au crépuscule, éclairs dans le panache
    { name: 'accroche', start: 0, noFlash: true,
      update(t, lt, k) { show('VOL'); volLook('dusk'); const u = easeIO(clamp(t / T.sur));
        mainErupt(t + 6, 1, { H: 1600, n: 1700, lava: 0.85, lit: V3(0.42, 0.30, 0.24), wind: V3(0.15, 0, 0.05) });
        const f = Math.max(0, Math.sin(t * 9) - 0.6) * (t > 1.2 && t < 1.6 || t > 2.6 && t < 2.9 ? 2.5 : 0);
        bolt(0, TOP.clone().add(V3(80, 600, 0)), TOP.clone().add(V3(-40, 260, 30)), t, 1, f);
        look(V3(lerp(-1150, -1000, u), lerp(120, 150, u), lerp(1650, 1450, u)), V3(0, lerp(560, 640, u), 0), 48); },
      hud(t) { fadeBlack(1 - t / 0.35); } },
    // 2 — 1 300 VOLCANS POTENTIELLEMENT ACTIFS : la Terre, des points incandescents apparaissent sur les continents
    { name: 'terre-volcans', start: T.sur, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const s = V3(0.9, 0.25, -0.45).normalize(); earthLook({ sun: s, rot: 1.6 + t * 0.03, volc: smooth(T.sur + 0.3, T.actifs, t), city: 0.25 }); earthUni.uT.value = t;
        const u = easeIO(k); camDir(V3(lerp(-0.35, -0.15, u), 0.35, 1), lerp(R * 5.2, R * 4.6, u), V3(0, 0, 0), 42); },
      hud(t) { const a = ease((t - T.n1300 + 0.2) / 0.4) * 0.95; label(540, 470, `${E.P2.count(0, 1300, clamp((t - T.sur - 0.2) / (T.actifs - T.sur)))} volcans potentiellement actifs`, a, 32, '#ffe1a0'); } },
    // 3 — TOUS QUI EXPLOSENT LE MÊME JOUR : une chaîne de volcans s'embrase à l'horizon
    { name: 'chaine', start: T.imagine, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('VOL'); volLook('dusk'); E.renderer.toneMappingExposure = 1.05;
        DIST.forEach((p, i) => { const ti = T.imagine + 0.25 + i * 0.28; const g = smooth(ti, ti + 2.2, t); if (g > 0) { plume(10 + i, p, 2100 + 300 * rand(i), 300, t, g, { w0: 70, um: 0.8, spd: 0.07, size: 1.35 }); fountain(p, t + i, 50, 50, 1.3 * clamp(g * 3)); } });
        mainErupt(t, smooth(T.explosent - 0.2, T.jour + 0.6, t) * 0.9 + 0.1, { H: 1500, n: 900, nf: 120 });
        const u = easeIO(k); look(V3(lerp(-300, 200, u), 380, 3000), V3(0, 600, -2500), 50); },
      hud(t) {} },
    // 4 — DES COLONNES DE CENDRES GÉANTES MONTENT VERS LE CIEL : contre-plongée sur la colonne
    { name: 'colonne', start: T.dabord, filter: dipIn(0.35),
      update(t, lt, k) { show('VOL'); volLook('day'); setSky({ day: 0.95, warm: 0.15, haze: [0.6, 0.6, 0.62] }); volUni.uVeg.value = 1;
        mainErupt(t, 0.35 + 0.65 * easeIO(k), { H: 2200, n: 2200, lava: 0.3, fount: false, fire: 0.6, lit: V3(0.55, 0.52, 0.5), dark: V3(0.16, 0.15, 0.14), spd: 0.06, wind: V3(0.06, 0, 0.02) });
        const u = easeIO(k); look(V3(900, 120, 1500), V3(0, lerp(500, 1300, u), 0), 50); },
      hud(t) {} },
    // 5 — PINATUBO 1991 : la colonne grimpe jusqu'à 35 km (échelle d'altitude)
    { name: 'pinatubo-35km', start: T.celle, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('VOL'); volLook('day'); setSky({ day: 0.95, warm: 0.2, haze: [0.62, 0.62, 0.64] }); const g = smooth(T.grimpe - 0.3, T.km + 0.4, t);
        mainErupt(t, 0.3 + 0.7 * g, { H: 3500, n: 2400, lava: 0.2, fount: false, fire: 0.4, lit: V3(0.58, 0.55, 0.52), dark: V3(0.18, 0.17, 0.16), um: 1, size: 1.1, wind: V3(0.05, 0, 0.02), spd: 0.05 });
        const u = easeIO(k); look(V3(lerp(-4300, -4700, u), 700, lerp(3000, 3300, u)), V3(0, 1750, 0), 46); ENV.uFogD.value.set(5000, 22000);
        const g2 = smooth(T.n35 - 0.5, T.km, t); const fwd = V3(0, 1750, 0).sub(cam.position).setY(0).normalize(); const lft = V3(fwd.z, 0, -fwd.x); const SX = lft.x * 700, SZ = lft.z * 700; SCALE35.set(SX, 3500, SZ); const a = V3(SX, 0, SZ), b = V3(SX, 3500, SZ); if (g2 > 0) { const e2 = a.clone().lerp(b, g2); E.line3(0, [a, e2], 0xffe1a0, 0.85, 1); for (let m = 0; m < 60; m++) E.dot(a.clone().lerp(e2, m / 60), 9, new THREE.Color(1, 0.88, 0.6).multiplyScalar(0.35)); }
        for (let i = 0; i <= 7; i++) { const y = lerp(0, 3500, i / 7); if (i / 7 <= g2) E.line3(1 + i, [V3(SX - 70, y, SZ), V3(SX + 70, y, SZ)], 0xffe1a0, 0.7, 1); } },
      hud(t) { label(540, 430, 'Pinatubo · 1991', ease((t - T.pina1) / 0.4) * 0.9, 32, '#ffffff'); tagP(SCALE35, '35 km', ease((t - T.n35) / 0.35) * 0.95, -40, 36, '#ffe1a0'); } },
    // 6 — PAS DE LA SUIE : ÉCLATS DE ROCHE ET DE VERRE (macro)
    { name: 'eclats-macro', start: T.et1, filter: dipIn(0.4),
      update(t, lt, k) { show('ASH'); ashLook(t); const u = easeIO(k); const o = ASH.position;
        const fz = smooth(T.minuscules - 0.3, T.eclats + 0.3, t);
        look(o.clone().add(V3(lerp(-6, 2, u), lerp(10, -6, u), lerp(70, 34, fz))), o.clone().add(V3(lerp(-2, 3, u), lerp(4, -8, u), -10)), 40);
        for (let i = 0; i < 1800; i++) { const p = V3((rand(i * 1.3) - 0.5) * 90, ((rand(i * 2.7) - 0.5) * 120 - t * 2.2 * (0.5 + rand(i))) % 60 + 0, -rand(i * 3.9) * 130 + 20); E.dot(o.clone().add(p), 0.08 + 0.18 * rand(i * 4.4), new THREE.Color(0.5, 0.32, 0.18).multiplyScalar(0.35 + 0.4 * rand(i * 5.5))); } },
      hud(t) { label(540, 470, 'cendre volcanique : < 2 mm', ease((t - T.minuscules) / 0.4) * 0.85, 28, '#ffe1a0'); } },
    // 7 — LES AVIONS RESTERAIENT AU SOL : aéroport, avions alignés, la cendre tombe
    { name: 'aeroport', start: T.les1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('AIR'); const g = smooth(T.les1, T.sol + 1, t); airLook(0.35 + 0.5 * g); const u = easeIO(k);
        look(AO.clone().add(V3(lerp(-150, -120, u), lerp(14, 10, u), lerp(70, 60, u))), AO.clone().add(V3(lerp(-10, 20, u), 5, -10)), 44);
        ashFall(t, 1400, 60, 3.0, 0.18, _c2.setRGB(0.22, 0.2, 0.19), 0.85, 1.5);
        plume(30, AO.clone().add(V3(900, 0, -2600)), 1400, 500, t, 1, { w0: 120, um: 0.9, spd: 0.04, fire: 0, lit: V3(0.4, 0.33, 0.28), dark: V3(0.14, 0.12, 0.11), alpha: 0.8 }); },
      hud(t) {} },
    // 8 — 2010 : UN SEUL VOLCAN ISLANDAIS, 100 000 VOLS ANNULÉS : volcan sous glacier, panache noir
    { name: 'islande', start: T.en2010, filter: dipIn(0.35),
      update(t, lt, k) { show('VOL'); volLook('ice'); volUni.uLava.value = 0; volUni.uCrat.value = 0.4;
        plume(40, TOP, 2200, 2000, t, 0.5 + 0.5 * easeIO(k), { w0: 60, wind: V3(0.9, 0, 0.35), um: 0.2, spd: 0.07, fire: 0.25, dark: V3(0.07, 0.065, 0.065), lit: V3(0.3, 0.29, 0.28), size: 1.05 });
        const u = easeIO(k); look(V3(lerp(-2600, -2300, u), lerp(260, 320, u), lerp(1800, 1500, u)), V3(500, 450, -200), 46); },
      hud(t) { label(540, 430, 'Islande · 2010', ease((t - T.n2010) / 0.4) * 0.9, 32, '#ffffff');
        label(540, 500, `${E.P2.count(0, 100000, clamp((t - T.annuler) / (T.vols - T.annuler + 0.3)))} vols annulés en 1 semaine`, ease((t - T.annuler) / 0.35) * 0.95, 32, '#ffe1a0'); } },
    // 9 — ENSUITE, LE CIEL S'ASSOMBRIT : plaine au soleil, le ciel vire au brun
    { name: 'ciel-sombre', start: T.ensuite, filter: dipIn(0.4),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; const d = easeIO(smooth(T.ensuite, T.les2, t)); E.renderer.toneMappingExposure = lerp(1.0, 0.9, d); fUni.uDead.value = 0; fUni.uSnow.value = 0;
        setEnv({ L: V3(0.4, lerp(0.55, 0.35, d), -0.75), LC: [lerp(1.45, 0.55, d), lerp(1.35, 0.42, d), lerp(1.2, 0.3, d)], amb: [lerp(0.26, 0.16, d), lerp(0.32, 0.13, d), lerp(0.45, 0.1, d)], fog: [lerp(0.62, 0.36, d), lerp(0.7, 0.28, d), lerp(0.82, 0.2, d)], fogD: [80, lerp(1200, 700, d)] });
        setSky({ day: lerp(1, 0.75, d), warm: lerp(0.05, 1.0, d), haze: [lerp(0.6, 0.45, d), lerp(0.7, 0.3, d), lerp(0.85, 0.18, d)] });
        const s = easeIO(k); look(V3(GR.x + lerp(-1.5, 0.5, s), fH(0, 7) + 1.6, 8).add(FO), V3(GR.x - 4, fH(0, -40) + lerp(8, 30, s), -60).add(FO), 52); followSky();
        ashFall(t, 500 * d, 25, 1.2, 0.05, _c2.setRGB(0.25, 0.22, 0.2), 0.6 * d, 0.6); },
      hud(t) {} },
    // 10 — DU SOUFRE QUI FORME UN VOILE TOUT EN HAUT DE L'ATMOSPHÈRE : limbe de la Terre, une fine couche dorée apparaît
    { name: 'voile-limbe', start: T.les2, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); const s = V3(-0.25, 0.25, -1).normalize(); earthLook({ sun: s, rot: 2.4 + t * 0.01, band: smooth(T.voile1 - 0.3, T.atmo + 0.5, t) * 1.2, volc: 1, erupt: 0.5, city: 0.6 }); earthUni.uT.value = t;
        const u = easeIO(k); const tg = V3(0, R * 0.98, 0); look(V3(lerp(-1.5, 1.0, u), R * 1.06, R * 1.9), tg.clone().add(V3(0, 0.25, -R)), 40);
        sunGlow(s, 600, 1.2); const bk = smooth(T.voile1 - 0.3, T.atmo + 0.5, t); if (bk > 0) { const c = cam.position.clone(); const dc = c.length(); const rr = R * 1.032; const ctr = c.clone().normalize().multiplyScalar(rr * rr / dc); const rad = rr * Math.sqrt(1 - rr * rr / (dc * dc));
          const e1 = new THREE.Vector3().crossVectors(c, V3(0, 0, 1)).normalize(), e2 = new THREE.Vector3().crossVectors(c, e1).normalize();
          for (let i = 0; i < 1500; i++) { const a = i / 1500 * 6.283; const p = ctr.clone().add(e1.clone().multiplyScalar(Math.cos(a) * rad)).add(e2.clone().multiplyScalar(Math.sin(a) * rad)); p.multiplyScalar(1 + (rand(i * 3.1) - 0.5) * 0.004); E.dot(p, 0.04, new THREE.Color(1, 0.72, 0.35).multiplyScalar(0.5 * bk * (0.6 + 0.4 * rand(i * 7.7)))); } } },
      hud(t) { tagP(V3(-R * 0.2, R * 1.03, -R * 0.15), 'voile de soufre', ease((t - T.voile1) / 0.35) * 0.9, -90, 28, '#ffe1a0'); } },
    // 11 — CE VOILE RENVOIE UNE PARTIE DE LA LUMIÈRE DU SOLEIL VERS L'ESPACE : rayons qui rebondissent
    { name: 'renvoi-lumiere', start: T.et2, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const s = V3(1, 0.05, -0.05).normalize(); earthLook({ sun: s, rot: 2.0 + t * 0.02, band: 1.1, veil: 0.25, city: 0.5 }); earthUni.uT.value = t;
        const u = easeIO(k); camDir(V3(lerp(-0.2, -0.1, u), 0.2, 1), lerp(R * 4.6, R * 4.3, u), V3(R * 0.7, 0, 0), 42);
        const g = smooth(T.renvoie - 0.4, T.lumiere + 0.3, t), b = smooth(T.lumiere, T.espace + 0.4, t);
        for (let i = 0; i < 9; i++) { const y = (i - 4) * R * 0.17, z = R * (0.15 + 0.35 * rand(i * 3.1)); const hit = V3(Math.sqrt(Math.max(0, R * R * 1.05 - y * y - z * z)), y, z); const from = hit.clone().add(s.clone().multiplyScalar(R * 3));
          const hp = from.clone().lerp(hit, g); for (let m = 0; m < 240; m++) E.dot(from.clone().lerp(hp, m / 240), 0.06, new THREE.Color(1, 0.9, 0.7).multiplyScalar(0.1));
          if (i % 2 === 0 && b > 0) { const n = hit.clone().normalize(); const rdir = s.clone().negate().reflect(n).normalize(); const end = hit.clone().add(rdir.multiplyScalar(R * 2.6 * b)); for (let m = 0; m < 70; m++) E.dot(hit.clone().lerp(end, m / 70), 0.08, new THREE.Color(1, 0.62, 0.28).multiplyScalar(0.22 * (1 - m / 90))); E.dot(hit, 0.08, new THREE.Color(1, 0.8, 0.5).multiplyScalar(b)); } } },
      hud(t) {} },
    // 12 — PINATUBO A REFROIDI TOUTE LA PLANÈTE D'ENVIRON 0,5 °C PENDANT PRÈS DE 2 ANS
    { name: 'refroidi', start: T.en1991, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); const s = V3(0.8, 0.3, 0.6).normalize(); const c = smooth(T.refroidi - 0.2, T.demi + 0.4, t); earthLook({ sun: s, rot: 0.8 + t * 0.06, band: 0.9, veil: 0.15, cool: c * 0.9, city: 0.2 }); earthUni.uT.value = t;
        const u = easeIO(k); camDir(V3(lerp(-0.25, 0.05, u), 0.3, 1), lerp(R * 5.6, R * 5.0, u), V3(0, 0, 0), 42); },
      hud(t) { label(540, 430, 'Pinatubo · 1991', ease((t - T.en1991) / 0.4) * 0.85, 30, '#ffffff');
        label(540, 500, `${(-0.5 * ease((t - T.planete) / (T.demi - T.planete + 0.4))).toFixed(1).replace('.', ',')} °C`, ease((t - T.planete) / 0.3) * 0.95, 40, '#bfe4ff');
        label(540, 565, 'pendant près de 2 ans', ease((t - T.ans + 0.5) / 0.35) * 0.9, 28, '#bfe4ff'); } },
    // 13 — 1815 : LE TAMBORA, EN INDONÉSIE : éruption de nuit au-dessus de la mer
    { name: 'tambora', start: T.et3, filter: dipIn(0.35),
      update(t, lt, k) { show('VOL', 'SEA'); volLook('night'); E.renderer.toneMappingExposure = 1.15; water.position.set(cam.position.x, 22, cam.position.z); waterMat.uniforms.uTop.value.setRGB(0.02, 0.025, 0.04); waterMat.uniforms.uHor.value.setRGB(0.12, 0.06, 0.04); waterMat.uniforms.uSharp.value = 80; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 0.08; waterMat.uniforms.uGlit.value = 0.2; ENV.uT.value = t;
        setEnv({ L: V3(0.15, 0.3, 0.95), LC: [0.5, 0.18, 0.06], amb: [0.02, 0.02, 0.03], fog: [0.04, 0.025, 0.025], fogD: [2000, 11000] });
        mainErupt(t + 3, 0.6 + 0.4 * easeIO(k), { H: 2600, n: 2400, lava: 1, nf: 420, lit: V3(0.35, 0.2, 0.14), dark: V3(0.06, 0.05, 0.05), fire: 1.6, um: 1, spd: 0.07 });
        const f = (t % 1.7 < 0.12 ? 1 : 0) + (t % 2.3 < 0.1 ? 0.8 : 0); bolt(0, TOP.clone().add(V3(-200, 1400, 100)), TOP.clone().add(V3(150, 700, -50)), t, 3, f); bolt(1, TOP.clone().add(V3(300, 1700, 0)), TOP.clone().add(V3(500, 1100, 100)), t, 7, (t % 2.9 < 0.1) ? 1 : 0);
        const u = easeIO(k); look(V3(lerp(-1900, -1700, u), 70, lerp(3300, 3000, u)), V3(0, lerp(900, 1100, u), 0), 48); },
      hud(t) { label(540, 430, 'Tambora · Indonésie · 1815', ease((t - T.tambora + 0.3) / 0.4) * 0.9, 30, '#ffffff'); label(540, 500, '1816 : « l\'année sans été »', ease((t - T.ete1 + 0.4) / 0.35) * 0.9, 30, '#ffe1a0'); } },
    // 14 — NEIGE EN PLEIN ÉTÉ, RÉCOLTES PERDUES : champs verts sous la neige
    { name: 'neige-ete', start: T.neige, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(smooth(T.recoltes - 0.3, T.europe + 0.5, t) * 0.9, 0.25 + 0.5 * smooth(T.neige, T.recoltes, t), 'last');
        setEnv({ L: V3(-0.5, 0.25, -0.85), LC: [0.8, 0.75, 0.7], amb: [0.24, 0.26, 0.3], fog: [0.6, 0.6, 0.62], fogD: [40, 600] }); setSky({ day: 0.9, warm: 0.1, haze: [0.66, 0.66, 0.68] }); E.renderer.toneMappingExposure = 1.0;
        const s = easeIO(k); look(V3(GR.x + lerp(1.5, -1.5, s), fH(0, 7) + lerp(0.9, 1.6, s), 7).add(FO), V3(GR.x - 3, fH(0, -20) + lerp(2, 5, s), -40).add(FO), 50); followSky();
        snowFall(t, 2600, 1.3, 0.03, 18, 0xb8bec8, 0.6); },
      hud(t) { label(540, 430, 'été 1816', ease((t - T.neige) / 0.35) * 0.9, 34, '#ffffff'); } },
    // 15 — ALORS, AVEC TOUS LES VOLCANS EN MÊME TEMPS ? La Terre se couvre d'un voile brun
    { name: 'terre-voile', start: T.alors1, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('EARTH'); const s = V3(0.85, 0.3, 0.5).normalize(); const v = smooth(T.alors1, T.les3 + 1.5, t); earthLook({ sun: s, rot: 1.2 + t * 0.05, volc: 1, erupt: 1, band: 1.3, veil: v, dim: lerp(1, 0.6, v), city: 0.2 }); earthUni.uT.value = t * 4;
        const u = easeIO(k); camDir(V3(lerp(-0.3, 0.0, u), 0.35, 1), lerp(R * 4.4, R * 5.4, u), V3(0, 0, 0), 42); },
      hud(t) {} },
    // 16 — UN HIVER VOLCANIQUE DE PLUSIEURS ANNÉES : la ville sous la neige, soleil voilé
    { name: 'hiver-volcanique', start: T.les3, filter: dipIn(0.35),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(0, 'dusk'); seaUni.uSnow.value = smooth(T.les3, T.hiver1 + 0.5, t) * 0.9 + 0.1; E.renderer.toneMappingExposure = 0.95;
        setEnv({ L: V3(-0.6, 0.12, -0.78), LC: [0.55, 0.4, 0.3], amb: [0.16, 0.16, 0.19], fog: [0.36, 0.32, 0.31], fogD: [150, 1100] }); setSky({ day: 0.7, warm: 0.6, haze: [0.42, 0.36, 0.33] });
        const s = easeIO(k); look(V3(lerp(-260, -200, s), lerp(120, 105, s), lerp(330, 300, s)), V3(lerp(60, 100, s), 20, -380), 50); snowFall(t, 2600, 2.2, 0.045, 30, 0x8a8e96, 1.0); },
      hud(t) { label(540, 470, 'hiver volcanique', ease((t - T.hiver1) / 0.4) * 0.85, 32, '#bfe4ff'); } },
    // 17 — REBONDISSEMENT : LA PLUPART DES ÉRUPTIONS, TU NE LES VOIS MÊME PAS : l'océan, la caméra plonge vers la surface
    { name: 'ocean', start: T.mais, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('SEA'); ENV.uT.value = t; setStars(0); E.renderer.toneMappingExposure = 1.0; water.position.set(cam.position.x, 0, cam.position.z);
        E.renderer.toneMappingExposure = 0.8; setEnv({ L: V3(0.1, 0.06, -1), LC: [1.1, 0.6, 0.35], amb: [0.12, 0.13, 0.2], fog: [0.45, 0.3, 0.28], fogD: [400, 2400] }); setSky({ day: 0.7, warm: 1.4, haze: [0.7, 0.42, 0.32] });
        waterMat.uniforms.uTop.value.setRGB(0.12, 0.16, 0.3); waterMat.uniforms.uHor.value.setRGB(0.72, 0.52, 0.44); waterMat.uniforms.uSharp.value = 140; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uGlit.value = 0.45; E.renderer.toneMappingExposure = 0.72;
        const u = easeIO(smooth(T.plupart, T.n8, t)); look(V3(0, lerp(14, 1.2, u), lerp(0, -30, k)), V3(0, lerp(10, -4, u), lerp(-60, -60, k) - 30), 50); followSky(); },
      hud(t) { fadeBlack(smooth(T.n8 - 0.35, T.n8, t) * 0.8); } },
    // 18 — 8 ÉRUPTIONS SUR 10 AU FOND DES OCÉANS : dorsale incandescente, bulles, neige marine
    { name: 'fond-ocean', start: T.n8, filter: dipIn(0.4),
      update(t, lt, k) { show('SEAF'); ENV.uT.value = t; seafLook(); const u = easeIO(k);
        look(SO.clone().add(V3(lerp(-30, -18, u), lerp(14, 9, u), lerp(40, 10, u))), SO.clone().add(V3(lerp(0, 2, u), -1, lerp(-10, -30, u))), 50);
        for (let i = 0; i < 260; i++) { const ph = (rand(i * 1.3) + t * (0.15 + 0.1 * rand(i * 2.1))) % 1; const z = (rand(i * 3.3) - 0.5) * 140 - 10; const x = -6 * Math.sin(z * 0.03) + (rand(i * 4.1) - 0.5) * 8;
          E.dot(SO.clone().add(V3(x + Math.sin(t * 2 + i) * 0.2, seaH(x, z) + ph * 25, z)), 0.06 + 0.08 * rand(i * 5.5), new THREE.Color(0.35, 0.5, 0.55).multiplyScalar(0.7 * (1 - ph))); }
        for (let i = 0; i < 700; i++) { const p = V3((rand(i * 6.1) - 0.5) * 70, (rand(i * 7.1)) * 30 - ((t * 0.3 * (0.5 + rand(i))) % 30), (rand(i * 8.1) - 0.5) * 90 - 10); E.dot(SO.clone().add(p).add(V3(0, 0, 0)), 0.03, new THREE.Color(0.12, 0.16, 0.17)); }
        for (let j = 0; j < 3; j++) { const vx = [-3, 4, -8][j], vz = [-20, -45, 5][j]; plume(60 + j, SO.clone().add(V3(vx, seaH(vx, vz) + 1, vz)), 30, 150, t, 1, { w0: 0.8, um: 0.1, spd: 0.25, fire: 0.2, dark: V3(0.015, 0.016, 0.018), lit: V3(0.05, 0.05, 0.055), wind: V3(0.05, 0, 0), alpha: 0.85, size: 1.2 }); } },
      hud(t) { label(540, 470, '8 éruptions sur 10', ease((t - T.n8) / 0.4) * 0.9, 34, '#ffe1a0'); } },
    // 19 — POUR LE CO2, LES VOLCANS NE SONT PAS LES CHAMPIONS : volcan qui dégaze tranquillement
    { name: 'degazage', start: T.et4, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('VOL'); volLook('day'); volUni.uLava.value = 0; volUni.uCrat.value = 0.15;
        plume(70, TOP, 700, 700, t, 1, { w0: 30, um: 0, spd: 0.05, fire: 0, dark: V3(0.6, 0.6, 0.62), lit: V3(0.85, 0.85, 0.86), wind: V3(0.6, 0, 0.2), alpha: 0.55, size: 0.9 });
        const u = easeIO(k); look(V3(lerp(1700, 1450, u), lerp(420, 380, u), lerp(1500, 1300, u)), V3(0, 260, 0), 46); },
      hud(t) {} },
    // 20 — LES HUMAINS EN REJETTENT AU MOINS 60 FOIS PLUS : la Terre de nuit, lumières des villes, barres de comparaison
    { name: 'humains-60x', start: T.chaque, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const s = V3(-1, 0.1, -0.4).normalize(); earthLook({ sun: s, rot: 1.0 + t * 0.03, city: lerp(0.4, 1.6, smooth(T.humains - 0.3, T.humains + 0.6, t)), volc: 0.6, erupt: 0 }); earthUni.uT.value = t;
        const u = easeIO(k); camDir(V3(lerp(0.3, 0.1, u), 0.4, 1), lerp(R * 4.8, R * 4.3, u), V3(0, -R * 0.15, 0), 42); },
      hud(t) { bars(t, T.n60 - 0.3, ease((t - T.chaque - 0.3) / 0.4) * 0.95); } },
    // 21 — LE VOLCAN LE PLUS PUISSANT, C'EST PEUT-ÊTRE NOUS : la ville la nuit, lumières orangées
    { name: 'ville-nuit', start: T.alors2, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityNight(); seaUni.uSnow.value = 0; const s = easeIO(k);
        setEnv({ L: V3(-0.3, 0.6, 0.6), LC: [0.07, 0.06, 0.06], amb: [0.04, 0.035, 0.04], fog: [0.09, 0.05, 0.035], fogD: [200, 1300] }); setSky({ day: 0.15, warm: 1.4, haze: [0.3, 0.14, 0.08] }); setStars(0.4);
        look(V3(lerp(-340, -310, s), lerp(530, 500, s), lerp(340, 300, s)), V3(lerp(50, 80, s), 0, -230), 46); },
      hud(t) {} },
    // 22 — ET TOI, TU SURVIVRAIS COMMENT À UN HIVER DE PLUSIEURS ANNÉES ? Forêt enneigée au crépuscule
    { name: 'foret-hiver', start: T.et5, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0.2, 1, 'last'); setEnv({ L: V3(-0.5, 0.12, -0.85), LC: [0.75, 0.5, 0.35], amb: [0.16, 0.17, 0.22], fog: [0.42, 0.38, 0.4], fogD: [60, 700] }); setSky({ day: 0.7, warm: 0.9, haze: [0.55, 0.45, 0.42] });
        const s = easeIO(k); look(V3(GR.x + lerp(-2, 1, s), fH(0, 7) + 2.2, 8).add(FO), V3(GR.x - 8, fH(0, -40) + lerp(24, 30, s), -60).add(FO), 50); snowFall(t, 2400, 1.2, 0.035, 22, 0xb8c0cc, 0.5); followSky(); },
      hud(t) {} },
    // 23 — ENVOIE ÇA / ABONNE-TOI : retour sur le volcan en éruption au crépuscule (boucle avec l'accroche)
    { name: 'fin', start: T.envoie, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('VOL'); volLook('dusk'); const u = easeIO(k);
        mainErupt(t, 1, { H: 1600, n: 1700, lava: 0.9, lit: V3(0.42, 0.30, 0.24), wind: V3(0.15, 0, 0.05) });
        const f = (t % 1.9 < 0.1) ? 1.4 : 0; bolt(0, TOP.clone().add(V3(-60, 650, 20)), TOP.clone().add(V3(40, 280, -20)), t, 9, f);
        look(V3(lerp(-950, -1500, u), lerp(140, 240, u), lerp(1400, 2300, u)), V3(0, lerp(600, 700, u), 0), 48); },
      hud(t) { fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.35; E.bloom.radius = 0.5; scene.fog = null; smReset();
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); L.rim.intensity = 0; scene.background.setRGB(0, 0, 0); starGrp.quaternion.identity();
    volUni.uCrat.value = 0; volUni.uLava.value = 0; seaUni.uSnow.value = 0; fUni.uWind.value = 0;
    u(t, lt, k); followSky(); smFlush(); }; });
  const sfx = [
    { t: 0.05, type: 'boom' }, { t: T.n1300, type: 'pop' }, { t: T.explosent, type: 'boom' }, { t: T.colonnes - 0.6, type: 'rise' }, { t: T.n35, type: 'ding' },
    { t: T.eclats, type: 'pop' }, { t: T.n100, type: 'boom' }, { t: T.voile1, type: 'pop' }, { t: T.demi, type: 'ding' }, { t: T.tambora, type: 'boom' },
    { t: T.hiver1, type: 'boom' }, { t: T.rebond - 0.5, type: 'rise' }, { t: T.n8, type: 'boom' }, { t: T.n60, type: 'boom' }, { t: T.nous, type: 'ding' },
  ];
  return { shots, sfx };
}
