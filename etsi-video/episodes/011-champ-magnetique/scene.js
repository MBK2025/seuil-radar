// Épisode 011 – Et si la Terre perdait son bouclier magnétique ? Style classic photoréaliste
// (base : bibliothèque des épisodes 003 à 008 : ciel, eau, ville, forêt, paysage montagneux, fumées, Terre vue de l'espace ; ajouts : astéroïde, boule de feu, cratère, tsunami, météores, dinosaures, oiseaux, observatoire, orbites, sonde DART).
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
    uniforms: { uDay: { value: 0 }, uSpace: { value: 1 }, uSun: { value: V3(0.6, 0.25, 0.75).normalize() }, uMilky: { value: 0.6 }, uWarm: { value: 0 }, uHaze: { value: new THREE.Color(0.75, 0.8, 0.86) }, uAur: { value: 0 }, uAT: { value: 0 }, uTopC: { value: new THREE.Color(0.07, 0.20, 0.50) }, uAurR: { value: 0 }, uAurH: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uDay; uniform float uSpace; uniform vec3 uSun; uniform float uMilky; uniform float uWarm; uniform vec3 uHaze; uniform float uAur; uniform float uAT; uniform vec3 uTopC; uniform float uAurR; uniform float uAurH; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float y = d.y;
        vec3 night = mix(vec3(0.010, 0.016, 0.034), vec3(0.0015, 0.003, 0.009), smoothstep(-0.05, 0.6, y));
        vec3 day = mix(uHaze, uTopC, smoothstep(-0.02, 0.45, y));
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
          float ray = pow(fbm3(vec3(cx * 5.0, 0.0, uAT * 0.4)), 2.2); float base = 0.10 + 0.07 * sin(az * 2.0 + uAT * 0.25) + 0.04 * fbm(vec3(az * 6.0, uAT * 0.3, 2.0)); float hh = y - base - uAurH;
          float cur = smoothstep(0.0, 0.025, hh) * exp(-max(hh, 0.0) * mix(6.0, 2.6, clamp(uAurH * 8.0, 0.0, 1.0))) * ray * smoothstep(0.35, 0.65, fbm(vec3(az * 1.3, 3.0, uAT * 0.08)));
          c += mix(mix(vec3(0.08, 0.95, 0.42), vec3(0.55, 0.2, 0.85), smoothstep(0.04, 0.3, hh)), mix(vec3(0.95, 0.12, 0.16), vec3(0.75, 0.1, 0.45), smoothstep(0.04, 0.3, hh)), uAurR) * cur * uAur * 0.55; }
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
    u.uSun.value.copy(o.sun ?? ENV.uL.value); if (o.haze) u.uHaze.value.setRGB(...o.haze); u.uTopC.value.setRGB(...(o.top ?? [0.07, 0.20, 0.50])); u.uAurR.value = o.aurR ?? 0; u.uAurH.value = o.aurH ?? 0; };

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


  // ======================= EARTH : la Terre vue de l'espace (+ impact, onde de choc, suie) =======================
  const R = 10; const SUN_DIR = V3(1, 0.15, 0.55).normalize();
  const earthUni = { uSun: { value: SUN_DIR.clone() }, uCity: { value: 0.3 }, uDim: { value: 1 }, uVeil: { value: 0 }, uSoot: { value: 1 }, uT: { value: 0 }, uAmbE: { value: 0.003 },
    uImpP: { value: V3(0, 0, 1) }, uImpK: { value: 0 }, uRing: { value: 0 }, uRingA: { value: 0 }, uDust: { value: 0 }, uBO: { value: -1 }, uAurE: { value: 0 } };
  const earthMat = new THREE.ShaderMaterial({ uniforms: earthUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uCity; uniform float uDim; uniform float uVeil; uniform float uSoot; uniform float uT; uniform float uAmbE;
      uniform vec3 uImpP; uniform float uImpK; uniform float uRing; uniform float uRingA; uniform float uDust; uniform float uBO; uniform float uAurE; varying vec3 vP; varying vec3 vN; varying vec3 vW;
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
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, land * (h + det * 0.4), 0.35);
        vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(Nb, L), ndl0 = dot(N, L);
        float diff = clamp(ndl, 0.0, 1.0) * smoothstep(-0.08, 0.12, ndl0);
        vec3 c = col * diff * 2.2 * uDim + col * uAmbE;
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 260.0) * (1.0 - land) * (1.0 - ice);
        c += vec3(1.0, 0.92, 0.8) * spec * 0.45 * smoothstep(0.0, 0.2, ndl0) * uDim;
        float night = 1.0 - smoothstep(-0.12, 0.04, ndl0);
        float city = step(0.7, noise(p * 90.0)) * smoothstep(0.45, 0.7, fbm(p * 8.0 + 2.0)) * land * (1.0 - ice) * (1.0 - dry * 0.7);
        float bo = smoothstep(uBO - 0.12, uBO + 0.12, (p.x * 0.8 + p.y * 0.2) * 0.5 + 0.5 + (noise(p * 14.0) - 0.5) * 0.12); c += vec3(1.0, 0.62, 0.25) * city * night * 0.9 * uCity * bo;
        float aov = exp(-pow((abs(p.y) - 0.915 + (fbm(vec3(atan(p.z, p.x) * 2.0, 1.0, 3.0)) - 0.5) * 0.03) / 0.011, 2.0)) * smoothstep(0.35, 0.7, fbm(vec3(atan(p.z, p.x) * 3.0, uT * 0.1, 5.0))) * (0.35 + 0.9 * fbm(vec3(atan(p.z, p.x) * 7.0, uT * 0.3, p.y * 30.0))); c += vec3(0.12, 1.0, 0.5) * aov * uAurE * (0.25 + 0.75 * night) * 0.7;
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0); c += vec3(0.25, 0.5, 1.0) * fr * smoothstep(-0.2, 0.4, ndl0) * 0.9 * uDim;
        // impact : nuage de poussière qui s'étend, onde de choc, point incandescent
        vec3 ip = normalize(uImpP); float di = acos(clamp(dot(p, ip), -1.0, 1.0)); float dn = fbm(p * 9.0 + 2.0);
        float dust = uDust * smoothstep(uRing * 1.02 + 0.005, uRing * 0.3, di + (dn - 0.5) * 0.08) * (0.55 + 0.6 * fbm(p * 22.0));
        c = mix(c, vec3(0.30, 0.24, 0.19) * (diff * 1.7 * uDim + 0.015) * (0.7 + 0.6 * dn), clamp(dust, 0.0, 1.0) * 0.92);
        float ring = exp(-pow((di - uRing) / (0.004 + uRing * 0.025), 2.0)) * uRingA * (0.45 + 0.9 * fbm(p * 30.0));
        c += vec3(1.0, 0.72, 0.42) * ring * 0.6;
        float core = uImpK * (exp(-pow(di / 0.012, 2.0)) * 4.0 + exp(-pow(di / 0.04, 2.0)) * 0.6 * (0.6 + 0.8 * fbm(p * 40.0)) + exp(-pow(di / 0.12, 2.0)) * 0.08);
        c += vec3(1.0, 0.5, 0.18) * core;
        // voile de suie
        vec3 vc = mix(vec3(0.30, 0.25, 0.18), vec3(0.075, 0.062, 0.052), uSoot);
        vec3 veil = vc * (0.6 + 0.6 * fbm(p * 5.0 + uT * 0.02)) * (diff * 1.6 * uDim + 0.02);
        c = mix(c, veil, clamp(uVeil, 0.0, 1.0) * 0.9 * (0.45 + 0.55 * smoothstep(0.2, 0.8, fbm(p * 3.0 + vec3(uT * 0.01, 0.0, 0.0)) + uVeil * 0.6)));
        gl_FragColor = vec4(c, 1.0); }` });
  const cloudMat = new THREE.ShaderMaterial({ uniforms: { uSun: earthUni.uSun, uT: earthUni.uT, uDim: earthUni.uDim, uVeil: earthUni.uVeil }, vertexShader: VS, transparent: true, depthWrite: false,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uT; uniform float uDim; uniform float uVeil; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 q = p * 3.2 + vec3(uT * 0.01, 0.0, 0.0);
        float w = fbm(q + fbm(q * 1.5) * 1.4); float a = smoothstep(0.52, 0.76, w) * (0.75 + 0.25 * fbm(p * 20.0)); a *= 1.0 - smoothstep(0.7, 0.9, abs(p.y)) * 0.85;
        float ndl = dot(normalize(vN), normalize(uSun)); float diff = smoothstep(-0.1, 0.5, ndl);
        vec3 col = mix(vec3(1.0, 0.98, 0.95), vec3(0.22, 0.19, 0.17), uVeil);
        gl_FragColor = vec4(col * (0.02 + 2.0 * diff * clamp(ndl + 0.15, 0.0, 1.0)) * uDim, a * 0.85); }` });
  const atmoMat = new THREE.ShaderMaterial({ uniforms: { uSun: earthUni.uSun, uDim: earthUni.uDim, uVeil: earthUni.uVeil }, vertexShader: VS, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSun; uniform float uDim; uniform float uVeil; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = -normalize(vN);
        float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 1.6); float lit = smoothstep(-0.35, 0.5, dot(-N, normalize(uSun)));
        float a = smoothstep(0.0, 0.35, abs(dot(N, V)));
        vec3 col = mix(vec3(0.5, 0.35, 0.3), vec3(0.25, 0.5, 1.0), smoothstep(-0.25, 0.2, dot(-N, normalize(uSun)))); col = mix(col, vec3(0.35, 0.25, 0.18), uVeil * 0.8);
        gl_FragColor = vec4(col * a * lit * 1.1 * (1.0 - rim * 0.3) * uDim * (1.0 - uVeil * 0.4), 1.0); }` });
  const EARTH = new THREE.Group(); scene.add(EARTH);
  const spin = new THREE.Group(); EARTH.add(spin);
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 160, 80), earthMat));
  const cloudS = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 128, 64), cloudMat); spin.add(cloudS);
  EARTH.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.045, 96, 48), atmoMat));
  const DEG = Math.PI / 180;
  const latlon = (la, lo) => V3(Math.cos(la * DEG) * Math.sin(lo * DEG), Math.sin(la * DEG), Math.cos(la * DEG) * Math.cos(lo * DEG));
  const IMP = latlon(21, 20);   // point d'impact (repère de la Terre qui tourne)
  const camDir = (dir, dist, lookAt = V3(0, 0, 0), fov = 42) => { cam.position.copy(lookAt).add(dir.clone().normalize().multiplyScalar(dist)); cam.fov = fov; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(lookAt); };
  const earthLook = (o = {}) => { lightsOff(); setSky({ space: 1, milky: 0.7 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95;
    earthUni.uSun.value.copy(o.sun ?? SUN_DIR); earthUni.uCity.value = o.city ?? 0.3; earthUni.uDim.value = o.dim ?? 1; earthUni.uVeil.value = o.veil ?? 0; earthUni.uSoot.value = o.soot ?? 1;
    earthUni.uImpP.value.copy(IMP); earthUni.uImpK.value = o.impK ?? 0; earthUni.uRing.value = o.ring ?? 0; earthUni.uRingA.value = o.ringA ?? 0; earthUni.uDust.value = o.dust ?? 0; earthUni.uBO.value = o.bo ?? -1; earthUni.uAurE.value = o.aurE ?? 0;
    spin.rotation.set(0.35, o.rot ?? 0, 0); EARTH.updateMatrixWorld(true); };
  const impWorld = () => IMP.clone().applyQuaternion(spin.quaternion).applyQuaternion(EARTH.quaternion).normalize();
  const sunGlow = (p, d, k = 1) => { E.dot(p, d * 0.008, new THREE.Color(1, 0.96, 0.9).multiplyScalar(1.4 * k)); for (let i = 1; i <= 16; i++) E.dot(p, d * 0.008 * (1 + i * 0.28), new THREE.Color(1, 0.8, 0.55).multiplyScalar(0.022 * k * Math.exp(-i * 0.12))); return p; };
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
  // ======================= OBS : observatoire en montagne, la nuit (1 u = 1 m) =======================
  const OBS = new THREE.Group(); scene.add(OBS); OBS.position.set(60000, 0, 0); const OO = OBS.position;
  const obH = (x, z) => { const r = Math.hypot(x, z); let h = -Math.max(0, r - 26) * 0.32 - Math.max(0, r - 120) * 0.25 + 1.5 * (f2(x / 30, z / 30) - 0.5) * smooth(18, 40, r) + 6 * (ridge(x / 60, z / 60) - 0.5) * smooth(30, 90, r);
    h += 1100 * Math.max(0, ridge(x / 650 + 3, z / 650) - 0.38) * smooth(500, 1600, r); return h; };
  const obMat = rockMat(1); obMat.uniforms.uSnowH.value = 60;
  { const g = heightGeo(4000, 4000, 400, 400, 0, 0, obH); OBS.add(new THREE.Mesh(g, obMat)); }
  { const conc = new THREE.MeshPhysicalMaterial({ color: 0xa9a59c, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15 });
    const domeM = new THREE.MeshPhysicalMaterial({ color: 0xdfe2e6, roughness: 0.42, metalness: 0.7, clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 0.22 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.2, 9, 64), conc); base.position.y = 4.5; OBS.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9.05, 0.25, 8, 64), domeM); ring.rotation.x = Math.PI / 2; ring.position.y = 9; OBS.add(ring);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(9.1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), domeM); dome.position.y = 9; OBS.add(dome); OBS.userData.dome = dome;
    const slit = new THREE.Mesh(new THREE.SphereGeometry(9.16, 8, 32, -0.13, 0.26, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x120706 })); dome.add(slit);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(9.12, 8, 24, -0.1, 0.2, 0.25, 1.2), new THREE.MeshBasicMaterial({ color: 0x4a0c08, transparent: true, opacity: 0.55 })); dome.add(glow);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 7, 24), new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.5, metalness: 0.6 })); tube.position.set(0, 3.0, 4.0); tube.rotation.x = 0.75; dome.add(tube);
    const annex = new THREE.Mesh(new E.RoundedBoxGeometry(14, 5, 9, 2, 0.3), conc); annex.position.set(-14, 2.5, 4); OBS.add(annex);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshBasicMaterial({ color: 0x6a3a22 })); door.position.set(-14, 1.25, 8.52); OBS.add(door);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(26, 27, 1, 64), new THREE.MeshStandardMaterial({ color: 0x55534f, roughness: 0.95 })); pad.position.y = -0.45; OBS.add(pad); }
  const obsLook = () => { E.renderer.toneMappingExposure = 1.25; setEnv({ L: V3(-0.5, 0.45, 0.6), LC: [0.16, 0.19, 0.27], amb: [0.03, 0.036, 0.055], fog: [0.02, 0.025, 0.04], fogD: [400, 3500] }); setSky({ day: 0, milky: 1.3 }); setStars(1); followSky(); };

  // ======================= BOUCLIER : magnétosphère + vent solaire (repère EARTH, R = 10) =======================
  const shUni = { uT: { value: 0 }, uA: { value: 1 }, uDis: { value: 0 } };
  const shieldMat = new THREE.ShaderMaterial({ uniforms: shUni, vertexShader: VS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    fragmentShader: NOISE + `uniform float uT; uniform float uA; uniform float uDis; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN); float fr = pow(1.0 - abs(dot(N, V)), 2.2);
        float ang = atan(vP.z, vP.x); float st = fbm(vec3(vP.y * 0.06 - uT * 0.35, ang * 2.0, 1.0)); float st2 = noise(vec3(vP.y * 0.25 - uT * 0.9, ang * 9.0, 3.0));
        float nose = smoothstep(-8.0, 22.0, vP.y); float dis = smoothstep(uDis * 1.1 - 0.15, uDis * 1.1 + 0.05, fbm(vP * 0.12 + 4.0));
        vec3 col = mix(vec3(0.20, 0.42, 1.0), vec3(0.55, 0.32, 1.0), st) * (0.55 + 0.9 * st2 * st);
        float a = fr * 0.12 * uA * nose * (0.45 + 0.9 * st * st2);
        a *= (uDis > 0.001 ? dis : 1.0);
        vec3 c = col * a;
        gl_FragColor = vec4(c, 1.0); }` });
  const SHA = R * 2.4;
  const SHIELD = new THREE.Mesh((() => { const pts = []; for (let i = 0; i <= 80; i++) { const r = Math.pow(i / 80, 1.15) * SHA * 2.3; pts.push(new THREE.Vector2(r, SHA - r * r / (4 * SHA))); } return new THREE.LatheGeometry(pts, 96); })(), shieldMat);
  EARTH.add(SHIELD); SHIELD.visible = false;
  const setShield = (S, a, dis = 0) => { SHIELD.visible = a > 0.01; SHIELD.quaternion.setFromUnitVectors(V3(0, 1, 0), S.clone().normalize()); shUni.uA.value = a; shUni.uDis.value = dis; };
  const WP = Array.from({ length: 1000 }, (_, i) => ({ y: rand(i * 1.71 + 0.3) - 0.5, z: rand(i * 2.93 + 0.7) - 0.5, ph: rand(i * 3.37), sp: 0.75 + 0.5 * rand(i * 4.13) }));
  const _wu = V3(0, 0, 0), _ww = V3(0, 0, 0), _wp = V3(0, 0, 0);
  // o : S (direction du Soleil), cen, rad (rayon planète), shield 0..1, n, span, bright, width, hit (couleur des impacts)
  const solarWind = (t, o) => { const S = o.S.clone().normalize(), cen = o.cen ?? V3(0, 0, 0), rad = o.rad ?? R, k = o.shield ?? 1, n = o.n ?? 900, span = o.span ?? 80, W0 = o.width ?? 64, A = o.A ?? SHA;
    _wu.crossVectors(S, Math.abs(S.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0)).normalize(); _ww.crossVectors(S, _wu);
    const br = o.bright ?? 1;
    for (let i = 0; i < n; i++) { const P = WP[i]; const oy = P.y * W0, oz = P.z * W0; const r0 = Math.hypot(oy, oz) + 1e-4; const ph = (P.ph + t * 0.16 * P.sp) % 1;
      const vis = Math.sin(ph * Math.PI); const NT = o.trail ?? 5;
      for (let m = 0; m < NT; m++) { const s = span * (1 - 2 * ph) + m * (o.step ?? 0.7); const rb2 = s < A ? 4 * A * (A - s) : 0; const r = Math.sqrt(r0 * r0 + k * rb2 * 1.05);
        if (r < rad * 1.02) { const sh = Math.sqrt(Math.max(0, rad * rad * 1.04 - r * r)); if (s < sh) { if (m === 0 && s > sh - 1.6 && (o.hit ?? true)) { _wp.copy(cen).addScaledVector(S, sh).addScaledVector(_wu, oy * r / r0).addScaledVector(_ww, oz * r / r0);
              E.dot(_wp, 0.35 + 0.3 * rand(i + Math.floor(t * 9)), new THREE.Color(0.35, 0.75, 1.0).multiplyScalar(0.35 * br)); } break; } }
        _wp.copy(cen).addScaledVector(S, s).addScaledVector(_wu, oy * r / r0).addScaledVector(_ww, oz * r / r0);
        const dc = _wp.distanceTo(cam.position); if (dc < 14) continue; E.dot(_wp, (o.size ?? 0.13), new THREE.Color(1.0, 0.86, 0.62).multiplyScalar(0.5 * vis * br * (1 - m / NT) * smooth(14, 30, dc))); } } };
  // lignes de champ d'un dipôle (E.line3) ; flip inverse la polarité (couleur), a = opacité
  const fieldLines = (cen, axis, a, o = {}) => { if (a <= 0.01) return; const ax = axis.clone().normalize(); const b1 = new THREE.Vector3().crossVectors(ax, V3(1, 0, 0.3)).normalize(), b2 = new THREE.Vector3().crossVectors(ax, b1);
    const Ls = o.Ls ?? [1.7, 2.5, 3.6]; const nLon = o.nLon ?? 8; let idx = o.i0 ?? 0;
    for (let j = 0; j < nLon; j++) { const lon = j / nLon * Math.PI * 2 + (o.rot ?? 0); const dir = b1.clone().multiplyScalar(Math.cos(lon)).addScaledVector(b2, Math.sin(lon));
      Ls.forEach((Lv, li) => { const th0 = Math.asin(Math.sqrt(1 / Lv)); const pts = []; for (let q = 0; q <= 80; q++) { const th = th0 + (Math.PI - 2 * th0) * q / 80; const rr = Lv * R * Math.sin(th) ** 2;
          pts.push(cen.clone().addScaledVector(ax, rr * Math.cos(th)).addScaledVector(dir, rr * Math.sin(th))); }
        E.line3(idx++, pts, o.col ?? 0x8fb8ff, a * (0.5 - li * 0.1), o.prog ?? 1); }); } };

  // ======================= CORE : la Terre en coupe (1 u = 637 km, R = 10) =======================
  const CORE = new THREE.Group(); scene.add(CORE); CORE.position.set(-60000, 0, 0); const CRO = CORE.position;
  const cutEarthMat = new THREE.ShaderMaterial({ uniforms: earthUni, vertexShader: VS, fragmentShader: earthMat.fragmentShader.replace('void main(){ vec3 p = normalize(vP);', 'void main(){ if (vP.x > 0.0 && vP.z > 0.0) discard; vec3 p = normalize(vP);') });
  const coreSpin = new THREE.Group(); CORE.add(coreSpin);
  coreSpin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 160, 80), cutEarthMat));
  const cutUni = { uT: { value: 0 }, uC: { value: CRO.clone() }, uL: { value: V3(0.5, 0.6, 0.7).normalize() }, uHot: { value: 1 } };
  const cutMat = new THREE.ShaderMaterial({ uniforms: cutUni, side: THREE.DoubleSide, vertexShader: VS,
    fragmentShader: NOISE + `uniform float uT; uniform vec3 uC; uniform vec3 uL; uniform float uHot; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 q = (vW - uC) / ${R.toFixed(1)}; vec2 pq = vec2(q.x + q.z, q.y); float r = length(q); float a = atan(pq.y, pq.x); vec3 c;
        float n1 = fbm(vec3(pq * 6.0, 1.0)); float fine = noise(vec3(pq * 60.0, 2.0));
        if (r > 0.985) { c = mix(vec3(0.20, 0.16, 0.12), vec3(0.32, 0.27, 0.2), n1) * (0.8 + 0.3 * fine) * 0.9; }
        else if (r > 0.546) { float m = (r - 0.546) / 0.439; float cv = fbm(vec3(pq * 3.0 + vec2(0.0, uT * 0.02), uT * 0.03)); float pl = fbm(vec3(r * 14.0, a * 4.0 + cv * 2.0, 4.0));
          vec3 hot = vec3(0.95, 0.30, 0.05), cool = vec3(0.26, 0.09, 0.05); c = mix(hot, cool, smoothstep(0.0, 1.0, m + (cv - 0.5) * 0.35)) * (0.7 + 0.55 * pl) * (0.85 + 0.2 * fine);
          c *= mix(1.0, 0.55, smoothstep(0.9, 1.0, m)); }
        else if (r > 0.19) { float m = (r - 0.19) / 0.356; float sw = fbm(vec3(r * 9.0 - uT * 0.15, a * 3.0 + uT * 0.35 + fbm(vec3(pq * 4.0, uT * 0.1)) * 3.0, uT * 0.12));
          float sw2 = fbm(vec3(pq * 14.0 + vec2(uT * 0.2, 0.0), uT * 0.3)); vec3 lo = vec3(1.0, 0.42, 0.07), hi = vec3(1.0, 0.72, 0.28);
          c = mix(lo, hi, smoothstep(0.35, 0.75, sw * 0.7 + sw2 * 0.4)) * (0.75 + 0.45 * sw) * uHot; c *= 0.9 + 0.2 * (1.0 - m); }
        else { c = mix(vec3(1.0, 0.86, 0.58), vec3(1.0, 0.95, 0.8), 1.0 - r / 0.19) * (1.05 + 0.1 * n1) * uHot; }
        float lines = exp(-pow((r - 0.546) / 0.004, 2.0)) + exp(-pow((r - 0.19) / 0.004, 2.0)) + exp(-pow((r - 0.985) / 0.003, 2.0)) * 0.6; c *= 1.0 - 0.45 * clamp(lines, 0.0, 1.0);
        vec3 N = normalize(vN); float ndl = clamp(abs(dot(N, uL)), 0.0, 1.0); c *= 0.75 + 0.35 * ndl;
        gl_FragColor = vec4(c, 1.0); }` });
  { const f1 = new THREE.Mesh(new THREE.CircleGeometry(R * 0.9995, 160, -Math.PI / 2, Math.PI), cutMat); f1.rotation.y = -Math.PI / 2; coreSpin.add(f1);
    const f2m = new THREE.Mesh(new THREE.CircleGeometry(R * 0.9995, 160, -Math.PI / 2, Math.PI), cutMat); coreSpin.add(f2m); }
  const coreLook = () => { lightsOff(); setSky({ space: 1, milky: 0.7 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95; earthUni.uSun.value.copy(V3(0.7, 0.4, 0.8).normalize()); earthUni.uCity.value = 0.3; earthUni.uDim.value = 1; earthUni.uVeil.value = 0; earthUni.uImpK.value = 0; earthUni.uDust.value = 0; earthUni.uRingA.value = 0; earthUni.uAurE.value = 0; earthUni.uBO.value = -1; };

  // ======================= SUNG : le Soleil (1 u = 7 000 km, rayon 100) =======================
  const SUNG = new THREE.Group(); scene.add(SUNG); SUNG.position.set(0, 0, 60000); const SGO = SUNG.position; const RS = 100;
  const sunUni = { uT: { value: 0 }, uAct: { value: 0 } };
  const sunMat = new THREE.ShaderMaterial({ uniforms: sunUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform float uT; uniform float uAct; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 V = normalize(cameraPosition - vW); float mu = max(dot(normalize(vN), V), 0.0);
        float g = noise(p * 70.0 + vec3(uT * 0.25)); float g2 = noise(p * 150.0 - vec3(uT * 0.4)); float big = fbm(p * 6.0 + vec3(uT * 0.03));
        float cells = smoothstep(0.25, 0.75, g * 0.65 + g2 * 0.35);
        vec3 col = mix(vec3(0.95, 0.38, 0.06), vec3(1.0, 0.68, 0.24), cells) * (0.85 + 0.3 * big);
        float spot = smoothstep(0.72, 0.8, fbm(p * 3.0 + 11.0)) * smoothstep(0.3, 0.6, 1.0 - abs(p.y)); col = mix(col, vec3(0.22, 0.06, 0.02), spot * 0.85);
        float fac = smoothstep(0.62, 0.7, fbm(p * 3.0 + 11.0)) * (1.0 - spot) * (0.5 + uAct); col += vec3(1.0, 0.7, 0.35) * fac * 0.35;
        col *= 0.35 + 0.75 * pow(mu, 0.45);
        gl_FragColor = vec4(col * 1.05, 1.0); }` });
  SUNG.add(new THREE.Mesh(new THREE.SphereGeometry(RS, 128, 64), sunMat));
  const coronaMat = new THREE.ShaderMaterial({ uniforms: sunUni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uT; uniform float uAct; varying vec2 vU; void main(){ float r = length(vU) * 4.0; if (r < 0.98) discard; float a = atan(vU.y, vU.x);
      float st = fbm(vec3(a * 5.0, r * 1.5 - uT * 0.15, 1.0)); float g = exp(-(r - 1.0) * 3.2) * (0.6 + 0.7 * st) + exp(-(r - 1.0) * 14.0) * 0.6;
      gl_FragColor = vec4(vec3(1.0, 0.55, 0.2) * g * (0.55 + 0.4 * uAct), 1.0); }` });
  const CORONA = new THREE.Mesh(new THREE.PlaneGeometry(RS * 8, RS * 8), coronaMat); SUNG.add(CORONA);
  const PROM = Array.from({ length: 6 }, (_, i) => ({ a: rand(i * 5.1) * 6.283, h: 0.15 + 0.25 * rand(i * 2.2), w: 0.08 + 0.1 * rand(i * 3.3) }));
  const sunLook = (t, act = 0) => { lightsOff(); setSky({ space: 1, milky: 0.4 }); setStars(0.6); followSky(); E.renderer.toneMappingExposure = 0.9; sunUni.uT.value = t; sunUni.uAct.value = act; CORONA.lookAt(cam.position); CORONA.position.set(0, 0, 0);
    // protubérances sur le bord visible
    const V = cam.position.clone().sub(SGO).normalize(); const b1 = new THREE.Vector3().crossVectors(V, V3(0, 1, 0)).normalize(), b2 = new THREE.Vector3().crossVectors(V, b1);
    PROM.forEach((p, i) => { const a0 = p.a + t * 0.01; for (let k = 0; k <= 70; k++) { const u = k / 70; const a = a0 + (u - 0.5) * p.w * 2; const hh = Math.sin(u * Math.PI) * p.h * RS * (0.9 + 0.1 * Math.sin(t + i));
        const d = b1.clone().multiplyScalar(Math.cos(a)).addScaledVector(b2, Math.sin(a)); const pos = SGO.clone().addScaledVector(d, RS + hh).addScaledVector(V, -2);
        E.dot(pos, 1.0 + 1.2 * rand(k + i * 50), new THREE.Color(1, 0.25, 0.06).multiplyScalar(0.2 * (0.6 + 0.4 * n2(k * 0.3 + t * 2, i)))); } }); };
  // particules éjectées vers la caméra (vent / tempête)
  const sunWind = (t, n, k, spd = 0.25, spread = 1) => { const V = cam.position.clone().sub(SGO).normalize(); const b1 = new THREE.Vector3().crossVectors(V, V3(0, 1, 0)).normalize(), b2 = new THREE.Vector3().crossVectors(V, b1);
    for (let i = 0; i < n; i++) { const ph = (rand(i * 1.3) + t * spd * (0.7 + 0.6 * rand(i * 2.1))) % 1; const a = rand(i * 3.1) * 6.283, rr = Math.sqrt(rand(i * 4.7)) * RS * 0.95 * spread;
      const st = SGO.clone().addScaledVector(b1, Math.cos(a) * rr).addScaledVector(b2, Math.sin(a) * rr); const D = st.clone().sub(SGO).normalize().lerp(V, 0.6).normalize();
      const p = st.addScaledVector(D, RS * 0.1 + ph * RS * 3.2); const vis = Math.sin(ph * Math.PI) * k;
      for (let m = 0; m < 2; m++) E.dot(p.clone().addScaledVector(D, -m * 5), 1.3 - m * 0.4, new THREE.Color(1, 0.78, 0.5).multiplyScalar(0.45 * vis * (1 - m * 0.4))); } };

  // ======================= SAT : satellite en orbite (dans le repère EARTH) =======================
  const SAT = new THREE.Group(); scene.add(SAT); SAT.visible = false;
  { const cellTex = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#0c1426'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7d8aa0'; g.lineWidth = 1.2; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,90,160,${rand(i) * 0.25})`; g.fillRect(rand(i * 2) * w, rand(i * 3) * h, 16, 16); } }, 1);
    cellTex.wrapS = cellTex.wrapT = THREE.ClampToEdgeWrapping;
    const foil = new THREE.MeshPhysicalMaterial({ color: 0xc8a050, roughness: 0.3, metalness: 1.0, clearcoat: 0.3, envMapIntensity: 1.3 });
    foil.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFo = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;\n' + NOISE).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (fbm(vFo * 60.0) - 0.5) * 0.5, 0.05, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float cr = fbm(vFo * 45.0); normal = normalize(normal + vec3(dFdx(cr), dFdy(cr), 0.0) * 25.0); }'); };
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.14), foil); SAT.add(body);
    const white = new THREE.MeshPhysicalMaterial({ color: 0xe2e2dc, roughness: 0.45, metalness: 0.1, clearcoat: 0.4 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.15), white); top.position.y = 0.115; SAT.add(top);
    const panelM = new THREE.MeshPhysicalMaterial({ map: cellTex, roughness: 0.25, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.2, side: THREE.DoubleSide });
    const frameM = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.4, metalness: 0.8 });
    [-1, 1].forEach(s => { for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), panelM); p.position.set(s * (0.2 + k * 0.31), 0, 0); p.rotation.x = -0.3; SAT.add(p); }
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.0, 6), frameM); boom.rotation.z = Math.PI / 2; boom.position.set(s * 0.55, 0, 0); SAT.add(boom); });
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 12, 0, Math.PI * 2, 0, 0.9), white); dish.rotation.x = Math.PI; dish.position.set(0, -0.2, 0.02); SAT.add(dish);
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), frameM); feed.position.set(0, -0.17, 0.02); SAT.add(feed);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.25, 6), frameM); ant.position.set(0.05, 0.24, 0.03); SAT.add(ant); }

  // ======================= TELE : télégraphe de 1859 sur un bureau (1 u = 1 m) =======================
  const TELE = new THREE.Group(); scene.add(TELE); TELE.position.set(60000, 0, 60000); const TO = TELE.position;
  const lampLight = new THREE.PointLight(0xffb066, 0, 6, 1.6); TELE.add(lampLight); lampLight.position.set(-0.32, 1.25, 0.05);
  { const wallTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#1d2a22'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(70,95,70,0.35)'; g.fillRect(x, 0, 20, h); }
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rand(i) > 0.5 ? '120,110,80' : '10,15,10'},${0.08 * rand(i * 3)})`; g.beginPath(); g.arc(rand(i * 5) * w, rand(i * 7) * h, 3 + 20 * rand(i * 9), 0, 6.3); g.fill(); } }, 3);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 })); wall.position.set(0, 2, -0.9); TELE.add(wall);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a1a10, map: woodTex, roughness: 0.7 })); TELE.add(floor);
    const deskM = new THREE.MeshPhysicalMaterial({ color: 0x9a6a46, map: woodTex, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    const desk = new THREE.Mesh(new E.RoundedBoxGeometry(2.4, 0.06, 1.3, 2, 0.01), deskM); desk.position.set(0, 0.75, -0.2); TELE.add(desk);
    const legM = new THREE.MeshPhysicalMaterial({ color: 0x5a3a24, map: woodTex, roughness: 0.6 });
    [[-1.1, -0.75], [1.1, -0.75], [-1.1, 0.35], [1.1, 0.35]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.07), legM); l.position.set(x, 0.36, z); TELE.add(l); });
    const D0 = 0.78; // dessus du bureau
    const baseM = new THREE.MeshPhysicalMaterial({ color: 0x4a2c18, map: woodTex, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xc9a24a, metalness: 1, roughness: 0.28, clearcoat: 0.3, envMapIntensity: 1.2 });
    const black = new THREE.MeshPhysicalMaterial({ color: 0x0d0c0b, roughness: 0.25, clearcoat: 0.8 });
    const coilTex = canvasTex(64, 256, (g, w, h) => { for (let y = 0; y < h; y += 3) { g.fillStyle = y % 6 ? '#8a4a22' : '#b8683a'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 2, w, 1); } }, 1);
    const copper = new THREE.MeshPhysicalMaterial({ map: coilTex, metalness: 0.85, roughness: 0.35, clearcoat: 0.4 });
    // sonder (récepteur) : socle, deux bobines, armature, levier
    const S = new THREE.Group(); S.position.set(-0.05, D0, -0.15); TELE.add(S); TELE.userData.sounder = S;
    const sb = new THREE.Mesh(new E.RoundedBoxGeometry(0.3, 0.035, 0.18, 3, 0.008), baseM); sb.position.y = 0.0175; S.add(sb);
    [-0.035, 0.035].forEach(z => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.075, 32), copper); c.position.set(-0.07, 0.035 + 0.0375, z); S.add(c);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 32), black); cap.position.set(-0.07, 0.035 + 0.079, z); S.add(cap); });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.022), brass); arm.position.set(0.02, 0.135, 0); S.add(arm); TELE.userData.arm = arm;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.1, 16), brass); post.position.set(0.1, 0.085, 0); S.add(post);
    [[0.12, 0.06], [0.12, -0.06], [-0.13, 0.06], [-0.13, -0.06]].forEach(([x, z]) => { const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 16), brass); tb.position.set(x, 0.045, z); S.add(tb); });
    // manipulateur (clé)
    const K = new THREE.Group(); K.position.set(0.32, D0, 0.12); K.rotation.y = -0.35; TELE.add(K);
    const kb = new THREE.Mesh(new E.RoundedBoxGeometry(0.2, 0.025, 0.08, 3, 0.006), baseM); kb.position.y = 0.0125; K.add(kb);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.01, 0.016), brass); lever.position.set(0.0, 0.05, 0); lever.rotation.z = -0.06; K.add(lever);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 24, 12), black); knob.scale.set(1, 0.6, 1); knob.position.set(0.085, 0.062, 0); K.add(knob);
    const piv = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.03, 16), brass); piv.rotation.x = Math.PI / 2; piv.position.set(-0.03, 0.045, 0); K.add(piv);
    // ruban de papier et rouleau
    const tapeTex = canvasTex(1024, 32, (g, w, h) => { g.fillStyle = '#d9ceb4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2420'; let x = 10; for (let i = 0; i < 90; i++) { const l = rand(i * 3.3) > 0.6 ? 26 : 8; g.fillRect(x, 13, l, 5); x += l + 9 + (rand(i) > 0.8 ? 18 : 0); } }, 1);
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.018).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tapeTex, roughness: 0.85 })); tape.position.set(-0.05, D0 + 0.002, 0.13); tape.rotation.y = 0.12; TELE.add(tape);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 32), new THREE.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.8 })); reel.position.set(-0.45, D0 + 0.01, 0.1); TELE.add(reel);
    // lampe à huile
    const lb = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.075, 0.02], [0.06, 0.08], [0.03, 0.11], [0.025, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)), 32), brass); lb.position.set(-0.32, D0, -0.1); TELE.add(lb);
    const chim = new THREE.Mesh(new THREE.LatheGeometry([[0.03, 0], [0.045, 0.05], [0.05, 0.09], [0.03, 0.17], [0.028, 0.24]].map(([x, y]) => new THREE.Vector2(x, y)), 32), E.glassMat(0xfff2d8, 0.18)); chim.position.set(-0.32, D0 + 0.13, -0.1); TELE.add(chim);
    // papiers, encrier, plume
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.29).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 })); paper.position.set(0.5, D0 + 0.001, -0.25); paper.rotation.y = 0.4; TELE.add(paper);
    const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.05, 24), new THREE.MeshPhysicalMaterial({ color: 0x0a0d14, roughness: 0.05, transmission: 0, clearcoat: 1 })); ink.position.set(0.62, D0 + 0.025, -0.45); TELE.add(ink);
  }
  const teleLook = (k = 1) => { E.renderer.toneMappingExposure = 1.0; lightsOff(); setSky({ day: 0 }); setStars(0); followSky();
    L.hemi.color.setRGB(0.35, 0.3, 0.25); L.hemi.groundColor.setRGB(0.05, 0.04, 0.03); L.hemi.intensity = 0.35;
    L.key.color.setRGB(1, 0.75, 0.45); L.key.intensity = 1.6 * k; L.key.position.copy(TO).add(V3(-1.2, 2.2, 0.9)); L.key.target.position.copy(TO).add(V3(0, 0.8, -0.1)); L.key.target.updateMatrixWorld();
    L.rim.color.setRGB(0.5, 0.6, 0.85); L.rim.intensity = 0.8; L.rim.position.copy(TO).add(V3(1.5, 1.6, -1.5)); L.rim.target.position.copy(TO).add(V3(0, 0.8, -0.1)); L.rim.target.updateMatrixWorld();
    lampLight.intensity = 0.5 * k; scene.background.setRGB(0.01, 0.008, 0.006); };

  // ======================= UW : sous l'océan, tortue de mer (1 u = 1 m) =======================
  const UW = new THREE.Group(); scene.add(UW); UW.position.set(-60000, 0, 60000); const UO = UW.position;
  const uwH = (x, z) => 1.6 * (f2(x / 25 + 1, z / 25) - 0.5) + 6 * Math.max(0, f2(x / 70 + 4, z / 70) - 0.55) + 0.12 * Math.sin(x * 0.9 + z * 0.4 + f2(x / 4, z / 4) * 3);
  const sandMat = new THREE.ShaderMaterial({ uniforms: { ...ENV }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; float det = fbm(vec3(q * 0.4, 1.0)); float fine = noise(vec3(q * 6.0, 2.0));
      vec3 col = mix(vec3(0.42, 0.38, 0.28), vec3(0.62, 0.56, 0.42), det) * (0.8 + 0.3 * fine);
      col = mix(col, vec3(0.16, 0.2, 0.12), smoothstep(0.62, 0.72, fbm(vec3(q * 0.08, 5.0))) * 0.7);
      float c1 = 1.0 - abs(noise(vec3(q * 0.9, uT * 0.6)) * 2.0 - 1.0); float c2 = 1.0 - abs(noise(vec3(q * 1.3 + 7.0, uT * 0.8)) * 2.0 - 1.0);
      float caus = pow(c1, 8.0) + pow(c2, 8.0) * 0.8;
      vec3 Nb = bumpN(vW, N, det * 0.4 + fine * 0.08, 0.5); float ndl = max(dot(Nb, uL), 0.0);
      vec3 c = col * (uAmb + uLC * ndl * 0.6 + uLC * caus * 0.9);
      gl_FragColor = vec4(fogit(c), 1.0); }` });
  UW.add(new THREE.Mesh(heightGeo(300, 300, 240, 240, 0, -40, uwH), sandMat));
  const uwRock = rockMat(1); { const g = new THREE.IcosahedronGeometry(1, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.35 * (f2(v.x * 1.5 + 3, v.y * 1.5 + v.z) - 0.5); p.setXYZ(i, v.x * k, v.y * k * 0.6, v.z * k); } g.computeVertexNormals();
    [[-6, -14, 2.5], [7, -20, 3.5], [-12, -30, 4], [3, -8, 1.2], [14, -34, 5], [-3, -40, 3]].forEach(([x, z, s]) => { const m = new THREE.Mesh(g, uwRock); m.position.set(x, uwH(x, z) - 0.2, z); m.scale.setScalar(s); m.rotation.y = x; UW.add(m); }); }
  const uwDomeMat = new THREE.ShaderMaterial({ uniforms: { uT: ENV.uT }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uT; varying vec3 vD; void main(){ vec3 d = normalize(vD); float y = d.y;
      vec3 c = mix(vec3(0.004, 0.025, 0.045), vec3(0.02, 0.11, 0.16) * 1.15, smoothstep(-0.4, 0.05, y)); c = mix(c, vec3(0.10, 0.36, 0.44), smoothstep(0.3, 0.95, y));
      float sun = pow(max(dot(d, normalize(vec3(0.2, 1.0, -0.4))), 0.0), 18.0); c += vec3(0.5, 0.75, 0.7) * sun * 0.7;
      float rip = noise(vec3(d.xz / max(y, 0.1) * 6.0, uT * 0.4)); c += vec3(0.25, 0.4, 0.4) * smoothstep(0.5, 0.95, rip) * smoothstep(0.35, 0.9, y) * 0.35;
      gl_FragColor = vec4(c, 1.0); }` });
  const UWDOME = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), uwDomeMat); UWDOME.renderOrder = -9; scene.add(UWDOME); UWDOME.visible = false;
  const rayMat = new THREE.ShaderMaterial({ uniforms: { uT: ENV.uT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; varying vec2 vU; void main(){ float a = smoothstep(0.0, 0.5, vU.x) * smoothstep(1.0, 0.5, vU.x) * smoothstep(0.0, 0.7, vU.y) * (0.6 + 0.4 * sin(uT * 0.7 + vU.x * 6.0)); gl_FragColor = vec4(vec3(0.35, 0.6, 0.6) * a * 0.10, 1.0); }` });
  const RAYS = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 + 3 * rand(i), 60), rayMat); m.position.set((rand(i * 3.1) - 0.5) * 40, 22, -8 - rand(i * 4.3) * 40); m.rotation.z = 0.25; UW.add(m); RAYS.push(m); }
  // la tortue
  const TURT = new THREE.Group(); UW.add(TURT);
  const turtUni = { ...ENV };
  const shellMat = new THREE.ShaderMaterial({ uniforms: turtUni, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `void main(){ vec3 N = normalize(vN); vec3 p = vP; vec3 V = normalize(cameraPosition - vW);
      vec2 q = p.xz * vec2(2.6, 2.2); vec2 iq = floor(q); vec2 fq = fract(q); float md = 8.0, md2 = 8.0; vec2 mc = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = vec2(hash(vec3(iq + g, 1.0)), hash(vec3(iq + g, 2.0))) * 0.7 + 0.15; float d = length(g + o - fq);
        if (d < md) { md2 = md; md = d; mc = g + o - fq; } else if (d < md2) md2 = d; }
      float seam = smoothstep(0.02, 0.1, md2 - md); float id = hash(vec3(iq + floor(mc + fq), 3.0));
      float ray = 0.5 + 0.5 * sin(atan(mc.y, mc.x) * 9.0 + id * 20.0); float det = fbm(p * 14.0);
      vec3 top = mix(vec3(0.20, 0.10, 0.035), vec3(0.42, 0.24, 0.08), ray * 0.6 + det * 0.4) * (0.75 + 0.4 * id); top *= mix(0.35, 1.0, seam);
      vec3 under = vec3(0.62, 0.55, 0.38) * (0.85 + 0.2 * det); vec3 col = p.y > -0.05 ? top : under;
      vec3 Nb = bumpN(vW, N, (1.0 - seam) * -0.4 + det * 0.15, 0.5); float ndl = max(dot(Nb, uL), 0.0);
      vec3 c = col * (uAmb * 1.3 + uLC * ndl) + uLC * pow(max(dot(reflect(-V, Nb), uL), 0.0), 40.0) * 0.25;
      gl_FragColor = vec4(fogit(c), 1.0); }` });
  const skinMat = new THREE.ShaderMaterial({ uniforms: turtUni, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `void main(){ vec3 N = normalize(vN); vec3 p = vP * 9.0; vec3 ip = floor(p); vec3 fp = fract(p); float md = 8.0;
      for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 g = vec3(float(i), float(j), float(k)); vec3 o = vec3(hash(ip + g), hash(ip + g + 7.0), hash(ip + g + 13.0)); md = min(md, length(g + o - fp)); }
      float sc = smoothstep(0.15, 0.55, md); vec3 col = mix(vec3(0.33, 0.30, 0.2), vec3(0.12, 0.10, 0.06), sc); col = mix(col, vec3(0.6, 0.55, 0.4), smoothstep(0.0, -0.6, normalize(vP).y) * 0.6);
      vec3 Nb = bumpN(vW, N, -sc * 0.3, 0.3); float ndl = max(dot(Nb, uL), 0.0); vec3 c = col * (uAmb * 1.3 + uLC * ndl);
      gl_FragColor = vec4(fogit(c), 1.0); }` });
  { const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), shellMat); shell.scale.set(0.42, 0.17, 0.5); TURT.add(shell);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skinMat); head.scale.set(0.11, 0.09, 0.15); head.position.set(0, 0.0, 0.58); TURT.add(head); TURT.userData.head = head;
    const neck = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), skinMat); neck.scale.set(0.1, 0.075, 0.12); neck.position.set(0, -0.01, 0.47); TURT.add(neck);
    const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.1, clearcoat: 1 }); [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), eyeM); e.position.set(s * 0.075, 0.025, 0.63); TURT.add(e); });
    const flip = (len, w) => { const g = new THREE.SphereGeometry(1, 32, 12); g.scale(len, 0.025, w); g.translate(len * 0.92, 0, 0); return g; };
    const FL = []; [[1, 0.3, 0.28, 0.26, 0.08], [-1, 0.3, 0.28, 0.26, 0.08], [1, 0.24, -0.36, 0.1, 0.06], [-1, 0.24, -0.36, 0.1, 0.06]].forEach(([s, x, z, l, w], i) => { const pv = new THREE.Group(); pv.position.set(s * x, -0.03, z); const m = new THREE.Mesh(flip(l, w), skinMat); if (s < 0) m.rotation.y = Math.PI; pv.add(m); TURT.add(pv); FL.push({ pv, s, front: i < 2 }); });
    TURT.userData.FL = FL; }
  const turtPose = (t, ph) => { TURT.userData.FL.forEach(f => { const a = Math.sin(ph) * (f.front ? 0.55 : 0.25); f.pv.rotation.set(0, f.s * (f.front ? 0.55 + 0.25 * Math.cos(ph) : -0.7), f.s * a * -1 + (f.front ? 0 : 0)); f.pv.rotation.z = -f.s * a; }); TURT.userData.head.rotation.y = Math.sin(t * 0.7) * 0.1; };
  const uwLook = () => { E.renderer.toneMappingExposure = 1.05; setEnv({ L: V3(0.2, 1, -0.4), LC: [0.55, 0.85, 0.85], amb: [0.05, 0.16, 0.2], fog: [0.02, 0.11, 0.16], fogD: [3, 38] }); setStars(0); followSky(); };

  // ======================= MARS : la planète (repère dédié, rayon 10) =======================
  const MARS = new THREE.Group(); scene.add(MARS); MARS.position.set(0, 60000, 0); const MO = MARS.position;
  const marsUni = { uSun: { value: V3(1, 0.2, 0.4).normalize() }, uWet: { value: 0 }, uT: { value: 0 } };
  const marsMat = new THREE.ShaderMaterial({ uniforms: marsUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uWet; uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      float crater(vec3 p, float sc, float seed){ vec3 c = floor(p * sc); vec3 f = fract(p * sc); float h = hash(c + seed); if (h > 0.55) return 0.0; vec3 o = vec3(hash(c + seed + 1.0), hash(c + seed + 2.0), hash(c + seed + 3.0)) * 0.4 + 0.3;
        float r = 0.08 + 0.2 * hash(c + seed + 4.0); float d = length(f - o) / r; return -smoothstep(1.0, 0.2, d) * 0.9 + exp(-pow((d - 1.0) / 0.18, 2.0)) * 0.5; }
      void main(){ vec3 p = normalize(vP);
        float h = fbm(p * 1.8 + vec3(2.0, 0.5, 1.0)) + (p.y < 0.0 ? 0.08 : -0.06) * smoothstep(0.0, 0.5, abs(p.y));
        float det = fbm(p * 9.0); float dk = smoothstep(0.52, 0.64, fbm(p * 2.4 + 5.0));
        float cr = crater(p, 8.0, 1.0) + crater(p, 17.0, 7.0) * 0.7 + crater(p, 36.0, 13.0) * 0.5;
        vec3 col = mix(vec3(0.36, 0.16, 0.07), vec3(0.62, 0.34, 0.17), det) * (0.85 + 0.25 * fbm(p * 30.0));
        col = mix(col, vec3(0.18, 0.10, 0.06), dk * 0.75);
        float canyon = exp(-pow((p.y + 0.12 + 0.05 * sin(atan(p.z, p.x) * 3.0)) / 0.012, 2.0)) * smoothstep(0.2, 0.0, abs(atan(p.z, p.x) - 0.6));
        col *= 1.0 - canyon * 0.45;
        float cap = smoothstep(0.9, 0.95, p.y + (det - 0.5) * 0.08) + smoothstep(0.93, 0.97, -p.y + (det - 0.5) * 0.08) * 0.7; col = mix(col, vec3(0.78, 0.76, 0.74), cap);
        float low = smoothstep(0.50, 0.44, h) * smoothstep(-0.25, 0.05, p.y);
        float lake = uWet * max(low, smoothstep(0.42, 0.38, h + det * 0.05) );
        vec3 ocean = mix(vec3(0.01, 0.05, 0.1), vec3(0.02, 0.09, 0.15), det);
        col = mix(col, ocean, clamp(lake, 0.0, 1.0)); col = mix(col, col * vec3(0.75, 0.85, 0.7), uWet * (1.0 - lake) * 0.4);
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, cr * 0.6 + det * 0.3 + canyon * -0.5, 0.25 * (1.0 - lake));
        vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW); float ndl0 = dot(N, L);
        float diff = clamp(dot(Nb, L), 0.0, 1.0) * smoothstep(-0.06, 0.12, ndl0);
        vec3 c = col * diff * 2.3 + col * 0.004;
        c += vec3(1.0, 0.92, 0.8) * pow(max(dot(N, normalize(L + V)), 0.0), 200.0) * lake * 0.5;
        float cl = smoothstep(0.55, 0.78, fbm(p * 3.5 + vec3(uT * 0.01, 0.0, 0.0))) * uWet; c = mix(c, vec3(0.95) * diff * 2.0, cl * 0.6);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0); c += mix(vec3(0.6, 0.35, 0.22) * 0.35, vec3(0.25, 0.5, 1.0), uWet) * fr * smoothstep(-0.2, 0.4, ndl0) * mix(0.6, 1.0, uWet);
        gl_FragColor = vec4(c, 1.0); }` });
  const marsAtm = new THREE.ShaderMaterial({ uniforms: marsUni, vertexShader: VS, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    fragmentShader: `uniform vec3 uSun; uniform float uWet; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = -normalize(vN); float lit = smoothstep(-0.35, 0.5, dot(-N, normalize(uSun))); float a = smoothstep(0.0, 0.35, abs(dot(N, V)));
        vec3 col = mix(vec3(0.55, 0.32, 0.2) * 0.45, vec3(0.25, 0.5, 1.0) * 1.1, uWet); gl_FragColor = vec4(col * a * lit, 1.0); }` });
  const marsSpin = new THREE.Group(); MARS.add(marsSpin);
  marsSpin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 160, 80), marsMat));
  const MATM = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 96, 48), marsAtm); MARS.add(MATM);
  const marsLook = (o = {}) => { lightsOff(); setSky({ space: 1, milky: 0.8 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95; marsUni.uSun.value.copy(o.sun ?? V3(1, 0.2, 0.45).normalize()); marsUni.uWet.value = o.wet ?? 0;
    MATM.scale.setScalar(1 + (o.wet ?? 0) * 0.02); marsSpin.rotation.set(0.25, o.rot ?? 0, 0); };
  // ions arrachés : traînée vers l'arrière (opposé au Soleil) + panache polaire
  const marsEscape = (t, k, n = 900, sz = 1) => { const S = marsUni.uSun.value.clone().normalize(); const u = new THREE.Vector3().crossVectors(S, V3(0, 1, 0)).normalize(), w = new THREE.Vector3().crossVectors(S, u);
    for (let i = 0; i < n; i++) { const ph = (rand(i * 1.9) + t * 0.09 * (0.6 + 0.8 * rand(i * 2.3))) % 1; const a = rand(i * 3.7) * 6.283; const polar = rand(i * 5.3) < 0.25;
      const r0 = R * (1.02 + 0.05 * rand(i * 6.1)); let p;
      if (polar) { const d = V3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(); p = MO.clone().addScaledVector(d, r0 + ph * R * 2.2).addScaledVector(S, -ph * ph * R * 3); }
      else { const sp = R * (1.0 + 0.6 * ph) * Math.sqrt(rand(i * 7.7)); p = MO.clone().addScaledVector(u, Math.cos(a) * sp).addScaledVector(w, Math.sin(a) * sp).addScaledVector(S, -(ph * R * 6.5) + R * 0.2 * (1 - ph)); }
      const vis = Math.sin(ph * Math.PI) * k; const col = rand(i * 8.1) < 0.5 ? new THREE.Color(0.75, 0.45, 1.0) : new THREE.Color(1.0, 0.6, 0.35);
      E.dot(p, (0.09 + 0.08 * rand(i)) * sz, col.multiplyScalar(0.4 * vis)); E.dot(p.clone().addScaledVector(S, 0.5 * sz), 0.06 * sz, col.multiplyScalar(0.5)); } };

  // ======================= MSURF : surface martienne, lit de rivière asséché (1 u = 1 m) =======================
  const MSURF = new THREE.Group(); scene.add(MSURF); MSURF.position.set(0, -60000, 0); const MSO = MSURF.position;
  const chX = z => 30 * Math.sin(z / 85) + 12 * Math.sin(z / 31 + 1);
  const msH = (x, z) => { const d = Math.abs(x - chX(z)); const carve = -7 * Math.exp(-Math.pow(d / 11, 2)) - 2 * Math.exp(-Math.pow(d / 30, 2));
    return 3 * (f2(x / 60, z / 60) - 0.5) + 1.2 * (f2(x / 12, z / 12) - 0.5) + 40 * Math.max(0, ridge(x / 260 + 2, z / 260) - 0.45) * smooth(60, 260, Math.abs(x)) + carve + Math.max(0, -z - 300) * 0.05; };
  const msMat = new THREE.ShaderMaterial({ uniforms: { ...ENV }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `void main(){ vec3 w = vW; vec3 N = normalize(vN); float big = fbm(w * 0.01); float det = fbm(w * 0.15); float fine = noise(w * 1.2); float str = fbm(vec3(w.x * 0.02, w.y * 0.9, w.z * 0.02));
      vec3 rock = mix(vec3(0.13, 0.055, 0.03), vec3(0.42, 0.22, 0.12), big) * (0.65 + 0.55 * det); rock = mix(rock, rock * vec3(1.25, 1.1, 0.95), smoothstep(0.4, 0.7, str) * 0.7);
      vec3 dust = mix(vec3(0.42, 0.22, 0.11), vec3(0.58, 0.33, 0.17), det) * (0.85 + 0.25 * fine);
      float slope = 1.0 - N.y; vec3 col = mix(dust, rock, smoothstep(0.12, 0.35, slope + (det - 0.5) * 0.15));
      float low = smoothstep(${(MSO.y - 3).toFixed(1)}, ${(MSO.y - 6.5).toFixed(1)}, vW.y); col = mix(col, vec3(0.52, 0.38, 0.27) * (0.8 + 0.3 * fine) * (0.85 + 0.3 * str), low * 0.75);
      vec3 Nb = bumpN(vW, N, det * 1.2 + fine * 0.2 + str * 0.4, 0.6); float ndl = max(dot(Nb, uL), 0.0);
      vec3 c = col * (uAmb * 0.9 + uLC * ndl); gl_FragColor = vec4(fogit(c), 1.0); }` });
  MSURF.add(new THREE.Mesh(heightGeo(1600, 1600, 360, 360, 0, -300, msH), msMat));
  { const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.4 * (f2(v.x * 2 + 1, v.y * 2 + v.z) - 0.5); p.setXYZ(i, v.x * k, v.y * k * 0.7, v.z * k); } g.computeVertexNormals();
    const rk = new THREE.InstancedMesh(g, msMat, 700); for (let i = 0; i < 700; i++) { const x = (rand(i * 1.3) - 0.5) * 160, z = 20 - rand(i * 2.7) * 220; const s = 0.1 + Math.pow(rand(i * 3.9), 3) * 1.4; EU.set(rand(i), rand(i * 2) * 6, rand(i * 3)); Q.setFromEuler(EU); M.compose(V3(x, msH(x, z) + s * 0.2, z), Q, V3(s, s, s)); rk.setMatrixAt(i, M); } MSURF.add(rk); }
  const msLook = () => { E.renderer.toneMappingExposure = 0.95; setStars(0); setEnv({ L: V3(0.6, 0.35, -0.55), LC: [1.25, 1.05, 0.85], amb: [0.32, 0.22, 0.16], fog: [0.62, 0.46, 0.34], fogD: [80, 900] });
    setSky({ day: 1, warm: 0.0, haze: [0.74, 0.55, 0.40], top: [0.42, 0.30, 0.22], sun: V3(0.6, 0.35, -0.55).normalize() }); followSky(); };

  // ======================= BEACH : plage tropicale de nuit, palmiers (1 u = 1 m) =======================
  const BEACH = new THREE.Group(); scene.add(BEACH); BEACH.position.set(60000, 0, -60000); const BO = BEACH.position;
  const bH = (x, z) => -z * 0.035 + 0.35 * (f2(x / 20, z / 20) - 0.5) + 4 * smooth(-40, -160, z) * f2(x / 80 + 3, z / 80) + 1.0;
  const bSandMat = new THREE.ShaderMaterial({ uniforms: { ...ENV }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; float det = fbm(vec3(q * 0.5, 1.0)); float fine = noise(vec3(q * 9.0, 2.0)); float rip = 0.5 + 0.5 * sin(q.x * 3.0 + fbm(vec3(q * 0.3, 3.0)) * 6.0);
      vec3 col = mix(vec3(0.36, 0.33, 0.29), vec3(0.48, 0.44, 0.38), det) * (0.85 + 0.2 * fine); float wet = smoothstep(0.9, 0.3, vW.y); col = mix(col, col * 0.45, wet);
      vec3 Nb = bumpN(vW, N, det * 0.3 + rip * 0.05 + fine * 0.03, 0.5); float ndl = max(dot(Nb, uL), 0.0); vec3 V = normalize(cameraPosition - vW);
      vec3 c = col * (uAmb + uLC * ndl) + uLC * pow(max(dot(reflect(-V, Nb), uL), 0.0), 30.0) * wet * 0.4;
      gl_FragColor = vec4(fogit(c), 1.0); }` });
  BEACH.add(new THREE.Mesh(heightGeo(900, 500, 300, 160, 0, -150, bH), bSandMat));
  { const barkTex = canvasTex(64, 512, (g, w, h) => { g.fillStyle = '#3a2e22'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(15,10,6,0.8)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(110,90,65,0.35)'; g.fillRect(0, y + 4, w, 3); } }, 1);
    barkTex.repeat.set(1, 4);
    const frondTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 512);
      g.strokeStyle = '#2e3a1c'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 512); g.stroke(); g.lineWidth = 4;
      for (let y = 10; y < 500; y += 9) { const L0 = 58 * Math.sin(Math.PI * Math.min(1, y / 470 + 0.08)); g.strokeStyle = y % 18 ? '#34461f' : '#2b3c19'; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 - L0 * 0.6, y + 6, 64 - L0, y + 22); g.stroke(); g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + L0 * 0.6, y + 6, 64 + L0, y + 22); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const trunkM = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9 }); const frondM = new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
    const frondGeo = (() => { const g = new THREE.PlaneGeometry(1.4, 4.2, 1, 14); g.translate(0, 2.1, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); p.setXYZ(i, x * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, y / 4.2 + 0.1))), y, -0.09 * y * y + Math.abs(x) * 0.25); } g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g; })();
    [[-9, 2, 9, 0.3], [-14, -6, 11, -0.2], [-5, -12, 8, 0.15], [11, 0, 10, -0.35], [17, -8, 12, 0.25], [7, -16, 9, -0.1], [-22, -14, 10, 0.2], [26, -3, 9, -0.3]].forEach(([x, z, hgt, lean], i) => {
      const y0 = bH(x, z); const pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push(V3(x + Math.sin(lean) * hgt * u * u * 0.6 + lean * hgt * 0.15 * u, y0 + hgt * u, z + 0.6 * u * u * Math.cos(i))); }
      const curve = new THREE.CatmullRomCurve3(pts); const tube = new THREE.TubeGeometry(curve, 30, 0.17, 10, false); const pp = tube.attributes.position; // effilé
      const tr = new THREE.Mesh(tube, trunkM); BEACH.add(tr); const topP = pts[10];
      for (let f = 0; f < 11; f++) { const m = new THREE.Mesh(frondGeo, frondM); m.position.copy(topP); m.rotation.order = 'YXZ'; m.rotation.y = f / 11 * 6.283 + i; m.rotation.x = -0.25 - 0.35 * rand(f * 3 + i); m.scale.setScalar(0.9 + 0.3 * rand(f + i * 7)); BEACH.add(m); } }); }
  const beachLook = (aur = 1, o = {}) => { E.renderer.toneMappingExposure = 1.15; setEnv({ L: V3(0.3, 0.45, 1), LC: [0.12, 0.15 + 0.02 * aur, 0.2], amb: [0.03, 0.035 + 0.01 * aur, 0.06], fog: [0.02, 0.04, 0.05], fogD: [200, 1400] });
    setSky({ day: 0, milky: 0.9, aur: aur, aurR: o.aurR ?? 0, aurH: o.aurH ?? 0.0 }); setStars(1); followSky();
    waterMat.uniforms.uTop.value.setRGB(0.02, 0.05 + 0.04 * aur, 0.06 + 0.02 * aur); waterMat.uniforms.uHor.value.setRGB(0.012, 0.022 + 0.008 * aur, 0.032); waterMat.uniforms.uSharp.value = 400; waterMat.uniforms.uGlit.value = 0.0; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 1; water.position.set(BO.x, 0, BO.z); };

  // ======================= COMP : boussole ancienne sur une carte (1 u = 1 m) =======================
  const COMP = new THREE.Group(); scene.add(COMP); COMP.position.set(-60000, 0, -60000); const CPO = COMP.position;
  { const table = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x8a5a3a, map: woodTex, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.35, envMapIntensity: 0.4 })); COMP.add(table);
    const mapTex = canvasTex(1024, 768, (g, w, h) => { g.fillStyle = '#cdb98e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rand(i) > 0.5 ? '120,90,50' : '230,215,180'},${0.05 * rand(i * 3)})`; g.beginPath(); g.arc(rand(i * 5) * w, rand(i * 7) * h, 10 + 60 * rand(i * 9), 0, 6.3); g.fill(); }
      g.strokeStyle = 'rgba(90,70,45,0.35)'; g.lineWidth = 1; for (let x = 0; x < w; x += 85) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 85) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.strokeStyle = 'rgba(70,50,30,0.8)'; g.lineWidth = 2.5; g.fillStyle = 'rgba(150,130,90,0.35)'; for (let k = 0; k < 3; k++) { g.beginPath(); const cx = [300, 760, 520][k], cy = [300, 420, 620][k], rr = [210, 160, 90][k]; for (let a = 0; a <= 64; a++) { const an = a / 64 * 6.283; const r = rr * (0.7 + 0.5 * n2(Math.cos(an) * 2 + k * 5, Math.sin(an) * 2)); a ? g.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r * 0.8) : g.moveTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r * 0.8); } g.closePath(); g.fill(); g.stroke(); }
      const gr = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(70,40,10,0.45)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, 1);
    mapTex.wrapS = mapTex.wrapT = THREE.ClampToEdgeWrapping;
    const map = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.9, color: 0xa09482, envMapIntensity: 0.3 })); map.position.set(0.02, 0.001, 0.02); map.rotation.y = 0.15; COMP.add(map);
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xc19a4a, metalness: 1, roughness: 0.26, clearcoat: 0.4, envMapIntensity: 1.3 });
    brass.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFo = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;\n' + NOISE).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (fbm(vFo * 300.0) - 0.5) * 0.35, 0.05, 1.0);')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.75 + 0.35 * fbm(vFo * 120.0);'); };
    const C = new THREE.Group(); C.position.set(0, 0, 0); COMP.add(C); COMP.userData.C = C;
    const cas = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.083, 0.022, 96), brass); cas.position.y = 0.011; C.add(cas);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.079, 0.0055, 16, 96), brass); rim.rotation.x = Math.PI / 2; rim.position.y = 0.022; C.add(rim);
    const ringL = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 12, 32), brass); ringL.position.set(0, 0.012, -0.095); C.add(ringL);
    const knobT = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 16), brass); knobT.rotation.x = Math.PI / 2; knobT.position.set(0, 0.012, -0.084); C.add(knobT);
    const dialTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); const R0 = 512; g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(140,110,60,${0.05 * rand(i * 3)})`; g.beginPath(); g.arc(rand(i * 5) * 1024, rand(i * 7) * 1024, 5 + 40 * rand(i * 9), 0, 6.3); g.fill(); }
      g.translate(R0, R0); g.strokeStyle = '#2a2018'; g.fillStyle = '#2a2018';
      for (let d = 0; d < 360; d += 2) { const a = d * Math.PI / 180; const l = d % 10 === 0 ? 40 : 20; g.lineWidth = d % 10 === 0 ? 4 : 2; g.beginPath(); g.moveTo(Math.sin(a) * (R0 - 30), -Math.cos(a) * (R0 - 30)); g.lineTo(Math.sin(a) * (R0 - 30 - l), -Math.cos(a) * (R0 - 30 - l)); g.stroke(); }
      g.lineWidth = 3; g.beginPath(); g.arc(0, 0, R0 - 90, 0, 6.3); g.stroke(); g.beginPath(); g.arc(0, 0, R0 - 28, 0, 6.3); g.stroke();
      g.font = '700 96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; [['N', 0], ['E', 90], ['S', 180], ['O', 270]].forEach(([s, d]) => { const a = d * Math.PI / 180; g.fillStyle = s === 'N' ? '#8a1c14' : '#2a2018'; g.fillText(s, Math.sin(a) * (R0 - 150), -Math.cos(a) * (R0 - 150)); });
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const L0 = k % 2 ? 210 : 300; g.fillStyle = k % 2 ? '#7a6a50' : '#3a3028'; g.beginPath(); g.moveTo(Math.sin(a) * L0, -Math.cos(a) * L0); g.lineTo(Math.sin(a + 0.25) * 50, -Math.cos(a + 0.25) * 50); g.lineTo(Math.sin(a - 0.25) * 50, -Math.cos(a - 0.25) * 50); g.closePath(); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.0755, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.7, color: 0xb0a898, envMapIntensity: 0.25 })); dial.position.y = 0.0225; C.add(dial);
    const ND = new THREE.Group(); ND.position.y = 0.03; C.add(ND); COMP.userData.needle = ND;
    const nMat = new THREE.MeshPhysicalMaterial({ color: 0x9a1a12, roughness: 0.35, metalness: 0.3, clearcoat: 0.6 }), sMat = new THREE.MeshPhysicalMaterial({ color: 0xb8bcc2, roughness: 0.25, metalness: 0.9 });
    const half = (m, s) => { const g = new THREE.ConeGeometry(0.0075, 0.062, 4); g.rotateX(s * Math.PI / 2); g.translate(0, 0, -s * 0.031); g.scale(1, 0.25, 1); return new THREE.Mesh(g, m); };
    ND.add(half(nMat, 1)); ND.add(half(sMat, -1)); const cap = new THREE.Mesh(new THREE.SphereGeometry(0.006, 16, 8), brass); cap.scale.y = 0.6; cap.position.y = 0.002; ND.add(cap);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.077, 96).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.12, clearcoat: 1, envMapIntensity: 2.0 })); glass.position.y = 0.036; C.add(glass);
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 6), new THREE.MeshPhysicalMaterial({ color: 0x2a4a2a, roughness: 0.4, clearcoat: 0.6 })); pencil.rotation.z = Math.PI / 2; pencil.rotation.y = 0.6; pencil.position.set(0.17, 0.0046, 0.12); COMP.add(pencil); }
  const compLook = () => { E.renderer.toneMappingExposure = 0.8; lightsOff(); setSky({ day: 0 }); setStars(0); followSky(); scene.background.setRGB(0.01, 0.008, 0.006);
    L.hemi.color.setRGB(0.4, 0.36, 0.3); L.hemi.groundColor.setRGB(0.08, 0.06, 0.04); L.hemi.intensity = 0.45;
    L.key.color.setRGB(1, 0.82, 0.6); L.key.intensity = 1.3; L.key.position.copy(CPO).add(V3(-0.8, 1.2, -0.5)); L.key.target.position.copy(CPO); L.key.target.updateMatrixWorld();
    L.rim.color.setRGB(0.55, 0.65, 0.9); L.rim.intensity = 1.0; L.rim.position.copy(CPO).add(V3(0.9, 0.6, -0.9)); L.rim.target.position.copy(CPO); L.rim.target.updateMatrixWorld(); };


  // ======================= helpers =======================
  [L.key, L.rim].forEach(l => { if (!l.target.parent) scene.add(l.target); });
  const GROUPS = { EARTH, CORE, SUNG, SAT, CITY, FOREST, OBS, TELE, UW, MARS, MSURF, BEACH, COMP, BIRDS };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); water.visible = names.includes('SEA'); UWDOME.visible = names.includes('UW'); sky.visible = !names.includes('UW'); };
  const tagP = (v, s, a = 1, dy = -70, size = 28, col = '#ffffff') => { const [x, y, z] = E.proj(v); if (z > 1) return; label(clamp(x, 190, 890), y + dy, s, a, size, col); };
  const camRel = (d, x, y) => { cam.updateMatrixWorld(); return V3(x, y, -d).applyMatrix4(cam.matrixWorld); };
  const flashA = (t, t0, d = 0.35, a = 0.6) => (t >= t0 && t < t0 + d) ? a * (1 - (t - t0) / d) : 0;
  const slideIn = (d = 0.35) => (t, lt) => lt < d ? `blur(${((d - lt) / d * 6).toFixed(1)}px) brightness(${(0.6 + 0.4 * lt / d).toFixed(2)})` : null;

  // ======================= temps (calés sur la voix) =======================
  const T = {
    tu: at('Tu'), il1: at('Il', 5), n3: at('3'), km: at('kilomètres'), liquide: at('liquide'), tourb: at('tourbillonne'),
    et1: at('Et', 10.5), devie: at('dévie'), un1: at('un', 12), flot: at('flot'), soleil: at('Soleil'),
    imagine: at('Imagine'), eteigne: at("s'éteigne"), maintenant: at('maintenant'),
    dabord: at("D'abord"), embrase: at("s'embraserait"), aurores1: at('aurores'), equateur1: at("l'équateur"),
    magnifique: at('Magnifique'), dangereux: at('dangereux'),
    chaque: at('Chaque'), tempete1: at('tempête'), les1: at('les', 26.3), satellites: at('satellites'), gps: at('GPS'), reseaux: at('réseaux'), electriques: at('électriques'),
    en: at('En', 29), n1859: at('1859'), planter: at('planter'), telegraphes: at('télégraphes'),
    etca: at('Et', 33.4), bouclier2: at('bouclier', 34), aujourdhui: at("Aujourd'hui"), plonger: at('plonger'), continents: at('continents'), noir: at('noir'),
    tortues: at('Les', 39.5), naviguent: at('naviguent'), perdre: at('perdre'), nord: at('nord'),
    etA: at('Et', 43.3), regarde: at('Regarde'), mars1: at('Mars'), il2: at('Il', 45.5), perdu: at('perdu'), le2: at('Le', 48.5), arrache: at('arraché'), peu: at('peu', 51),
    auj2: at("Aujourd'hui", 51.5), n100: at('100'), seconde: at('seconde'), ses: at('Ses'), disparu: at('disparu'),
    rebond: at('Rebondissement'), deja: at('déjà', 59), il3: at('Il', 60.5), n40: at('40'), n5: at('5', 63), actuelle: at('actuelle'),
    etP: at('Et', 65.3), inversent: at("s'inversent"), n780: at('780'), ans780: at('ans', 69.8),
    aucune: at('Et', 70.3), extinction: at('extinction'), lepf: at('Le', 73.3), n150: at('150'), affaiblit: at("s'affaiblit"),
    pas: at('Pas', 77), siecles: at('siècles'), millenaires: at('millénaires'),
    ton: at('Ton'), proteger: at('protéger'), ettoi: at('Et', 83.4), equateur2: at("l'équateur", 84), envoie: at('Envoie'),
  };

  const SD = V3(1, 0.12, 0.35).normalize();    // direction du Soleil pour les plans « bouclier »
  const earthWide = (t, o = {}) => { show('EARTH', ...(o.extra ?? [])); earthLook({ sun: o.sun ?? SD, rot: o.rot ?? (0.8 + t * 0.03), city: o.city ?? 0.35, bo: o.bo, aurE: o.aurE }); earthUni.uT.value = t; shUni.uT.value = t; };

  const shots = [
    // 1 — ACCROCHE : la Terre, le vent solaire dévié par le bouclier magnétique
    { name: 'accroche', start: 0, noFlash: true,
      update(t, lt, k) { earthWide(t, { rot: 0.6 + t * 0.03 }); setShield(SD, 0.55 + 0.45 * smooth(0.6, 1.8, t));
        const u = easeIO(clamp(t / T.tu)); camDir(V3(lerp(-0.55, -0.45, u), lerp(0.5, 0.42, u), 1), lerp(R * 8.6, R * 7.4, u), V3(R * 0.6, 0, 0), 46);
        solarWind(t + 3, { S: SD, shield: 1, n: 700 }); },
      hud(t) { fadeBlack(1 - t / 0.35); } },
    // 2 — TU NE LE VOIS PAS, MAIS IL EST LÀ, TOUT AUTOUR DE TOI : prairie au coucher du soleil
    { name: 'autour', start: T.tu, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0, 0, 'last'); fUni.uWind.value = 0.08;
        const s = easeIO(k); look(V3(GR.x + lerp(-1.6, 0.6, s), fH(0, 4) + lerp(0.9, 1.25, s), 4).add(FO), V3(GR.x + lerp(-1, 1, s), fH(0, -10) + lerp(1.2, 2.2, s), -14).add(FO), 48);
        for (let i = 0; i < 260; i++) { const ph = (rand(i * 1.7) + t * 0.05) % 1; const p = V3(GR.x + (rand(i * 2.3) - 0.5) * 14, fH(0, 0) + 0.3 + rand(i * 3.1) * 3 + Math.sin(t + i) * 0.1, -2 - rand(i * 4.7) * 14).add(FO); E.dot(p, 0.025, new THREE.Color(1, 0.85, 0.55).multiplyScalar(0.5 * Math.sin(ph * Math.PI))); } },
      hud(t) {} },
    // 3 — IL NAÎT À 3 000 KM SOUS TES PIEDS, DANS UN OCÉAN DE FER LIQUIDE : la Terre en coupe
    { name: 'noyau', start: T.il1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('CORE'); coreLook(); cutUni.uT.value = t; earthUni.uT.value = t; coreSpin.rotation.set(0, -0.45 + t * 0.02, 0);
        const u = easeIO(clamp((t - T.il1) / (T.liquide - T.il1 + 0.4))); const v = easeIO(clamp((t - T.liquide) / 1.6));
        const tg = CRO.clone().add(V3(lerp(0, 1.6, u), lerp(0, -0.4, u), lerp(0, 1.6, u)));
        const dir = V3(lerp(1.1, 1.0, u), lerp(0.5, 0.22, u), lerp(0.75, 1.0, u)).normalize();
        look(tg.clone().addScaledVector(dir, lerp(R * 4.6, R * 2.3, u) - v * R * 0.25), tg, 44);
        const g = smooth(T.n3 - 0.2, T.km + 0.3, t) * (1 - smooth(T.liquide - 0.3, T.liquide, t));
        if (g > 0) { const ry = coreSpin.rotation.y; const d = V3(Math.sin(ry + 0.9), 0.35, Math.cos(ry + 0.9)).normalize(); const a = CRO.clone().addScaledVector(d, R * 1.0), b = CRO.clone().addScaledVector(d, R * 0.546); E.line3(0, [a, a.clone().lerp(b, g)], 0xffe1a0, 0.9, 1); } },
      hud(t) { const ry = coreSpin.rotation.y; const d = V3(Math.sin(ry + 0.9), 0.35, Math.cos(ry + 0.9)).normalize();
        tagP(CRO.clone().addScaledVector(d, R * 0.78), '≈ 3 000 km', ease((t - T.n3) / 0.35) * 0.95 * (1 - ease((t - T.liquide + 0.3) / 0.3)), -60, 30, '#ffe1a0');
        tagP(CRO.clone().add(V3(0, R * 0.36, 0)), 'fer liquide', ease((t - T.liquide) / 0.35) * 0.92, -40, 28, '#ffe1a0'); } },
    // 4 — IL DÉVIE LE VENT SOLAIRE : vue large, les particules contournent la Terre
    { name: 'deviation', start: T.et1, filter: slideIn(0.35),
      update(t, lt, k) { earthWide(t, { rot: 1.4 + t * 0.03 }); setShield(SD, 0.85);
        const u = easeIO(k); camDir(V3(lerp(-0.15, 0.05, u), 0.95, lerp(0.35, 0.3, u)), lerp(R * 9.5, R * 9.0, u), V3(R * 0.8, 0, 0), 48);
        solarWind(t + 7, { S: SD, shield: 1, n: 700, bright: 1.1 }); },
      hud(t) {} },
    // 5 — UN FLOT DE PARTICULES LANCÉ PAR LE SOLEIL : le Soleil en gros plan
    { name: 'soleil', start: T.un1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SUNG'); const u = easeIO(k); look(SGO.clone().add(V3(lerp(-150, -110, u), lerp(60, 40, u), lerp(390, 330, u))), SGO.clone().add(V3(10, 0, 0)), 44); sunLook(t, 0.3);
        sunWind(t, 900, 1, 0.22); },
      hud(t) {} },
    // 6 — IMAGINE QU'IL S'ÉTEIGNE : le bouclier se désagrège, le vent frappe l'atmosphère
    { name: 'extinction', start: T.imagine, filter: dipIn(0.35),
      update(t, lt, k) { earthWide(t, { rot: 2.0 + t * 0.03 }); const d = smooth(T.eteigne - 0.1, T.eteigne + 1.0, t); setShield(SD, 0.9 * (1 - smooth(T.eteigne + 0.6, T.eteigne + 1.4, t)), d * 1.05);
        const u = easeIO(k); camDir(V3(lerp(-0.6, -0.4, u), lerp(0.35, 0.3, u), 1), lerp(R * 6.2, R * 5.0, u), V3(R * 0.9, 0, 0), 46);
        solarWind(t + 11, { S: SD, shield: 1 - smooth(T.eteigne + 0.2, T.maintenant, t), n: 650 });
        // éclats du bouclier
        if (d > 0 && d < 1) { const q = SHIELD.quaternion; for (let i = 0; i < 700; i++) { const r = Math.pow(rand(i * 1.3), 1.2) * SHA * 2.6; const a = rand(i * 2.7) * 6.283; const lp = V3(Math.cos(a) * r, SHA - r * r / (4 * SHA), Math.sin(a) * r).applyQuaternion(q);
            const fly = Math.max(0, d * 1.6 - rand(i * 4.1) * 0.6); const p = lp.clone().multiplyScalar(1 + fly * 0.5).addScaledVector(SD, -fly * 6); E.dot(p, 0.22, new THREE.Color(0.45, 0.6, 1).multiplyScalar(0.5 * Math.sin(Math.min(1, fly * 1.5) * Math.PI) )); } } },
      hud(t) { E.flash(0.25 * flashA(t, T.eteigne, 0.4, 1), '170,200,255'); } },
    // 7 — LE CIEL S'EMBRASERAIT : aurores au-dessus d'une plage tropicale
    { name: 'aurores-plage', start: T.dabord, filter: dipIn(0.4),
      update(t, lt, k) { show('BEACH', 'SEA'); ENV.uT.value = t; const g = smooth(T.dabord - 0.3, T.aurores1 + 0.5, t); beachLook(0.6 + 1.8 * g, { aurH: 0.04 * g }); skyMat.uniforms.uAT.value = t * 1.5;
        const s = easeIO(k); look(BO.clone().add(V3(lerp(-1.5, 1.5, s), lerp(2.6, 3.2, s), lerp(-34, -31, s))), BO.clone().add(V3(0, lerp(10, 13, s), 70)), 50); },
      hud(t) { label(540, 470, "à l'équateur", ease((t - T.equateur1 + 0.15) / 0.35) * 0.9, 30, '#c8ffe0'); } },
    // 8 — MAGNIFIQUE… MAIS DANGEREUX : montagne, aurore qui vire au rouge
    { name: 'dangereux', start: T.magnifique, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('OBS'); obsLook(); const r = smooth(T.dangereux - 0.1, T.dangereux + 0.5, t); setSky({ day: 0, milky: 1.1, aur: 1.2, aurR: r, aurH: 0.06 }); skyMat.uniforms.uAT.value = t * 1.6;
        E.renderer.toneMappingExposure = 1.3; OBS.userData.dome.rotation.y = 0.6;
        const u = easeIO(k); look(OO.clone().add(V3(lerp(90, 80, u), lerp(3, 4, u), lerp(130, 118, u))), OO.clone().add(V3(-40, lerp(40, 55, u), -200)), 50); },
      hud(t) {} },
    // 9 — CHAQUE TEMPÊTE SOLAIRE : éruption, éjection de masse coronale
    { name: 'tempete', start: T.chaque, filter: slideIn(0.3),
      update(t, lt, k) { show('SUNG'); const u = easeIO(k); look(SGO.clone().add(V3(lerp(260, 220, u), lerp(-40, -20, u), lerp(260, 240, u))), SGO.clone().add(V3(-30, 0, 0)), 46); sunLook(t, 1);
        const e = smooth(T.tempete1 - 0.1, T.tempete1 + 1.5, t); const V = cam.position.clone().sub(SGO).normalize(); const b1 = new THREE.Vector3().crossVectors(V, V3(0, 1, 0)).normalize();
        const src = SGO.clone().addScaledVector(V.clone().lerp(b1, 0.75).normalize(), RS * 1.0);
        E.dot(src, 18 + 30 * e, new THREE.Color(1, 0.85, 0.6).multiplyScalar(0.6 * e)); E.dot(src, 60 * e, new THREE.Color(1, 0.6, 0.3).multiplyScalar(0.15 * e));
        const D = V.clone().lerp(b1, 0.6).normalize(); for (let i = 0; i < 1600; i++) { const rr = rand(i * 1.9); const sp = (0.3 + 0.7 * rand(i * 2.7)); const dist = e * sp * RS * 3.2 * (0.6 + 0.4 * rr);
          const off = V3(rand(i * 3.1) - 0.5, rand(i * 4.3) - 0.5, rand(i * 5.7) - 0.5).multiplyScalar(dist * 0.9); const p = src.clone().addScaledVector(D, dist).add(off);
          E.dot(p, 1.2 + 1.6 * rand(i), new THREE.Color(1, 0.7 + 0.2 * rr, 0.45).multiplyScalar(0.35 * e * (1 - 0.5 * rr))); } },
      hud(t) {} },
    // 10 — LES SATELLITES, LE GPS : un satellite frappé par la tempête
    { name: 'satellite', start: T.les1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { earthWide(t, { extra: ['SAT'], rot: 2.6 + t * 0.03, sun: V3(-0.9, 0.3, 0.4).normalize() });
        const P = V3(-R * 0.75, R * 0.3, R * 1.15); SAT.position.copy(P); earthUni.uDim.value = 0.75;
        L.key.color.setRGB(1, 0.97, 0.92); L.key.intensity = 3.2; L.key.position.copy(P).add(V3(-9, 3, 4)); L.key.target.position.copy(P); L.key.target.updateMatrixWorld(); L.hemi.color.setRGB(0.2, 0.3, 0.5); L.hemi.groundColor.setRGB(0.02, 0.02, 0.03); L.hemi.intensity = 0.4;
        const Pn = P.clone().normalize(); const sd = new THREE.Vector3().crossVectors(Pn, V3(0, 1, 0)).normalize(); const u = easeIO(k); look(P.clone().addScaledVector(Pn, lerp(1.7, 1.4, u)).addScaledVector(sd, lerp(0.7, 0.5, u)).add(V3(0, 0.25, 0)), P.clone().addScaledVector(Pn, -0.5), 46); SAT.lookAt(cam.position); SAT.rotateX(-0.5); SAT.rotateZ(0.35 + t * 0.03); shake(t, 0.35);
        for (let i = 0; i < 700; i++) { const ph = (rand(i * 1.3) + t * 0.9 * (0.7 + 0.6 * rand(i * 2.1))) % 1; const p = P.clone().add(V3(-3 + ph * 6, (rand(i * 3.1) - 0.5) * 2.4, (rand(i * 4.7) - 0.5) * 2.4)); E.dot(p, 0.008, new THREE.Color(1, 0.85, 0.6).multiplyScalar(0.5 * Math.sin(ph * Math.PI))); }
        for (let j = 0; j < 4; j++) { const on = rand(Math.floor(t * 12) + j * 31) > 0.6 ? 1 : 0; if (!on) continue; const p = P.clone().add(V3((rand(j + Math.floor(t * 12)) - 0.5) * 0.9, (rand(j * 3 + Math.floor(t * 12)) - 0.5) * 0.1, 0)); E.dot(p, 0.015, new THREE.Color(0.7, 0.85, 1).multiplyScalar(1.2)); E.dot(p, 0.05, new THREE.Color(0.5, 0.7, 1).multiplyScalar(0.12)); } },
      hud(t) { label(540, 470, 'GPS', ease((t - T.gps + 0.1) / 0.3) * 0.9, 30, '#ffffff'); } },
    // 11 — LES RÉSEAUX ÉLECTRIQUES : une ville la nuit dont les lumières sautent
    { name: 'ville', start: T.reseaux, filter: dipIn(0.3),
      update(t, lt, k) { show('CITY', 'SEA'); ENV.uT.value = t; cityLook(0, 'night'); const off = smooth(T.electriques + 0.1, T.electriques + 0.5, t); const fl = rand(Math.floor(t * 14)) > 0.5 ? 1 : 0.35;
        seaUni.uNight.value = (1 - off) * (t > T.electriques - 0.1 ? fl : 1) + 0.0; E.renderer.toneMappingExposure = 1.1;
        const s = easeIO(k); look(V3(lerp(-80, -40, s), lerp(70, 60, s), lerp(220, 190, s)), V3(lerp(40, 60, s), 25, -220), 48); },
      hud(t) {} },
    // 12 — EN 1859, LES TÉLÉGRAPHES : un télégraphe d'époque qui crache des étincelles
    { name: 'telegraphe', start: T.en, filter: dipIn(0.4),
      update(t, lt, k) { show('TELE'); const sp = smooth(T.planter - 0.05, T.planter + 0.1, t) * (1 - smooth(T.telegraphes + 0.6, T.etca, t)); const fl = 1 - 0.5 * sp * (rand(Math.floor(t * 16)) > 0.5 ? 1 : 0); teleLook(fl);
        TELE.userData.arm.rotation.z = Math.sin(t * 9) * 0.03 * (1 - sp) + (sp > 0 ? (rand(Math.floor(t * 20)) - 0.5) * 0.12 : 0);
        const u = easeIO(k); look(TO.clone().add(V3(lerp(0.55, 0.42, u), lerp(1.15, 1.08, u), lerp(0.7, 0.6, u))), TO.clone().add(V3(-0.02, 0.86, -0.12)), 42);
        if (sp > 0) { const c0 = TO.clone().add(V3(-0.12, 0.89, -0.15)); for (let i = 0; i < 260; i++) { const ph = (rand(i * 1.3) + t * 2.4 * (0.5 + rand(i * 2.1))) % 1; const d = V3(rand(i * 3.1) - 0.5, 0.4 + rand(i * 4.7), rand(i * 5.9) - 0.5).normalize();
            const p = c0.clone().addScaledVector(d, ph * 0.18).add(V3(0, -ph * ph * 0.1, 0)); E.dot(p, 0.004, new THREE.Color(1, 0.75, 0.35).multiplyScalar(1.4 * sp * (1 - ph))); }
          E.dot(c0, 0.05 * sp, new THREE.Color(0.7, 0.85, 1).multiplyScalar(rand(Math.floor(t * 20)) * 1.2 * sp)); }
        E.dot(TO.clone().add(V3(-0.32, 0.78 + 0.16, -0.1)), 0.018, new THREE.Color(1, 0.7, 0.3).multiplyScalar(1.2));  },
      hud(t) { label(540, 470, '1859', ease((t - T.n1859) / 0.35) * 0.92, 38, '#ffe1a0'); E.flash(0.18 * flashA(t, T.planter, 0.3, 1), '200,220,255'); } },
    // 13 — ET ÇA, C'ÉTAIT AVEC NOTRE BOUCLIER : retour à la Terre protégée
    { name: 'avec-bouclier', start: T.etca, filter: zoomIn(0.3, 12),
      update(t, lt, k) { earthWide(t, { rot: 3.0 + t * 0.03, city: 0.5 }); setShield(SD, 0.95);
        const u = easeIO(k); camDir(V3(lerp(0.25, 0.35, u), 0.35, 1), lerp(R * 7.6, R * 6.8, u), V3(R * 0.5, 0, 0), 46);
        solarWind(t + 17, { S: SD, shield: 1, n: 700 }); },
      hud(t) {} },
    // 14 — DES CONTINENTS ENTIERS DANS LE NOIR : la face nocturne s'éteint
    { name: 'blackout', start: T.aujourdhui, filter: dipIn(0.35),
      update(t, lt, k) { const bo = lerp(-0.3, 1.3, smooth(T.plonger, T.noir + 0.2, t)); earthWide(t, { sun: V3(-1, 0.1, -0.35).normalize(), rot: 5.2 + t * 0.01, city: 2.2, bo });
        const u = easeIO(k); camDir(V3(lerp(0.3, 0.15, u), lerp(0.42, 0.36, u), 1), lerp(R * 2.9, R * 2.6, u), V3(0, R * 0.1, 0), 46); },
      hud(t) {} },
    // 15 — LES TORTUES MARINES POURRAIENT PERDRE LE NORD : sous l'océan
    { name: 'tortue', start: T.tortues, filter: dipIn(0.4),
      update(t, lt, k) { show('UW'); uwLook(); ENV.uT.value = t;
        const lost = smooth(T.perdre - 0.2, T.nord + 0.6, t); const z = -6 - lt * 0.6; const yaw = lost * (0.9 * Math.sin((t - T.perdre) * 1.6) + 0.6);
        TURT.position.set(lost * 0.6 * Math.sin(t), 3.2 + Math.sin(t * 0.8) * 0.08, z); TURT.rotation.set(-0.05, Math.PI + yaw, Math.sin(t * 0.9) * 0.06 + lost * 0.12 * Math.sin(t * 2)); turtPose(t, t * 2.2);
        const P = TURT.getWorldPosition(V3(0, 0, 0)); const u = easeIO(k); look(P.clone().add(V3(lerp(-2.4, -1.6, u), lerp(0.5, 0.35, u), lerp(-1.2, -1.9, u))), P.clone().add(V3(0, 0.05, 0.3)), 46);
        UWDOME.position.copy(cam.position); RAYS.forEach((m, i) => { m.lookAt(cam.position.x, m.getWorldPosition(V3(0, 0, 0)).y, cam.position.z); m.rotateZ(0.25); });
        for (let i = 0; i < 900; i++) { const p = cam.position.clone().add(V3((rand(i * 1.3) - 0.5) * 14 + Math.sin(t * 0.3 + i) * 0.2, (rand(i * 2.1) - 0.5) * 8 + ((t * 0.05 + rand(i)) % 1) * 0.5, (rand(i * 3.7) - 0.5) * 14)); E.dot(p, 0.012 + 0.012 * rand(i * 5.1), new THREE.Color(0.5, 0.75, 0.7).multiplyScalar(0.35)); } },
      hud(t) {} },
    // 16 — ET À TRÈS LONG TERME ? REGARDE MARS : la planète rouge apparaît
    { name: 'mars', start: T.etA, filter: dipIn(0.4),
      update(t, lt, k) { show('MARS'); marsLook({ rot: 1.0 + t * 0.02, sun: V3(1, 0.15, 0.35).normalize() }); marsUni.uT.value = t;
        const u = easeIO(k); look(MO.clone().add(V3(lerp(-R * 2.2, -R * 1.4, u), lerp(R * 0.8, R * 0.5, u), lerp(R * 9.5, R * 5.2, u))), MO.clone().add(V3(R * 0.15, 0, 0)), 44); },
      hud(t) { tagP(MO.clone().add(V3(0, R * 1.05, 0)), 'Mars', ease((t - T.mars1) / 0.35) * 0.9, -50, 30, '#ffd6b8'); } },
    // 17 — IL Y A DES MILLIARDS D'ANNÉES, MARS A PERDU SON CHAMP MAGNÉTIQUE : Mars bleue qui s'assèche
    { name: 'mars-ancienne', start: T.il2, filter: zoomIn(0.3, 12),
      update(t, lt, k) { const w = 1 - smooth(T.perdu, T.le2 + 0.4, t); show('MARS'); marsLook({ rot: 1.6 + t * 0.03, wet: w, sun: V3(1, 0.25, 0.6).normalize() }); marsUni.uT.value = t * 4;
        const u = easeIO(k); camDir(V3(lerp(-0.25, -0.1, u), 0.3, 1), lerp(R * 3.6, R * 3.2, u), MO.clone().add(V3(R * 0.1, 0, 0)), 44); },
      hud(t) { label(540, 470, "il y a des milliards d'années", ease((t - T.il2 - 0.2) / 0.35) * 0.88 * (1 - ease((t - T.le2 + 0.6) / 0.3)), 30, '#ffffff'); } },
    // 18 — LE VENT SOLAIRE A ARRACHÉ SON ATMOSPHÈRE : traînée d'ions
    { name: 'arrachage', start: T.le2, filter: slideIn(0.35),
      update(t, lt, k) { show('MARS'); const S = V3(1, 0.1, -0.3).normalize(); marsLook({ rot: 2.2 + t * 0.02, sun: S, wet: 0.15 * (1 - k) }); marsUni.uT.value = t;
        const u = easeIO(k); camDir(V3(lerp(0.35, 0.5, u), lerp(0.45, 0.4, u), 1), lerp(R * 7.0, R * 6.4, u), MO.clone().addScaledVector(S, -R * 0.55), 48);
        solarWind(t + 23, { S, cen: MO, rad: R * 1.03, shield: 0, n: 380, span: 55, width: 34, trail: 4 }); marsEscape(t, 0.4 + 0.6 * smooth(T.arrache - 0.3, T.arrache + 0.8, t), 1100, 0.6); },
      hud(t) {} },
    // 19 — ENCORE 100 GRAMMES DE GAZ PAR SECONDE : le limbe de Mars
    { name: 'limbe', start: T.auj2, filter: dipIn(0.35),
      update(t, lt, k) { show('MARS'); const S = V3(0.9, 0.35, -0.5).normalize(); marsLook({ rot: 3.0 + t * 0.01, sun: S }); MATM.scale.setScalar(1.025);
        const u = easeIO(k); look(MO.clone().add(V3(lerp(-1.2, 0.4, u), R * 1.06, R * 1.9)), MO.clone().add(V3(0, R * 1.0, -R)), 44);
        marsEscape(t, 1, 1300, 0.3); },
      hud(t) { label(540, 470, '≈ 100 g de gaz par seconde', ease((t - T.n100 + 0.1) / 0.35) * 0.92, 30, '#ffd6b8'); } },
    // 20 — SES RIVIÈRES ET SES LACS ONT DISPARU : un lit de rivière martien qui se vide
    { name: 'riviere', start: T.ses, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('MSURF', 'SEA'); ENV.uT.value = t; msLook(); const dr = smooth(T.ses + 0.2, T.disparu + 0.4, t);
        water.position.set(MSO.x, MSO.y - lerp(1.4, 8.5, dr), MSO.z); waterMat.uniforms.uTop.value.setRGB(0.3, 0.25, 0.22); waterMat.uniforms.uHor.value.setRGB(0.62, 0.48, 0.38); waterMat.uniforms.uSharp.value = 200; waterMat.uniforms.uGlit.value = 0.6; waterMat.uniforms.uMurk.value = 0.6; waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uFreeze.value = 0;
        const s = easeIO(k); const z = lerp(30, 12, s); look(MSO.clone().add(V3(chX(z) + lerp(-26, -20, s), msH(chX(z) - 22, z) + lerp(14, 11, s), z)), MSO.clone().add(V3(chX(-60) + 6, -6, -60)), 50);
        for (let i = 0; i < 300; i++) { const ph = (rand(i * 1.3) + t * 0.08) % 1; const p = cam.position.clone().add(V3(-10 + ph * 30, (rand(i * 2.1) - 0.5) * 6, -5 - rand(i * 3.7) * 25)); E.dot(p, 0.03, new THREE.Color(0.8, 0.55, 0.35).multiplyScalar(0.25 * Math.sin(ph * Math.PI))); } },
      hud(t) {} },
    // 21 — REBONDISSEMENT : LA TERRE A DÉJÀ VÉCU ÇA : retour dans le temps
    { name: 'rebond', start: T.rebond, filter: null, noFlash: true,
      update(t, lt, k) { const back = smooth(T.rebond, T.deja + 0.6, t); earthWide(t, { rot: 4.0 - back * 9 - lt * 0.5, city: 0.4 * (1 - back) }); earthUni.uT.value = -t * 40 * back;
        const u = easeIO(k); camDir(V3(lerp(-0.3, -0.15, u), 0.25, 1), lerp(R * 3.2, R * 3.6, u), V3(0, 0, 0), 44); },
      hud(t, lt) { E.flash(0.6 * clamp(1 - lt / 0.3), '255,255,255'); label(540, 470, '◀◀', ease((t - T.rebond) / 0.3) * 0.7 * (1 - ease((t - T.il3 + 0.4) / 0.3)), 34, '#ffffff'); } },
    // 22 — IL Y A 40 000 ANS, LE CHAMP TOMBE À 5 % : forêt de l'âge de glace sous une aurore géante
    { name: 'laschamp', start: T.il3, filter: dipIn(0.4),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0, 0, 'night'); setSky({ day: 0, milky: 0.8, aur: 2.6, aurH: 0.1 }); skyMat.uniforms.uAT.value = t * 1.3;
        ENV.uLC.value.setRGB(0.1, 0.32, 0.22); ENV.uAmb.value.setRGB(0.03, 0.07, 0.07); E.renderer.toneMappingExposure = 1.25;
        const s = easeIO(k); look(V3(GR.x + lerp(-2, 1, s), fH(0, 6) + 1.6, 6).add(FO), V3(lerp(-6, 6, s), lerp(40, 55, s), -150).add(FO), 52); },
      hud(t) { label(540, 440, 'il y a ≈ 41 000 ans', ease((t - T.n40 + 0.1) / 0.35) * 0.9, 30, '#ffffff');
        const c = Math.round(lerp(100, 5, ease(clamp((t - T.n5 + 0.9) / 0.9)))); label(540, 510, `champ magnétique : ${c} %`, ease((t - T.n5 + 0.9) / 0.3) * 0.92, 30, '#c8ffe0'); } },
    // 23 — LES PÔLES S'INVERSENT : la boussole fait demi-tour
    { name: 'boussole', start: T.etP, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('COMP'); compLook(); const f = smooth(T.inversent - 0.1, T.inversent + 1.1, t); const wob = Math.sin((t - T.inversent) * 9) * 0.12 * Math.exp(-Math.max(0, t - T.inversent - 1.0) * 2.2) * f;
        COMP.userData.needle.rotation.y = 0.08 + Math.sin(t * 2.3) * 0.02 + Math.PI * easeIO(f) + wob;
        const u = easeIO(k); look(CPO.clone().add(V3(lerp(0.2, 0.1, u), lerp(0.3, 0.24, u), lerp(0.26, 0.2, u))), CPO.clone().add(V3(0, 0.02, 0.0)), 40); },
      hud(t) { label(540, 470, 'dernière inversion : il y a 780 000 ans', ease((t - T.n780 + 0.1) / 0.35) * 0.92, 28, '#ffe1a0'); } },
    // 24 — AUCUNE EXTINCTION DE MASSE : la vie continue, oiseaux au lever du jour
    { name: 'oiseaux', start: T.aucune, filter: dipIn(0.4),
      update(t, lt, k) { show('SEA', 'BIRDS'); ENV.uT.value = t; setStars(0); water.position.set(cam.position.x, 0, cam.position.z);
        setEnv({ L: V3(0.12, 0.08, -1), LC: [1.4, 0.85, 0.5], amb: [0.14, 0.15, 0.22], fog: [0.48, 0.34, 0.3], fogD: [400, 2600] }); setSky({ day: 0.7, warm: 1.3, haze: [0.62, 0.4, 0.32] });
        waterMat.uniforms.uTop.value.setRGB(0.08, 0.1, 0.18); waterMat.uniforms.uHor.value.setRGB(0.42, 0.3, 0.26); waterMat.uniforms.uSharp.value = 220; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uGlit.value = 0.45; waterMat.uniforms.uFreeze.value = 0; E.renderer.toneMappingExposure = 0.55;
        const s = easeIO(k); look(V3(lerp(0, 4, s), lerp(3, 3.6, s), 0), V3(lerp(-4, 4, s), lerp(9, 11, s), -60), 48);
        birdsAt(V3(-30, 10, -52), V3(1, 0.06, -0.15), lt, 1.15, 8.5); },
      hud(t) {} },
    // 25 — DEPUIS 150 ANS, NOTRE CHAMP S'AFFAIBLIT : les lignes de champ pâlissent
    { name: 'affaiblit', start: T.lepf, filter: zoomIn(0.3, 12),
      update(t, lt, k) { earthWide(t, { rot: 5.0 + t * 0.03, sun: V3(0.6, 0.3, 0.8).normalize() }); const w = smooth(T.n150, T.affaiblit + 0.6, t);
        const ax = V3(0.12, 1, 0.05).normalize(); fieldLines(V3(0, 0, 0), ax, 1.0 - 0.6 * w, { rot: t * 0.05, col: 0x9cc4ff });
        const u = easeIO(k); camDir(V3(lerp(-0.6, -0.5, u), lerp(0.18, 0.12, u), 1), lerp(R * 6.2, R * 5.7, u), V3(0, 0, 0), 46); },
      hud(t) { label(540, 470, 'depuis + de 150 ans', ease((t - T.n150 + 0.1) / 0.35) * 0.9, 30, '#ffffff'); } },
    // 26 — UNE INVERSION PREND DES SIÈCLES : accéléré jour / nuit sur la montagne
    { name: 'timelapse', start: T.pas, filter: dipIn(0.35),
      update(t, lt, k) { show('OBS'); const cyc = (lt * 0.55) % 1; const day = smooth(0.1, 0.3, cyc) * (1 - smooth(0.55, 0.75, cyc));
        E.renderer.toneMappingExposure = lerp(1.25, 0.95, day); const sa = cyc * 6.283;
        setEnv({ L: V3(Math.cos(sa) * 0.8, 0.15 + 0.7 * day, -0.6), LC: [lerp(0.16, 1.4, day), lerp(0.19, 1.2, day), lerp(0.27, 1.0, day)], amb: [lerp(0.03, 0.25, day), lerp(0.036, 0.3, day), lerp(0.055, 0.42, day)], fog: [lerp(0.02, 0.6, day), lerp(0.025, 0.66, day), lerp(0.04, 0.76, day)], fogD: [400, 3500] });
        setSky({ day, milky: 1.2, warm: 0.6 * Math.sin(day * Math.PI) }); setStars(1 - day); starGrp.rotation.y = lt * 0.5; OBS.userData.dome.rotation.y = lt * 2.0;
        const u = easeIO(k); look(OO.clone().add(V3(lerp(-70, -60, u), lerp(6, 8, u), lerp(130, 115, u))), OO.clone().add(V3(0, lerp(10, 14, u), 0)), 50); },
      hud(t) { label(540, 470, 'des siècles, voire des millénaires', ease((t - T.siecles + 0.1) / 0.35) * 0.9, 28, '#ffffff'); } },
    // 27 — TON BOUCLIER INVISIBLE : la Terre protégée, le vent dévié
    { name: 'protege', start: T.ton, filter: zoomIn(0.35, 12),
      update(t, lt, k) { earthWide(t, { rot: 5.6 + t * 0.03, city: 0.5 }); setShield(SD, 0.95);
        const u = easeIO(k); camDir(V3(lerp(-0.85, -0.7, u), lerp(0.28, 0.22, u), lerp(0.55, 0.7, u)), lerp(R * 7.8, R * 6.9, u), V3(R * 0.7, 0, 0), 46);
        solarWind(t + 29, { S: SD, shield: 1, n: 700 }); },
      hud(t) {} },
    // 28 — ET TOI, TU IRAIS VOIR DES AURORES À L'ÉQUATEUR ? : la plage, autre angle
    { name: 'equateur', start: T.ettoi, filter: dipIn(0.4),
      update(t, lt, k) { show('BEACH', 'SEA'); ENV.uT.value = t; beachLook(2.3, { aurH: 0.06 }); skyMat.uniforms.uAT.value = t * 1.5 + 40;
        const s = easeIO(k); look(BO.clone().add(V3(lerp(8, 5, s), lerp(2.4, 2.8, s), lerp(-26, -23, s))), BO.clone().add(V3(lerp(-6, -10, s), lerp(11, 13, s), 70)), 50); },
      hud(t) {} },
    // 29 — FIN : la Terre vue de l'orbite, ovale d'aurore et lumières des villes
    { name: 'fin', start: T.envoie, filter: zoomIn(0.35, 12),
      update(t, lt, k) { earthWide(t, { sun: V3(-1, 0.25, -0.3).normalize(), rot: 0.5 + t * 0.012, city: 0.9, aurE: 1 }); earthUni.uDim.value = 0.7;
        const u = easeIO(k); camDir(V3(lerp(0.75, 0.85, u), lerp(0.9, 0.8, u), lerp(0.2, 0.3, u)), lerp(R * 2.9, R * 2.6, u), V3(0, R * 0.5, 0), 46); },
      hud(t) { fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.35; E.bloom.radius = 0.5; scene.fog = null; smReset();
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); L.rim.intensity = 0; scene.background.setRGB(0, 0, 0); starGrp.quaternion.identity(); starGrp.rotation.set(0, 0, 0);
    seaUni.uSnow.value = 0; fUni.uWind.value = 0; fUni.uDead.value = 0; fUni.uSnow.value = 0; lampLight.intensity = 0; SHIELD.visible = false; BIRDS.visible = false; waterMat.uniforms.uFreeze.value = 0;
    u(t, lt, k); if (water.visible && !MSURF.visible && !BEACH.visible) water.position.set(cam.position.x, water.position.y, cam.position.z); followSky(); smFlush(); }; });
  const sfx = [
    { t: 0.1, type: 'rise' }, { t: T.liquide, type: 'pop' }, { t: T.eteigne, type: 'boom' }, { t: T.embrase - 0.4, type: 'rise' },
    { t: T.dangereux, type: 'boom' }, { t: T.tempete1, type: 'boom' }, { t: T.planter, type: 'click' }, { t: T.noir, type: 'boom' },
    { t: T.mars1, type: 'pop' }, { t: T.n100, type: 'pop' }, { t: T.rebond - 0.5, type: 'rise' }, { t: T.n5, type: 'pop' },
    { t: T.inversent, type: 'click' }, { t: T.n780, type: 'pop' }, { t: T.proteger, type: 'ding' },
  ];
  return { shots, sfx };
}
