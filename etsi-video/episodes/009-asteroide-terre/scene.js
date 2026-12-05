// Épisode 009 – Et si un astéroïde de 10 km fonçait sur la Terre ? Style classic photoréaliste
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

  // ======================= VOL : paysage volcanique (1 u = 10 m) =======================
  const VOL = new THREE.Group(); scene.add(VOL);
  const CONES = [
    { x: 0, z: 0, H: 885, w: 1500, peak: true },   // sommet « Everest » (≈ 8 850 m)
    { x: -2300, z: -1500, H: 560, w: 1300, peak: true }, { x: 2600, z: -2200, H: 650, w: 1400, peak: true }, { x: -900, z: -3900, H: 720, w: 1600, peak: true }, { x: 4200, z: -500, H: 480, w: 1200, peak: true }, { x: -4800, z: -3300, H: 600, w: 1500, peak: true },
    { x: -1900, z: -2700, H: 230, w: 270 }, { x: 1600, z: -3300, H: 270, w: 320 }, { x: -3900, z: -1300, H: 190, w: 250 },
    { x: 3700, z: -1700, H: 210, w: 260 }, { x: 300, z: -5200, H: 300, w: 380 }, { x: -2800, z: -4600, H: 240, w: 300 },
  ];
  const coneH = (x, z, c) => { const r = Math.hypot(x - c.x, z - c.z); const a = Math.atan2(z - c.z, x - c.x);
    const gul = 1 + 0.05 * Math.sin(a * 23 + 3 * f2(r / 200, a)) * Math.min(1, r / c.w);
    let h = c.H / Math.pow(1 + Math.pow(r / c.w, 2), 1.1) * gul;
    if (c.peak) { const q = Math.max(0, 1 - r / c.w); return c.H * Math.pow(q, 1.8) * (0.8 + 0.32 * ridge(x / 160 + 2, z / 160)) * gul; }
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

  // ======================= EARTH : la Terre vue de l'espace (+ impact, onde de choc, suie) =======================
  const R = 10; const SUN_DIR = V3(1, 0.15, 0.55).normalize();
  const earthUni = { uSun: { value: SUN_DIR.clone() }, uCity: { value: 0.3 }, uDim: { value: 1 }, uVeil: { value: 0 }, uSoot: { value: 1 }, uT: { value: 0 }, uAmbE: { value: 0.003 },
    uImpP: { value: V3(0, 0, 1) }, uImpK: { value: 0 }, uRing: { value: 0 }, uRingA: { value: 0 }, uDust: { value: 0 } };
  const earthMat = new THREE.ShaderMaterial({ uniforms: earthUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uCity; uniform float uDim; uniform float uVeil; uniform float uSoot; uniform float uT; uniform float uAmbE;
      uniform vec3 uImpP; uniform float uImpK; uniform float uRing; uniform float uRingA; uniform float uDust; varying vec3 vP; varying vec3 vN; varying vec3 vW;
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
        c += vec3(1.0, 0.62, 0.25) * city * night * 0.9 * uCity;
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
    earthUni.uImpP.value.copy(IMP); earthUni.uImpK.value = o.impK ?? 0; earthUni.uRing.value = o.ring ?? 0; earthUni.uRingA.value = o.ringA ?? 0; earthUni.uDust.value = o.dust ?? 0;
    spin.rotation.set(0.35, o.rot ?? 0, 0); EARTH.updateMatrixWorld(true); };
  const impWorld = () => IMP.clone().applyQuaternion(spin.quaternion).applyQuaternion(EARTH.quaternion).normalize();
  const sunGlow = (p, d, k = 1) => { E.dot(p, d * 0.008, new THREE.Color(1, 0.96, 0.9).multiplyScalar(1.4 * k)); for (let i = 1; i <= 16; i++) E.dot(p, d * 0.008 * (1 + i * 0.28), new THREE.Color(1, 0.8, 0.55).multiplyScalar(0.022 * k * Math.exp(-i * 0.12))); return p; };

  // ======================= AST : astéroïde rocheux procédural (cratères, régolithe, incandescence à l'entrée) =======================
  const rockGeo = (det, seed, amp = 0.35, sq = 0.8) => { const sg = [6, 12, 20, 32, 48, 64, 96][det]; const g = new THREE.SphereGeometry(1, sg, Math.round(sg * 0.75)); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)).normalize(); const k = 1 + amp * (f2(v.x * 1.6 + seed, v.y * 1.6 + v.z * 1.3) - 0.5) + amp * 0.4 * (f2(v.x * 5 + seed * 2, v.z * 5 - v.y * 3) - 0.5) + amp * 0.12 * (f2(v.x * 13 + seed, v.y * 13 - v.z * 7) - 0.5); p.setXYZ(i, v.x * k, v.y * k * sq, v.z * k * (2 - sq) * 0.95); }
    g.computeVertexNormals(); return g; };
  const astUni = { uSun: { value: V3(1, 0.2, 0.5).normalize() }, uHeatDir: { value: V3(0, 0, 1) }, uAmbA: { value: 0.025 } };
  const mkAstMat = (r0, tone = 1) => new THREE.ShaderMaterial({ uniforms: { ...astUni, uR: { value: r0 }, uHeat: { value: 0 }, uTone: { value: tone } },
    vertexShader: `varying vec3 vO; varying vec3 vW; varying vec3 vN; void main(){ vO = position; mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform vec3 uHeatDir; uniform float uAmbA; uniform float uR; uniform float uHeat; uniform float uTone; varying vec3 vO; varying vec3 vW; varying vec3 vN;
      vec2 vor3(vec3 x){ vec3 n = floor(x), f = fract(x); float md = 8.0, id = 0.0;
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 g = vec3(float(i), float(j), float(k)); vec3 o = vec3(hash(n + g), hash(n + g + 11.1), hash(n + g + 23.7));
          float d = length(g + o - f); if (d < md) { md = d; id = hash(n + g + 5.5); } } return vec2(md, id); }
      float craters(vec3 p){ float h = 0.0; for (int s = 0; s < 3; s++){ float sc = 2.2 * pow(2.4, float(s)); vec2 v = vor3(p * sc + float(s) * 7.3); float r = 0.22 + 0.22 * v.y; float d = v.x / r;
          float cr = d < 1.0 ? (d * d - 1.0) * 0.55 : 0.22 * exp(-pow((d - 1.0) * 4.0, 2.0)); h += cr * step(0.3, v.y) / pow(1.9, float(s)); } return h; }
      void main(){ vec3 q = vO; float big = fbm(q * 1.4); float det = fbm(q * 5.5 + 2.0); float fine = noise(q * 34.0); float cr = craters(q);
        float hh = (big * 1.1 + det * 0.45 + fine * 0.06 + cr * 0.55) * uR * 0.35;
        vec3 col = mix(vec3(0.13, 0.12, 0.115), vec3(0.33, 0.30, 0.27), big) * (0.7 + 0.5 * det); col = mix(col, vec3(0.40, 0.36, 0.31), smoothstep(0.62, 0.8, det) * 0.35);
        col *= (0.85 + 0.3 * fine) * (1.0 + cr * 0.3) * uTone;
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, hh, 1.0); vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float ndl = max(dot(Nb, L), 0.0); float term = smoothstep(-0.05, 0.25, dot(N, L));
        vec3 c = col * vec3(1.0, 0.96, 0.9) * ndl * 2.3 * (0.35 + 0.65 * term) + col * uAmbA;
        c += vec3(1.0) * pow(max(dot(reflect(-L, Nb), V), 0.0), 18.0) * 0.04 * ndl;
        float front = max(dot(N, normalize(uHeatDir)), 0.0); float gl = uHeat * pow(front, 1.4) * (0.55 + 0.9 * fbm(q * 4.0 + vec3(0.0, 0.0, uHeat * 3.0)));
        c = mix(c, vec3(1.0, 0.42, 0.1) * 2.4, clamp(gl, 0.0, 1.0) * 0.92) + vec3(1.0, 0.65, 0.3) * gl * gl * 1.6;
        gl_FragColor = vec4(c, 1.0); }` });
  const astMat = mkAstMat(1);
  const AST = new THREE.Mesh(rockGeo(6, 2.2, 0.5, 0.82), astMat); scene.add(AST); AST.visible = false;
  const astSet = (p, r, rot, heat = 0, hd = null) => { AST.visible = true; AST.position.copy(p); AST.scale.setScalar(r); AST.rotation.set(rot.x, rot.y, rot.z); astMat.uniforms.uR.value = r; astMat.uniforms.uHeat.value = heat; if (hd) astUni.uHeatDir.value.copy(hd).normalize(); };

  // boule de feu : tête incandescente + traînée de plasma + fumée (head = position, dir = direction du mouvement, sc = échelle)
  const fireball = (head, dir, sc, t, k = 1, o = {}) => { const d = dir.clone().normalize(); const len = (o.len ?? 60) * sc;
    E.dot(head, 0.9 * sc, new THREE.Color(1, 0.97, 0.88).multiplyScalar(1.6 * k)); for (let i = 1; i <= 5; i++) E.dot(head, sc * (0.9 + i * 0.9), new THREE.Color(1, 0.62, 0.28).multiplyScalar(0.11 * k / i));
    for (let m = 0; m < 160; m++) { const u = m / 160; const p = head.clone().addScaledVector(d, -len * Math.pow(u, 1.25)); const j = (rand(m * 3.1 + Math.floor(t * 30)) - 0.5) * sc * 0.6 * u;
      p.x += j; p.y += j * 0.7; E.dot(p, sc * (0.65 - 0.35 * u), new THREE.Color(1, lerp(0.78, 0.32, u), lerp(0.45, 0.08, u)).multiplyScalar(0.55 * k * Math.pow(1 - u, 1.8))); }
    const n = o.smoke ?? 90; for (let j = 0; j < n; j++) { const u = (j + 0.5) / n; const p = head.clone().addScaledVector(d, -len * (0.15 + 1.6 * u)); const w = sc * (1.0 + 10 * u);
      p.x += (rand(j * 1.7) - 0.5) * w * 0.6; p.y += (rand(j * 2.3) - 0.5) * w * 0.6 + u * u * sc * 6; p.z += (rand(j * 3.1) - 0.5) * w * 0.6;
      puff(p, w * 1.6, 0.55 * k * (1 - u) * smooth(0.0, 0.08, u), _c1.setRGB(lerp(0.75, 0.22, Math.min(1, u * 2)), lerp(0.42, 0.2, Math.min(1, u * 2)), lerp(0.22, 0.19, Math.min(1, u * 2))), rand(j)); } };

  // ======================= CRAT : le cratère vu d'avion (1 u = 100 m, rayon 750 u = 75 km) =======================
  const CRAT = new THREE.Group(); scene.add(CRAT); CRAT.position.set(0, 0, 60000); const CO = CRAT.position;
  const RC = 760;
  const crH = (x, z) => { const r = Math.hypot(x, z); const a = Math.atan2(z, x); const rr = r * (1 + 0.04 * (f2(a * 3 + 1, 0.5) - 0.5));
    let h = 6 * (f2(x / 300 + 4, z / 300) - 0.5) + 3 * (ridge(x / 70, z / 70) - 0.5);
    if (rr < RC) h += -48 * Math.pow(1 - Math.pow(rr / RC, 2), 0.7) + 16 * Math.exp(-Math.pow((rr - 0.42 * RC) / 50, 2)) + 3 * Math.sin(rr * 0.045) * smooth(0.5 * RC, 0.9 * RC, rr);
    h += 26 * Math.exp(-Math.pow((rr - RC) / 60, 2)) + 12 * Math.exp(-Math.max(0, rr - RC) / 320) * smooth(RC * 0.95, RC * 1.05, rr) * (0.6 + 0.8 * f2(x / 90, z / 90));
    return h; };
  const crUni = { uMelt: { value: 1 }, uO: { value: CO.clone() } };
  const crMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...crUni }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uMelt; uniform vec3 uO;
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz - uO.xz; float r = length(q); float a = atan(q.y, q.x);
        float big = fbm(vec3(q * 0.004, 1.0)); float det = fbm(vec3(q * 0.03, 2.0)); float fine = noise(vec3(q * 0.4, 3.0));
        vec3 land = mix(vec3(0.16, 0.14, 0.11), vec3(0.28, 0.24, 0.18), big) * (0.75 + 0.45 * det);
        land = mix(land, vec3(0.08, 0.1, 0.05) * (0.8 + 0.4 * det), smoothstep(0.5, 0.7, fbm(vec3(q * 0.006, 7.0))) * smoothstep(${(RC * 2.2).toFixed(1)}, ${(RC * 3.2).toFixed(1)}, r));
        float rays = pow(abs(sin(a * 23.0 + fbm(vec3(q * 0.002, 4.0)) * 6.0)), 6.0) * smoothstep(${(RC * 3.0).toFixed(1)}, ${RC.toFixed(1)}, r) * step(${(RC * 0.98).toFixed(1)}, r);
        vec3 ej = mix(vec3(0.20, 0.18, 0.16), vec3(0.34, 0.31, 0.27), det) * (0.8 + 0.4 * fine);
        float blanket = smoothstep(${(RC * 2.4).toFixed(1)}, ${(RC * 1.0).toFixed(1)}, r + (det - 0.5) * 300.0);
        vec3 col = mix(land, ej, clamp(blanket * 0.8 + rays * 0.5, 0.0, 1.0));
        vec3 inner = mix(vec3(0.07, 0.065, 0.06), vec3(0.2, 0.18, 0.16), det) * (0.75 + 0.5 * fine);
        col = mix(col, inner, smoothstep(${(RC * 1.02).toFixed(1)}, ${(RC * 0.92).toFixed(1)}, r));
        vec3 Nb = bumpN(vW, N, det * 6.0 + fine * 0.6, 0.8); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 0.9 + uLC * ndl);
        // bain de roche fondue au centre : croûte sombre, fissures incandescentes
        float melt = smoothstep(${(RC * 0.5).toFixed(1)}, ${(RC * 0.3).toFixed(1)}, r + (det - 0.5) * 120.0) * uMelt;
        float crk = smoothstep(0.7, 0.95, 1.0 - abs(noise(vec3(q * 0.05, 4.0)) * 2.0 - 1.0)) + smoothstep(0.8, 0.98, 1.0 - abs(noise(vec3(q * 0.16, 6.0)) * 2.0 - 1.0)) * 0.6;
        crk = smoothstep(0.55, 1.2, crk); vec3 hot = mix(vec3(0.6, 0.08, 0.01), vec3(1.0, 0.42, 0.08), crk) * (0.08 + 1.1 * crk);
        c = mix(c, mix(vec3(0.03, 0.025, 0.022), hot, clamp(crk, 0.0, 1.0)), melt);
        c += vec3(1.0, 0.28, 0.04) * melt * (0.05 + 0.08 * fbm(vec3(q * 0.01, 2.0)));
        float ringGlow = exp(-pow((r - ${(RC * 0.42).toFixed(1)}) / 40.0, 2.0)) * uMelt * 0.25 * smoothstep(0.5, 0.8, fbm(vec3(q * 0.01, 9.0)));
        c += vec3(1.0, 0.35, 0.08) * ringGlow;
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  CRAT.add(new THREE.Mesh(heightGeo(9000, 9000, 460, 460, 0, 0, crH), crMat));
  CRAT.add(new THREE.Mesh(heightGeo(60000, 60000, 240, 240, 0, 0, (x, z) => Math.abs(x) < 4400 && Math.abs(z) < 4400 ? -30 : crH(x, z)), crMat));
  const crLook = () => { E.renderer.toneMappingExposure = 1.0; setStars(0);
    setEnv({ L: V3(-0.7, 0.28, -0.6), LC: [1.25, 0.82, 0.55], amb: [0.13, 0.12, 0.14], fog: [0.42, 0.33, 0.28], fogD: [2500, 9500] }); setSky({ day: 0.7, warm: 1.2, haze: [0.6, 0.42, 0.32] }); followSky(); };

  // ======================= WAVE : mégatsunami en pleine mer (1 u = 10 m) =======================
  const WAVE = new THREE.Group(); scene.add(WAVE); WAVE.position.set(0, 0, -60000); const WO = WAVE.position;
  const wvUni = { uZf: { value: -1500 }, uA: { value: 150 }, uO: { value: WO.clone() } };
  const WH = `uniform float uZf; uniform float uA; uniform vec3 uO;
    float wh(vec2 q){ float hx = 1.0 + 0.12 * sin(q.x * 0.004 + 1.3) + 0.06 * sin(q.x * 0.013 + 0.4); float s = q.y - uZf - 60.0 * sin(q.x * 0.0021);
      float pr = s > 0.0 ? exp(-pow(s / (85.0 * hx), 2.0)) : exp(-pow(s / 520.0, 2.0)); return uA * hx * pr; }`;
  const wvMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...wvUni }, transparent: false,
    vertexShader: WH + `varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vH;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec2 q = w.xz - uO.xz; float h = wh(q); w.y += h; vH = h / max(uA, 1.0);
        float e = 4.0; float hx = wh(q + vec2(e, 0.0)), hz = wh(q + vec2(0.0, e)); vN = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));
        vP = position; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG + `varying float vH; uniform float uZf;
      void main(){ vec2 p = vW.xz * 0.35; float t = uT; vec3 N0 = normalize(vN);
        vec2 g = vec2(0.0); g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 0.5 + t * 1.2) * 0.08; g += vec2(-0.3, 0.95) * cos(dot(p, vec2(-0.3, 0.95)) * 1.1 + t * 1.8) * 0.06;
        g += (vec2(noise(vec3(p * 1.5, t * 0.6)), noise(vec3(p * 1.5 + 3.3, t * 0.6))) - 0.5) * 0.18; float dd = length(cameraPosition - vW); g /= 1.0 + dd * 0.0015;
        vec3 N = normalize(N0 + vec3(-g.x, 0.0, -g.y));
        vec3 V = normalize(cameraPosition - vW); vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 skyc = mix(uFog * 1.05, vec3(0.14, 0.17, 0.22), smoothstep(0.0, 0.5, Rf.y));
        vec3 deep = vec3(0.006, 0.03, 0.04);
        float steep = 1.0 - N0.y;
        vec3 body = mix(deep, vec3(0.03, 0.16, 0.15), smoothstep(0.35, 0.9, vH) * steep * 1.4);   // eau translucide près de la crête
        vec3 c = mix(body + uLC * 0.01, skyc, fr) + uLC * pow(max(dot(Rf, uL), 0.0), 120.0) * 1.5;
        float streak = fbm(vec3(vW.x * 0.02, vW.y * 0.08, 1.0)); float foam = smoothstep(0.55, 0.95, vH + (streak - 0.5) * 0.4) * smoothstep(0.15, 0.5, steep + 0.2);
        foam += smoothstep(0.75, 1.0, vH) * 0.6; foam += smoothstep(0.62, 0.85, fbm(vec3(vW.xz * 0.05, t * 0.2))) * 0.25 * smoothstep(0.02, 0.2, vH);
        vec3 fc = vec3(0.62, 0.66, 0.7) * (uAmb * 1.4 + uLC * (0.35 + 0.65 * max(dot(N, uL), 0.0))) * (0.75 + 0.35 * fbm(vec3(vW.xz * 0.2, vW.y * 0.1)));
        c = mix(c, fc, clamp(foam, 0.0, 1.0) * 0.85);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  WAVE.add(new THREE.Mesh(new THREE.PlaneGeometry(9000, 7000, 360, 700).rotateX(-Math.PI / 2).translate(0, 0, 0), wvMat));
  // cargo (échelle) : coque + château
  const SHIP = new THREE.Group(); WAVE.add(SHIP);
  { const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 22), new THREE.MeshStandardMaterial({ color: 0x5a2a22, roughness: 0.7 })); hull.position.y = 0.4; SHIP.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.2, 15), new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6 })); deck.position.set(0, 1.6, -1.5); SHIP.add(deck);
    const br = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 2.2), new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.5 })); br.position.set(0, 2.4, 8.6); SHIP.add(br);
    SHIP.position.set(-260, 0, 0); SHIP.rotation.y = 0.5; }
  const waveLook = () => { E.renderer.toneMappingExposure = 0.95; setStars(0);
    setEnv({ L: V3(0.25, 0.32, -0.9), LC: [1.05, 0.82, 0.62], amb: [0.15, 0.17, 0.21], fog: [0.38, 0.38, 0.4], fogD: [900, 6500] }); setSky({ day: 0.75, warm: 0.6, haze: [0.42, 0.42, 0.45] }); followSky(); };

  // ======================= DINOS : silhouettes de dinosaures (dans FOREST, 1 u = 1 m) =======================
  const taperTube = (pts, n, r0, r1, rad = 12) => { const cv = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))); const g = new THREE.TubeGeometry(cv, n, 1, rad, false); const P = g.attributes.position;
    for (let i = 0; i <= n; i++) { const c = cv.getPointAt(i / n); const r = lerp(r0, r1, Math.pow(i / n, 0.9)); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; const v = V3(P.getX(k), P.getY(k), P.getZ(k)).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, v.x, v.y, v.z); } }
    g.computeVertexNormals(); return g; };
  const ell = (rx, ry, rz, x, y, z) => { const g = new THREE.SphereGeometry(1, 28, 18); g.scale(rx, ry, rz); g.translate(x, y, z); return g; };
  const skinMat = () => { const m = new THREE.MeshPhysicalMaterial({ color: 0x4a4038, roughness: 0.82, metalness: 0, sheen: 0.6, sheenColor: new THREE.Color(0xc89060), sheenRoughness: 0.6, transparent: true, opacity: 1, envMapIntensity: 0.25 });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSk = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSk;\n' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n{ float s1 = fbm(vSk * 2.2); float s2 = noise(vSk * 14.0); diffuseColor.rgb *= 0.7 + 0.45 * s1 + 0.12 * s2; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.85, 0.7), smoothstep(0.4, 0.7, fbm(vSk * 0.8 + 3.0))); }'); };
    return m; };
  const mkSauropod = () => { const g = new THREE.Group(); const m = skinMat(); const parts = [];
    parts.push(ell(5.2, 2.5, 2.3, 0, 4.6, 0));
    parts.push(taperTube([[3.8, 5.6, 0], [6.4, 7.6, 0], [8.4, 10.6, 0], [9.6, 12.9, 0], [10.6, 13.8, 0]], 24, 1.45, 0.38));
    parts.push(ell(0.95, 0.42, 0.42, 11.1, 13.85, 0));
    parts.push(taperTube([[-4.4, 5.0, 0], [-8.0, 4.4, 0], [-11.5, 3.4, 0.4], [-15.0, 2.6, 1.2], [-18.5, 2.2, 2.4]], 30, 1.35, 0.06));
    parts.forEach(p => g.add(new THREE.Mesh(p, m)));
    const legs = []; [[2.7, 1.25], [2.7, -1.25], [-2.6, 1.3], [-2.6, -1.3]].forEach(([x, z], i) => { const lg = new THREE.Group(); lg.position.set(x, 4.6, z); const mesh = new THREE.Mesh(taperTube([[0, 0.4, 0], [0.05, -2.0, 0], [0, -4.6, 0]], 8, i < 2 ? 0.78 : 0.95, 0.62, 10), m); lg.add(mesh); g.add(lg); legs.push(lg); });
    g.userData = { m, legs, kind: 's' }; return g; };
  const mkTheropod = () => { const g = new THREE.Group(); const m = skinMat(); const parts = [];
    parts.push(ell(1.6, 0.9, 0.75, 0, 2.6, 0));
    parts.push(taperTube([[1.2, 2.9, 0], [1.9, 3.5, 0], [2.4, 3.8, 0]], 10, 0.55, 0.38));
    parts.push(ell(0.75, 0.38, 0.3, 2.85, 3.85, 0));
    parts.push(taperTube([[-1.3, 2.7, 0], [-2.8, 2.7, 0], [-4.4, 2.9, 0], [-5.6, 3.1, 0]], 16, 0.62, 0.05));
    parts.forEach(p => g.add(new THREE.Mesh(p, m)));
    const legs = []; [[0.2, 0.42], [0.2, -0.42]].forEach(([x, z]) => { const lg = new THREE.Group(); lg.position.set(x, 2.4, z); lg.add(new THREE.Mesh(taperTube([[0, 0.2, 0], [0.35, -1.0, 0], [-0.2, -1.8, 0], [0.15, -2.4, 0]], 10, 0.38, 0.14, 8), m)); g.add(lg); legs.push(lg); });
    g.userData = { m, legs, kind: 't' }; return g; };
  const DINO = new THREE.Group(); FOREST.add(DINO);
  const DINOS = [
    { o: mkSauropod(), x: -8, z: -118, s: 1.0, ry: 0.25 }, { o: mkSauropod(), x: 10, z: -104, s: 0.78, ry: 2.9 },
    { o: mkSauropod(), x: 22, z: -130, s: 0.62, ry: 0.1 }, { o: mkTheropod(), x: 0, z: -84, s: 0.9, ry: 0.4 } ];
  DINOS.forEach(d => { d.o.scale.setScalar(d.s); DINO.add(d.o);
    const pts = []; d.o.updateMatrixWorld(true); d.o.traverse(m => { if (m.isMesh) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 7) pts.push(V3(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m.matrix).applyMatrix4(m.parent === d.o ? new THREE.Matrix4() : m.parent.matrix)); } });
    d.pts = pts; });
  const dinoPose = (t, o = {}) => { DINOS.forEach((d, i) => { const y = fH(d.x, d.z); d.o.position.set(d.x + (o.walk ?? 0.3) * t * Math.cos(d.ry) * (d.o.userData.kind === 't' ? 1.6 : 1), y, d.z - (o.walk ?? 0.3) * t * Math.sin(d.ry)); d.o.rotation.y = d.ry;
    d.o.userData.legs.forEach((lg, j) => { lg.rotation.z = Math.sin(t * (d.o.userData.kind === 't' ? 3.2 : 1.7) + j * Math.PI * (j % 2 ? 1 : 0.5) + i) * (o.leg ?? 0.12); });
    d.o.userData.m.opacity = 1; d.o.userData.m.transparent = false; d.o.visible = true; }); };
  // dissolution en cendres : la silhouette s'efface, des particules s'envolent avec le vent
  const dissolve = (d, k, t) => { if (k <= 0) return; d.o.userData.m.transparent = true; d.o.userData.m.opacity = 1 - smooth(0.05, 0.75, k); d.o.visible = k < 0.8; d.o.updateMatrixWorld(true); const mw = d.o.matrixWorld;
    d.pts.forEach((p, i) => { const st = rand(i * 1.37) * 0.6; const u = clamp((k - st) / 0.5); if (u <= 0) return; const w = p.clone().applyMatrix4(mw);
      w.x += u * u * (6 + 10 * rand(i * 2.1)); w.y += u * (2 + 5 * rand(i * 3.3)); w.z += u * u * (2 * rand(i * 4.4) - 1) * 3;
      puff(w, 0.5 + 0.8 * rand(i * 5.1), 0.7 * (1 - u), _c1.setRGB(0.12, 0.1, 0.09), rand(i));
      if (i % 3 === 0) E.dot(w, 0.05 + 0.06 * rand(i), new THREE.Color(1, 0.45, 0.15).multiplyScalar(0.9 * (1 - u) * Math.min(1, u * 6))); }); };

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

  // ======================= SOL : orbites des astéroïdes proches de la Terre (1 u = 1,5 million de km) =======================
  const SOL = new THREE.Group(); scene.add(SOL); SOL.position.set(0, 60000, 0); const SOO = SOL.position;
  const solEarth = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32), earthMat); solEarth.scale.setScalar(0.16); SOL.add(solEarth);
  const ORB = []; for (let i = 0; i < 34; i++) { const a = 80 + rand(i * 2.7) * 120, e = 0.1 + rand(i * 3.9) * 0.55; ORB.push({ a, e, w: rand(i * 5.3) * 6.283, inc: (rand(i * 7.1) - 0.5) * 0.25, node: rand(i * 8.3) * 6.283, ph: rand(i * 9.7), seen: rand(i * 11.3) < 0.92 }); }
  const orbPt = (o, M0) => { let Ea = M0; for (let k = 0; k < 6; k++) Ea = M0 + o.e * Math.sin(Ea); const x = o.a * (Math.cos(Ea) - o.e), y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(Ea);
    const xr = x * Math.cos(o.w) - y * Math.sin(o.w), yr = x * Math.sin(o.w) + y * Math.cos(o.w); const p = V3(xr, 0, yr); p.applyAxisAngle(V3(1, 0, 0), o.inc); p.applyAxisAngle(V3(0, 1, 0), o.node); return p; };
  const ORBP = ORB.map(o => { const pts = []; for (let k = 0; k <= 200; k++) pts.push(orbPt(o, k / 200 * 6.2832).add(SOO)); return pts; });
  const EORB = []; for (let k = 0; k <= 200; k++) EORB.push(V3(Math.cos(k / 200 * 6.2832) * 100, 0, Math.sin(k / 200 * 6.2832) * 100).add(SOO));
  const solLook = () => { lightsOff(); setSky({ space: 1, milky: 0.9 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 1.0; };

  // ======================= DART : la sonde, Didymos et Dimorphos (1 u = 10 m) =======================
  const DART = new THREE.Group(); scene.add(DART); DART.position.set(0, -60000, 0); const DO = DART.position;
  const didyMat = mkAstMat(39, 1.05), dimoMat = mkAstMat(8, 0.95);
  const DIDY = new THREE.Mesh(rockGeo(6, 4.4, 0.18, 0.86), didyMat); DIDY.scale.setScalar(39); DART.add(DIDY);
  const DIMO = new THREE.Mesh(rockGeo(5, 8.8, 0.32, 0.72), dimoMat); DIMO.scale.setScalar(8); DART.add(DIMO);
  const NBO = 260; const boulI = new THREE.InstancedMesh(rockGeo(1, 3.1, 0.6), mkAstMat(1, 1.15), NBO); DART.add(boulI); boulI.frustumCulled = false;
  const BOUL = []; for (let i = 0; i < NBO; i++) { const v = V3(rand(i * 1.1) - 0.5, rand(i * 2.2) - 0.5, rand(i * 3.3) - 0.5).normalize(); BOUL.push({ v, s: 0.12 + Math.pow(rand(i * 4.4), 3) * 1.1, r: V3(rand(i), rand(i * 2), rand(i * 3)).multiplyScalar(6.28) }); }
  const ORBR = 119; const dimoPos = (ang, rr = ORBR) => V3(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.05, Math.sin(ang) * rr).add(DO);
  const placeDimo = (p, rot) => { DIMO.position.copy(p).sub(DO); DIMO.rotation.set(0.3, rot, 0.1); DIMO.updateMatrix();
    BOUL.forEach((b, i) => { const lp = b.v.clone().multiplyScalar(8 * 0.86).applyEuler(DIMO.rotation).add(DIMO.position); EU.set(b.r.x, b.r.y, b.r.z); Q.setFromEuler(EU); M.compose(lp, Q, V3(b.s, b.s * 0.7, b.s)); boulI.setMatrixAt(i, M); }); boulI.instanceMatrix.needsUpdate = true; };
  // la sonde : corps (isolant doré), deux panneaux solaires déroulés, antenne plate, caméra
  const PROBE = new THREE.Group(); DART.add(PROBE);
  { const cellTex = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#0c1426'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6d7a90'; g.lineWidth = 1.2; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,90,160,${rand(i) * 0.25})`; g.fillRect(rand(i * 2) * w, rand(i * 3) * h, 16, 16); } }, 1);
    cellTex.wrapS = cellTex.wrapT = THREE.ClampToEdgeWrapping;
    const foil = new THREE.MeshPhysicalMaterial({ color: 0xc8a050, roughness: 0.28, metalness: 1.0, clearcoat: 0.3, envMapIntensity: 1.4 });
    foil.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFo = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFo;\n' + NOISE).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (fbm(vFo * 60.0) - 0.5) * 0.5, 0.05, 1.0);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float cr = fbm(vFo * 45.0); normal = normalize(normal + vec3(dFdx(cr), dFdy(cr), 0.0) * 25.0); }'); };
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.12), foil); PROBE.add(body);
    const panelM = new THREE.MeshPhysicalMaterial({ map: cellTex, roughness: 0.25, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.2, side: THREE.DoubleSide });
    const frameM = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.4, metalness: 0.8 });
    [-1, 1].forEach(s => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.24), panelM); p.rotation.x = -Math.PI / 2; p.position.set(s * 0.52, 0, 0); PROBE.add(p);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 12), frameM); roll.rotation.x = Math.PI / 2; roll.position.set(s * 0.95, 0, 0); PROBE.add(roll);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.85, 6), frameM); boom.rotation.z = Math.PI / 2; boom.position.set(s * 0.52, 0.004, 0.125); PROBE.add(boom); });
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 32), new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.5, metalness: 0.3 })); ant.position.set(0, 0.066, 0); PROBE.add(ant);
    const camb = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.3, metalness: 0.7 })); camb.rotation.x = Math.PI / 2; camb.position.set(0, 0, -0.085); PROBE.add(camb); }
  const DSUN = V3(0.8, 0.3, 0.5).normalize();
  const dartLook = () => { lightsOff(); setSky({ space: 1, milky: 0.6 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 1.0; astUni.uSun.value.copy(DSUN); astUni.uAmbA.value = 0.02;
    L.key.color.setRGB(1, 0.97, 0.92); L.key.intensity = 3.0; L.key.position.copy(DSUN).multiplyScalar(300).add(PROBE.getWorldPosition(V3(0, 0, 0))); L.key.target.position.copy(PROBE.getWorldPosition(V3(0, 0, 0))); L.key.target.updateMatrixWorld();
    L.hemi.color.setRGB(0.25, 0.22, 0.2); L.hemi.groundColor.setRGB(0.02, 0.02, 0.02); L.hemi.intensity = 0.15; };

  // ======================= helpers =======================
  [L.key, L.rim].forEach(l => { if (!l.target.parent) scene.add(l.target); });
  const GROUPS = { EARTH, VOL, CITY, FOREST, CRAT, WAVE, OBS, SOL, DART };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); water.visible = names.includes('SEA'); sky.visible = true; };
  const tagP = (v, s, a = 1, dy = -70, size = 28, col = '#ffffff') => { const [x, y, z] = E.proj(v); if (z > 1) return; label(clamp(x, 170, 910), y + dy, s, a, size, col); };
  const forestDusk = (warm = 1, dim = 1) => { E.renderer.toneMappingExposure = 1.0; setStars(0);
    setEnv({ L: V3(-0.45, 0.12, -0.88), LC: [1.6 * dim, 0.82 * dim, 0.45 * dim], amb: [0.13 * dim, 0.12 * dim, 0.15 * dim], fog: [0.62 * dim, 0.42 * dim, 0.3 * dim], fogD: [70, 850] }); setSky({ day: 0.75 * dim, warm: 1.35 * warm, haze: [0.85 * dim, 0.5 * dim, 0.3 * dim] }); followSky(); };

  const camRel = (d, x, y) => { cam.updateMatrixWorld(); return V3(x, y, -d).applyMatrix4(cam.matrixWorld); };
  const flashA = (t, t0, d = 0.35, a = 0.6) => (t >= t0 && t < t0 + d) ? a * (1 - (t - t0) / d) : 0;

  // ======================= temps (calés sur la voix) =======================
  const T = {
    imagine: at('Imagine'), everest: at("l'Everest."), lancee: at('Lancée'), n72: at('72'), kmh: at('km/h.'),
    en1: at('En'), atmo: at("l'atmosphère,"), boule: at('boule'), feu: at('feu.'), au: at('Au'), choc: at('choc,'), cratere: at('cratère'), n150: at('150'), large: at('large.'),
    si: at('Si', 14), mer: at('mer,'), vague: at('vague'), demi: at('demi'), leve: at('lève.'),
    des: at('Des'), retombent: at('retombent'), planete: at('planète.'),
    le1: at('Le', 23.5), embrase: at("s'embrase,"), incendies: at('incendies'), entier: at('entier.'),
    ensuite: at('Ensuite,'), suie: at('suie'), soleil: at('Soleil.'), dapres: at("D'après"), noir: at('noir'), ans: at('ans.'),
    sans: at('Sans'), plantes: at('plantes'), chaine: at('chaîne'), effondre: at("s'effondre."),
    res1: at('Résultat'), trois: at('trois'), disp: at('disparaissent.'),
    etR: at('Et', 40.9), rebond: at('rebondissement'), arrive: at('arrivé.'),
    il: at('Il'), n66: at('66'), mexique: at('Mexique.'),
    cest: at("C'est", 46), disparaitre: at('disparaître'), dinos1: at('dinosaures', 48),
    enfin: at('Enfin,'), oiseaux: at('oiseaux'), survecu: at('survécu.'),
    etA: at('Et', 52.5), surveille: at('surveille'), plus: at('Plus', 54.5), reperes: at('repérés,'), aucun: at('aucun'), nous1: at('nous.'),
    mieux: at('Mieux'), n2022: at('2022,'), sonde: at('sonde'), percute: at('percuté'), expres: at('exprès.'),
    res2: at('Résultat', 64), orbite: at('orbite'), n32: at('32'), minutes: at('minutes.'),
    lesD: at('Les', 67.5), spatial: at('spatial.'), oui: at('oui.'), toi: at('toi,'), devier: at('dévier'), envoie: at('Envoie'),
  };

  // éléments récurrents
  const PEAK = V3(0, volH(0, 0), 0);
  const IMPF = { a: V3(-900, 2300, 4700), b: V3(700, 420, 5100) };   // trajectoire de la boule de feu au-dessus de la côte
  const DAPP = V3(-0.25, 0.12, 1).normalize();                           // direction d'arrivée de la sonde
  const ANG0 = 1.0;
  const crestX = (x) => 1 + 0.12 * Math.sin(x * 0.004 + 1.3) + 0.06 * Math.sin(x * 0.013 + 0.4);

  const shots = [
    // 1 — ACCROCHE : un astéroïde géant devant la Terre
    { name: 'accroche', start: 0, noFlash: true,
      update(t, lt, k) { show('EARTH'); const s = V3(1, 0.3, 0.25).normalize(); earthLook({ sun: s, rot: 1.1 + t * 0.02, city: 0.5 }); earthUni.uT.value = t; astUni.uSun.value.copy(s);
        const u = easeIO(clamp(t / T.imagine)); camDir(V3(lerp(-0.45, -0.38, u), 0.22, 1), lerp(R * 4.4, R * 4.0, u), V3(R * 0.15, R * 0.55, 0), 46);
        astSet(camRel(lerp(15, 12.5, u), lerp(-0.9, -0.6, u), lerp(2.9, 2.3, u)), 0.95, V3(0.4 + t * 0.05, t * 0.11, 0.2)); },
      hud(t) { fadeBlack(1 - t / 0.35); } },
    // 2 — PLUS HAUTE QUE L'EVEREST : l'astéroïde à côté du plus haut sommet
    { name: 'everest', start: T.imagine, filter: dipIn(0.35),
      update(t, lt, k) { show('VOL'); volLook('ice'); volUni.uSnowH.value = 330; volUni.uVeg.value = 0.6; ENV.uFogD.value.set(3000, 16000); astUni.uSun.value.copy(ENV.uL.value); astUni.uAmbA.value = 0.12;
        const u = easeIO(k); look(V3(lerp(-3300, -2900, u), lerp(420, 520, u), lerp(5600, 5100, u)), V3(lerp(500, 650, u), 620, 0), 46);
        astSet(V3(1750, 1250 - 40 * u, -600), 500, V3(0.3, 0.6 + t * 0.03, 0.1)); },
      hud(t) { tagP(PEAK.clone().add(V3(0, 40, 0)), 'Everest · 8 849 m', ease((t - T.imagine - 0.5) / 0.4) * 0.92, -90, 28); tagP(V3(1750, 1250 + 520, -600), '10 km', ease((t - T.everest + 0.2) / 0.35) * 0.95, -70, 30, '#ffe1a0'); } },
    // 3 — 72 000 KM/H : on file aux côtés de l'astéroïde, la Terre droit devant
    { name: 'vitesse', start: T.lancee, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); const s = V3(0.6, 0.35, 0.7).normalize(); earthLook({ sun: s, rot: 2.0 + t * 0.02, city: 0.4 }); earthUni.uT.value = t; astUni.uSun.value.copy(s);
        const A0 = V3(-38, 14, 44); const D = A0.clone().negate().normalize(); const A = A0.clone().addScaledVector(D, lt * 0.8);
        const side = new THREE.Vector3().crossVectors(D, V3(0, 1, 0)).normalize(); const up = new THREE.Vector3().crossVectors(side, D).normalize();
        const u = easeIO(k); look(A.clone().addScaledVector(side, lerp(2.4, 2.0, u)).addScaledVector(up, 0.7).addScaledVector(D, lerp(-4.8, -4.0, u)), A.clone().addScaledVector(D, 5), 56);
        astSet(A, 1.15, V3(0.3 + t * 0.4, t * 0.25, 0.1));
        for (let i = 0; i < 160; i++) { const L0 = 44; const along = ((rand(i * 1.3) * L0 - lt * 26) % L0 + L0) % L0 - L0 * 0.4; const ox = (rand(i * 2.1) - 0.5) * 14, oy = (rand(i * 3.7) - 0.5) * 10;
          if (Math.hypot(ox, oy) < 2.2) continue; const p = A.clone().addScaledVector(D, along).addScaledVector(side, ox).addScaledVector(up, oy);
          for (let m = 0; m < 22; m++) E.dot(p.clone().addScaledVector(D, m * 0.13), 0.012, new THREE.Color(0.55, 0.6, 0.7).multiplyScalar(0.3 * (1 - m / 22))); } },
      hud(t) { label(540, 470, `${Math.round(lerp(0, 72000, ease(clamp((t - T.n72 + 0.2) / (T.kmh - T.n72 + 0.3)))) / 100) * 100}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' km/h', ease((t - T.n72 + 0.2) / 0.35) * 0.95, 36, '#ffe1a0'); } },
    // 4 — UNE BOULE DE FEU : vue depuis une côte au crépuscule
    { name: 'boule-feu', start: T.en1, filter: dipIn(0.35),
      update(t, lt, k) { show('CITY', 'SEA'); ENV.uT.value = t; cityLook(0, 'dusk'); water.position.set(cam.position.x, 0, cam.position.z); E.renderer.toneMappingExposure = 0.9;
        const g = smooth(T.en1, T.feu + 0.2, t); const u = Math.pow(clamp(lt / 2.6), 1.3); const H = IMPF.a.clone().lerp(IMPF.b, u); const D = IMPF.b.clone().sub(IMPF.a);
        fireball(H, D, lerp(16, 48, g), t, lerp(0.5, 1.3, g), { len: 70, smoke: 110 });
        L.rim.color.setRGB(1, 0.55, 0.25); L.rim.intensity = 1.6 * g; L.rim.position.copy(H); L.rim.target.position.set(0, 0, 0); L.rim.target.updateMatrixWorld();
        const s = easeIO(k); look(V3(lerp(12, 26, s), 7, lerp(70, 85, s)), V3(lerp(-150, 0, s), lerp(1150, 1000, s), 4400), 52); shake(t, g * 0.25); },
      hud(t) { E.flash(0.18 * smooth(T.feu - 0.2, T.feu + 0.15, t), '255,180,120'); } },
    // 5 — AU CHOC : l'impact vu de l'orbite (éclair, onde de choc)
    { name: 'impact', start: T.au, filter: null, noFlash: true,
      update(t, lt, k) { show('EARTH'); const s = V3(0.3, 0.55, 1).normalize(); const r = smooth(T.au, T.au + 1.4, t);
        earthLook({ sun: s, rot: 0.35, city: 0.2, impK: 1.4 * (1 - smooth(T.au + 0.15, T.au + 1.0, t)) + 0.4, ring: 0.02 + 0.2 * r, ringA: 1 - r * 0.6, dust: 1 });
        const w = impWorld(); const tan = new THREE.Vector3().crossVectors(w, V3(0, 1, 0)).normalize();
        look(w.clone().multiplyScalar(R * lerp(2.3, 2.15, k)).addScaledVector(tan, R * 0.5).add(V3(0, R * 0.35, 0)), w.clone().multiplyScalar(R * 0.95), 44); shake(t, 1.2 * (1 - k));
        const P = w.clone().multiplyScalar(R * 1.002); const fk = 1 - smooth(T.au, T.au + 0.6, t); E.dot(P, 0.12 + 0.3 * fk, new THREE.Color(1, 0.95, 0.85).multiplyScalar(1.5 * fk + 0.3));
        for (let i = 1; i < 5; i++) E.dot(P, 0.25 * i * (1 + fk), new THREE.Color(1, 0.6, 0.3).multiplyScalar(0.12 * fk / i)); },
      hud(t, lt) { E.flash(0.85 * clamp(1 - lt / 0.25), '255,240,220'); } },
    // 6 — UN CRATÈRE DE PLUS DE 150 KM : vue aérienne, bain de roche fondue, colonnes de fumée
    { name: 'cratere', start: T.cratere, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('CRAT'); crLook(); ENV.uFogD.value.set(3500, 12000); E.renderer.toneMappingExposure = 1.0;
        const u = easeIO(k); look(CO.clone().add(V3(lerp(-1900, -1600, u), lerp(2700, 2500, u), lerp(3000, 2700, u))), CO.clone().add(V3(0, -40, -150)), 48);
        plume(80, CO.clone().add(V3(0, -30, 0)), 1300, 1100, t, 1, { w0: 110, um: 0.15, spd: 0.05, fire: 1.4, dark: V3(0.09, 0.08, 0.075), lit: V3(0.42, 0.33, 0.27), wind: V3(0.25, 0, 0.1), alpha: 0.7, size: 1.2 });
        for (let j = 0; j < 4; j++) { const a = j * 1.7 + 0.5; plume(90 + j, CO.clone().add(V3(Math.cos(a) * 330, -20, Math.sin(a) * 330)), 420, 160, t, 1, { w0: 30, um: 0.2, spd: 0.07, fire: 1.0, dark: V3(0.08, 0.07, 0.065), lit: V3(0.38, 0.3, 0.25), wind: V3(0.35, 0, 0.1), alpha: 0.6 }); }
        const g = smooth(T.n150 - 0.3, T.large, t); if (g > 0) { const a = CO.clone().add(V3(-RC, 60, 140)), b = CO.clone().add(V3(RC, 60, 140)); const m0 = a.clone().lerp(b, 0.5 - 0.5 * g), m1 = a.clone().lerp(b, 0.5 + 0.5 * g);
          E.line3(0, [m0, m1], 0xffe1a0, 0.9, 1); [m0, m1].forEach((p, i) => E.line3(1 + i, [p.clone().add(V3(0, -45, 0)), p.clone().add(V3(0, 45, 0))], 0xffe1a0, 0.9 * g, 1)); } },
      hud(t) { tagP(CO.clone().add(V3(0, 60, 140)), '> 150 km', ease((t - T.n150) / 0.35) * 0.95, -60, 34, '#ffe1a0'); } },
    // 7 — UNE VAGUE D'1,5 KM : le mégatsunami arrive vers nous, un cargo pour l'échelle
    { name: 'tsunami', start: T.si, filter: dipIn(0.35),
      update(t, lt, k) { show('WAVE'); waveLook(); ENV.uT.value = t; const g = smooth(T.si, T.demi + 0.3, t); wvUni.uA.value = lerp(70, 150, g); const zf = lerp(-2600, -520, easeIO(k)); wvUni.uZf.value = zf;
        const s = easeIO(k); look(WO.clone().add(V3(lerp(30, 0, s), lerp(9, 7, s), 0)), WO.clone().add(V3(lerp(-60, -20, s), lerp(40, 75, s), -900)), 50); shake(t, 0.15 + 0.4 * g * s);
        SHIP.position.set(-190, Math.sin(t * 0.9) * 0.3, -330); SHIP.rotation.z = Math.sin(t * 0.7) * 0.03;
        for (let j = 0; j < 520; j++) { const x = (rand(j * 1.3) - 0.5) * 5200; const hx = crestX(x); const zc = zf + 60 * Math.sin(x * 0.0021) + 20 + rand(j * 2.1) * 40; const ph = (rand(j * 3.3) + t * 0.25) % 1;
          _v.set(x, wvUni.uA.value * hx * (0.97 + 0.1 * ph) + ph * 30, zc + ph * 40); puff(_v.clone().add(WO), (45 + 60 * rand(j * 4.1)) * (0.7 + g), 0.55 * smooth(0, 0.15, ph) * (1 - ph) * (0.3 + 0.7 * g), _c1.setRGB(0.62, 0.65, 0.68), rand(j)); }
        const hs = wvUni.uA.value * crestX(330); const gg = smooth(T.kilometre ?? T.demi - 0.6, T.demi + 0.2, t); if (gg > 0) { const zc = zf + 60 * Math.sin(330 * 0.0021) - 10; const a = WO.clone().add(V3(330, 0, zc)), b = WO.clone().add(V3(330, hs * gg, zc)); E.line3(0, [a, b], 0xffe1a0, 0.85, 1); E.line3(1, [b.clone().add(V3(-25, 0, 0)), b.clone().add(V3(25, 0, 0))], 0xffe1a0, 0.85, 1); } },
      hud(t) { const zc = wvUni.uZf.value + 60 * Math.sin(330 * 0.0021) - 10; tagP(WO.clone().add(V3(330, wvUni.uA.value * crestX(330), zc)), '≈ 1,5 km', ease((t - T.demi + 0.3) / 0.35) * 0.95, -60, 32, '#ffe1a0'); } },
    // 8 — LES DÉBRIS RETOMBENT : pluie de météores au-dessus d'une forêt, la nuit
    { name: 'meteores', start: T.des, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0, 0, 'night'); const g = smooth(T.des, T.planete, t); setSky({ day: 0, milky: 0.7 * (1 - g * 0.6), warm: 0.9 * g, sun: V3(0.2, 0.05, -1).normalize() }); E.renderer.toneMappingExposure = 1.15;
        const s = easeIO(k); const c = V3(lerp(-1, 1, s), fH(0, 8) + 1.7, 8).add(FO); look(c, V3(lerp(-20, 10, s), lerp(70, 90, s), -120).add(FO), 54);
        const n = Math.floor(20 + 110 * g); for (let i = 0; i < n; i++) { const ph = (rand(i * 1.9) + lt * (0.32 + 0.3 * rand(i * 2.7))) % 1; const S = c.clone().add(V3((rand(i * 3.1) - 0.5) * 1600, 520 + rand(i * 4.3) * 260, -260 - rand(i * 5.9) * 900));
          const D = V3(-0.35 + 0.25 * rand(i * 6.1), -1, 0.1).normalize(); const H = S.clone().addScaledVector(D, ph * 620); const b = smooth(0, 0.08, ph) * (1 - smooth(0.8, 1, ph)); const big = rand(i * 7.7) > 0.88 ? 2.2 : 1;
          E.dot(H, 1.6 * big, new THREE.Color(1, 0.9, 0.7).multiplyScalar(1.2 * b)); E.dot(H, 4.5 * big, new THREE.Color(1, 0.5, 0.2).multiplyScalar(0.08 * b));
          for (let m = 1; m < 16; m++) E.dot(H.clone().addScaledVector(D, -m * 7 * big), (1.3 - m * 0.06) * big, new THREE.Color(1, lerp(0.75, 0.3, m / 16), lerp(0.4, 0.1, m / 16)).multiplyScalar(0.7 * b * (1 - m / 16))); }
        fireball(c.clone().add(V3(lerp(250, -80, k), lerp(420, 210, k), -700)), V3(-0.35, -0.6, 0.05), 6, t, 1.0 * g, { len: 70, smoke: 50 }); },
      hud(t) {} },
    // 9 — LE CIEL S'EMBRASE, INCENDIES PARTOUT : la forêt brûle à l'horizon
    { name: 'incendies', start: T.le1, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; fUni.uDead.value = 0.25; const g = 0.45 + 0.55 * smooth(T.le1 - 0.2, T.incendies + 0.4, t); E.renderer.toneMappingExposure = 1.0; setStars(0);
        setEnv({ L: V3(0.1, 0.25, -1), LC: [lerp(0.4, 1.1, g), lerp(0.18, 0.42, g), lerp(0.1, 0.16, g)], amb: [0.06, 0.04, 0.04], fog: [lerp(0.15, 0.42, g), lerp(0.07, 0.16, g), 0.06], fogD: [60, 900] });
        setSky({ day: lerp(0.15, 0.45, g), warm: 1.6, haze: [lerp(0.3, 0.62, g), lerp(0.1, 0.2, g), 0.06], sun: V3(0.1, 0.02, -1).normalize() }); followSky();
        const s = easeIO(k); const c = V3(lerp(-6, 4, s), fH(0, 14) + lerp(6, 9, s), 14).add(FO); look(c, V3(lerp(-30, 10, s), 30, -420).add(FO), 50);
        const F = [[-260, -380], [-120, -520], [40, -330], [180, -470], [330, -360], [-420, -600], [520, -560], [-20, -760]];
        F.forEach(([x, z], i) => { const on = smooth(T.le1 - 0.3 + i * 0.18, T.le1 + i * 0.18 + 0.6, t); if (on <= 0) return; const b = V3(x, fH(x, z), z).add(FO);
          plume(100 + i, b, 160 + 60 * rand(i), 190, t, on, { w0: 16, um: 0.3, spd: 0.07, fire: 2.2, dark: V3(0.05, 0.04, 0.035), lit: V3(0.32, 0.17, 0.1), wind: V3(0.35, 0, 0.08), alpha: 0.85, size: 1.1 });
          for (let m = 0; m < 110; m++) { const ph = (rand(m * 1.7 + i) + t * (0.8 + rand(m * 2.3))) % 1; const p = b.clone().add(V3((rand(m * 3.1 + i) - 0.5) * 60, ph * (14 + 20 * rand(m * 5.5)), (rand(m * 4.7 + i) - 0.5) * 26));
            E.dot(p, (1.6 - ph) * 1.4 * on, new THREE.Color(1, lerp(0.62, 0.22, ph), lerp(0.2, 0.04, ph)).multiplyScalar(0.9 * (1 - ph))); } });
        for (let m = 0; m < 260; m++) { const ph = (rand(m * 9.1) + t * 0.12) % 1; const p = c.clone().add(V3((rand(m * 1.1) - 0.5) * 160 + ph * 30, -10 + ph * 70, -40 - rand(m * 2.3) * 220)); E.dot(p, 0.12, new THREE.Color(1, 0.5, 0.15).multiplyScalar(0.8 * Math.sin(ph * 3.14))); } },
      hud(t) {} },
    // 10 — LA SUIE CACHE LE SOLEIL, 2 ANS DANS LE NOIR : la Terre s'éteint sous un voile sombre
    { name: 'suie', start: T.ensuite, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('EARTH'); const s = V3(0.9, 0.25, 0.45).normalize(); const v = smooth(T.ensuite + 0.2, T.soleil + 1.2, t); const d2 = smooth(T.dapres, T.ans, t);
        earthLook({ sun: s, rot: 0.6 + t * 0.03, city: 0.05, veil: v, soot: 1, dim: lerp(1, 0.32, v) * lerp(1, 0.6, d2), dust: 0 }); earthUni.uT.value = t * 3;
        const u = easeIO(k); camDir(V3(lerp(-0.35, 0.15, u), lerp(0.3, 0.18, u), 1), lerp(R * 3.6, R * 3.0, u), V3(R * 0.2, 0, 0), 44);
        sunGlow(s.clone().multiplyScalar(700), 700, 1 - v * 0.75); },
      hud(t) { label(540, 470, 'près de 2 ans dans le noir', ease((t - T.ans + 0.4) / 0.35) * 0.9, 32, '#d9d2c8'); } },
    // 11 — LES PLANTES NE POUSSENT PLUS : prairie qui se fane sous un ciel brun, cendres
    { name: 'plantes', start: T.sans, filter: dipIn(0.4),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; const d = smooth(T.sans, T.effondre + 0.5, t); fUni.uDead.value = lerp(0.15, 1, d); E.renderer.toneMappingExposure = 1.05; setStars(0);
        setEnv({ L: V3(0.4, 0.35, -0.75), LC: [0.42, 0.34, 0.27], amb: [0.1, 0.09, 0.085], fog: [0.2, 0.17, 0.14], fogD: [30, 500] }); setSky({ day: 0.38, warm: 0.4, haze: [0.24, 0.2, 0.16] }); followSky();
        const s = easeIO(k); look(V3(GR.x + lerp(-1.2, 0.8, s), fH(0, 4) + lerp(1.25, 1.45, s), 4).add(FO), V3(GR.x - 2, fH(0, -10) - 0.4, -14).add(FO), 46);
        ashFall(t, 700, 14, 0.8, 0.03, _c2.setRGB(0.2, 0.18, 0.17), 0.7, 0.4); },
      hud(t) {} },
    // 12 — 3 ESPÈCES SUR 4 DISPARAISSENT : quatre silhouettes, trois partent en cendres
    { name: 'trois-sur-quatre', start: T.res1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('FOREST'); DINO.visible = true; ENV.uT.value = t; forestDusk(0.9, 0.62); fUni.uDead.value = 0.6; dinoPose(t, { walk: 0, leg: 0.05 });
        DINOS.forEach((d, i) => { if (i < 3) dissolve(d, smooth(T.trois + i * 0.3, T.trois + i * 0.3 + 1.6, t), t); });
        const s = easeIO(k); look(V3(lerp(-3, 2, s), fH(0, 4) + 1.5, 4).add(FO), V3(lerp(1, 3, s), 10, -110).add(FO), 55);
        ashFall(t, 500, 30, 0.7, 0.08, _c2.setRGB(0.18, 0.16, 0.15), 0.55, 0.6); },
      hud(t) { const a = ease((t - T.trois) / 0.35) * 0.95 * (1 - ease((t - T.disp - 0.6) / 0.3)); label(540, 470, '3 espèces sur 4', a, 34, '#ffe1a0'); } },
    // 13 — TOUT ÇA, C'EST DÉJÀ ARRIVÉ : des dinosaures, et la boule de feu dans le ciel
    { name: 'deja-arrive', start: T.etR, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); DINO.visible = true; ENV.uT.value = t; forestDusk(1.1, 1); fUni.uDead.value = 0; dinoPose(t, { walk: 0.25, leg: 0.1 });
        const g = smooth(T.etR, T.arrive + 0.3, t); const H = V3(lerp(420, -120, ease(k)), lerp(520, 260, ease(k)), -1500).add(FO);
        fireball(H, V3(-0.8, -0.45, 0.05), lerp(7, 12, g), t, 1.1, { len: 80, smoke: 80 });
        L.rim.color.setRGB(1, 0.6, 0.3); L.rim.intensity = 1.2 * g; L.rim.position.copy(H); L.rim.target.position.copy(FO); L.rim.target.updateMatrixWorld();
        const s = easeIO(k); look(V3(lerp(6, 3, s), fH(4, -6) + 1.0, -6).add(FO), V3(lerp(0, -4, s), lerp(18, 26, s), -150).add(FO), 54); },
      hud(t) { E.flash(0.22 * flashA(t, T.arrive, 0.4, 1), '255,190,130'); } },
    // 14 — IL Y A 66 MILLIONS D'ANNÉES, AU MEXIQUE : l'impact vu de l'espace
    { name: '66-millions', start: T.il, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); const s = V3(1, 0.4, 0.45).normalize(); const r = smooth(T.il + 0.3, T.mexique + 1.2, t);
        earthLook({ sun: s, rot: 0.35, city: 0, impK: 0.6 * (1 - r) + 0.15, ring: 0.03 + 0.22 * r, ringA: 0.45 * (1 - r * 0.7), dust: 1 });
        const w = impWorld(); const tan = new THREE.Vector3().crossVectors(w, V3(0, 1, 0)).normalize(); const u = easeIO(k);
        look(w.clone().multiplyScalar(R * lerp(3.4, 2.8, u)).addScaledVector(tan, -R * 0.7).add(V3(0, R * 0.25, 0)), w.clone().multiplyScalar(R * 0.75), 44); },
      hud(t) { label(540, 470, 'il y a 66 millions d\'années', ease((t - T.n66 + 0.1) / 0.35) * 0.92, 32, '#ffffff'); tagP(impWorld().multiplyScalar(R), 'Yucatán · Mexique', ease((t - T.mexique + 0.2) / 0.35) * 0.92, -110, 28, '#ffe1a0'); } },
    // 15 — LES DINOSAURES : contre-plongée sur le troupeau, l'éclair de l'impact embrase l'horizon
    { name: 'dinosaures', start: T.cest, filter: dipIn(0.35),
      update(t, lt, k) { show('FOREST'); DINO.visible = true; ENV.uT.value = t; const f = smooth(T.dinos1 - 0.25, T.dinos1 + 0.15, t) * (1 - 0.6 * smooth(T.dinos1 + 0.3, T.enfin, t));
        forestDusk(1.1 + 1.5 * f, 1 + 0.5 * f); fUni.uDead.value = 0; dinoPose(t, { walk: 0.15, leg: 0.09 });
        const H = V3(lerp(-200, -480, ease(clamp((t - T.cest) / (T.dinos1 - T.cest)))), lerp(320, 30, ease(clamp((t - T.cest) / (T.dinos1 - T.cest)))), -2200).add(FO);
        if (t < T.dinos1) fireball(H, V3(-0.6, -0.75, 0), 14, t, 1.2, { len: 70, smoke: 70 });
        if (f > 0) { E.dot(V3(-480, 0, -2300).add(FO), 300 * f, new THREE.Color(1, 0.75, 0.45).multiplyScalar(0.25 * f)); E.dot(V3(-480, 0, -2300).add(FO), 90 * f, new THREE.Color(1, 0.95, 0.85).multiplyScalar(0.9 * f)); }
        const s = easeIO(k); look(V3(lerp(0, -4, s), fH(-2, -48) + 0.9, -48).add(FO), V3(lerp(-6, -10, s), lerp(9, 11, s), -118).add(FO), 50); shake(t, 1.4 * smooth(T.dinos1, T.dinos1 + 0.2, t) * (1 - smooth(T.dinos1 + 0.3, T.dinos1 + 1.2, t))); },
      hud(t) { E.flash(0.55 * flashA(t, T.dinos1, 0.5, 1), '255,230,200'); } },
    // 16 — LES OISEAUX SONT DES DINOSAURES QUI ONT SURVÉCU : vol d'oiseaux au lever du soleil, au-dessus de la mer
    { name: 'oiseaux', start: T.enfin, filter: zoomIn(0.35, 14),
      update(t, lt, k) { show('SEA'); ENV.uT.value = t; setStars(0); water.position.set(cam.position.x, 0, cam.position.z);
        setEnv({ L: V3(0.12, 0.08, -1), LC: [1.4, 0.85, 0.5], amb: [0.14, 0.15, 0.22], fog: [0.48, 0.34, 0.3], fogD: [400, 2600] }); setSky({ day: 0.7, warm: 1.3, haze: [0.62, 0.4, 0.32] });
        waterMat.uniforms.uTop.value.setRGB(0.08, 0.1, 0.18); waterMat.uniforms.uHor.value.setRGB(0.42, 0.3, 0.26); waterMat.uniforms.uSharp.value = 220; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uGlit.value = 0.45; E.renderer.toneMappingExposure = 0.55;
        const s = easeIO(k); look(V3(lerp(0, 4, s), lerp(3, 3.6, s), 0), V3(lerp(-4, 4, s), lerp(9, 11, s), -60), 48);
        birdsAt(V3(-30, 10, -52), V3(1, 0.06, -0.15), lt, 1.15, 8.5); },
      hud(t) {} },
    // 17 — ON SURVEILLE LE CIEL : observatoire en montagne sous la Voie lactée
    { name: 'observatoire', start: T.etA, filter: dipIn(0.4),
      update(t, lt, k) { show('OBS'); obsLook(); OBS.userData.dome.rotation.y = 0.6 + lt * 0.08; starGrp.rotation.y = t * 0.004;
        const u = easeIO(k); look(OO.clone().add(V3(lerp(78, 66, u), lerp(2.5, 3.2, u), lerp(118, 104, u))), OO.clone().add(V3(-4, lerp(6, 8, u), 0)), 50);
        E.dot(OO.clone().add(V3(-14, 1.3, 8.7)), 0.5, new THREE.Color(1, 0.6, 0.3).multiplyScalar(0.5)); E.dot(OO.clone().add(V3(-14, 1.3, 8.7)), 1.6, new THREE.Color(1, 0.5, 0.25).multiplyScalar(0.06)); },
      hud(t) {} },
    // 18 — PLUS DE 9 GÉANTS SUR 10 REPÉRÉS : orbites des astéroïdes proches de la Terre autour du Soleil
    { name: 'orbites', start: T.plus, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SOL'); solLook(); const th = 0.9 + t * 0.06; const ep = V3(Math.cos(th) * 100, 0, Math.sin(th) * 100); solEarth.position.copy(ep); earthUni.uSun.value.copy(ep.clone().negate().normalize()); earthUni.uDim.value = 1; earthUni.uVeil.value = 0; earthUni.uImpK.value = 0; earthUni.uDust.value = 0; earthUni.uRingA.value = 0; earthUni.uCity.value = 0;
        E.dot(SOO, 6, new THREE.Color(1, 0.97, 0.9).multiplyScalar(1.6)); for (let i = 1; i <= 6; i++) E.dot(SOO, 6 + i * 6, new THREE.Color(1, 0.75, 0.45).multiplyScalar(0.06 / i));
        const u = easeIO(k); look(SOO.clone().add(V3(lerp(-260, -120, u), lerp(560, 500, u), lerp(760, 700, u))), SOO.clone().add(V3(20, -60, 0)), 44);
        E.line3(35, EORB, 0x6fd0ff, 0.85, 1);
        const app = smooth(T.plus - 0.1, T.reperes - 0.4, t);
        ORB.forEach((o, i) => { const seenK = o.seen ? smooth(T.reperes - 1.6 + i * 0.04, T.reperes - 1.2 + i * 0.04, t) : 0; const col = new THREE.Color(0x56627a).lerp(new THREE.Color(0xb8e2ff), seenK);
          E.line3(i, ORBP[i], col, 0.28 + 0.3 * seenK, clamp(app * 1.3 - i * 0.008));
          const p = orbPt(o, o.ph * 6.283 + t * 0.12 * Math.pow(140 / o.a, 1.5)).add(SOO); E.dot(p, 1.3, new THREE.Color(0.85, 0.85, 0.8).multiplyScalar(0.6 + 0.6 * seenK));
          if (seenK > 0.01) E.ring(i, p, 4.5, 0xb8e2ff, 0.6 * seenK, cam.position.clone().sub(p).normalize()); }); },
      hud(t) { label(540, 470, '+ de 9 sur 10 repérés', ease((t - T.reperes + 0.5) / 0.35) * 0.92, 32, '#bfe4ff'); } },
    // 19 — 2022 : LA SONDE PERCUTE UN ASTÉROÏDE, EXPRÈS
    { name: 'dart', start: T.mieux, filter: dipIn(0.35),
      update(t, lt, k) { show('DART'); dartLook(); const Pd = dimoPos(ANG0 + (t - T.mieux) * 0.01); placeDimo(Pd, 0.4 + t * 0.05);
        const ti = T.percute; const u = clamp((t - T.mieux) / (ti - T.mieux)); const side = new THREE.Vector3().crossVectors(DAPP, V3(0, 1, 0)).normalize();
        const Pimp = Pd.clone().addScaledVector(DAPP, 8.3);
        if (t < ti) { const P = Pd.clone().addScaledVector(DAPP, lerp(300, 8.3, Math.pow(u, 1.15))); PROBE.visible = true; PROBE.position.copy(P).sub(DO); PROBE.lookAt(Pd); PROBE.rotateY(Math.PI); PROBE.rotateZ(0.55);
          look(P.clone().addScaledVector(DAPP, 5.4).addScaledVector(side, 0.6).add(V3(0, -0.95, 0)), Pd.clone().addScaledVector(side, -1), 46); }
        else { PROBE.visible = false; const b = ease((t - ti) / 1.6); look(Pimp.clone().addScaledVector(DAPP, lerp(5.4, 70, b)).addScaledVector(side, lerp(0.6, 26, b)).add(V3(0, lerp(-0.95, 14, b), 0)), Pd.clone().addScaledVector(side, lerp(-2, 4, b)), 44);
          const tau = t - ti; const fk = Math.exp(-tau * 6); E.dot(Pimp, 0.4 + 1.6 * fk, new THREE.Color(1, 0.95, 0.85).multiplyScalar(1.6 * fk + 0.05)); for (let i = 1; i < 6; i++) E.dot(Pimp, (0.4 + 1.6 * fk) * (1 + i * 0.8), new THREE.Color(1, 0.8, 0.6).multiplyScalar(0.08 * fk / i));
          const n0 = DAPP.clone(); const a1 = new THREE.Vector3().crossVectors(n0, V3(0, 1, 0)).normalize(), a2 = new THREE.Vector3().crossVectors(n0, a1).normalize();
          for (let j = 0; j < 1500; j++) { const th = Math.acos(lerp(Math.cos(0.75), Math.cos(0.35), rand(j * 1.3))), ph = rand(j * 2.7) * 6.283; const dir = n0.clone().multiplyScalar(Math.cos(th)).addScaledVector(a1, Math.sin(th) * Math.cos(ph)).addScaledVector(a2, Math.sin(th) * Math.sin(ph));
            const v = 4 + 34 * Math.pow(rand(j * 3.9), 1.6); const dist = v * (1 - Math.exp(-tau * 1.2)) / 1.2; const p = Pimp.clone().addScaledVector(dir, dist);
            if (j % 3 === 0) puff(p, 0.5 + dist * 0.045 + 0.7 * rand(j), 0.26 * Math.exp(-tau * 0.4) * smooth(0, 0.05, tau), _c1.setRGB(0.46, 0.43, 0.39), rand(j)); else E.dot(p, 0.03 + 0.07 * rand(j * 5.1), new THREE.Color(0.95, 0.9, 0.8).multiplyScalar(0.55 * Math.exp(-tau * 0.5))); } } },
      hud(t) { label(540, 470, '2022 · mission DART', ease((t - T.n2022 + 0.1) / 0.35) * 0.9 * (1 - ease((t - T.percute + 0.6) / 0.3)), 30, '#ffffff'); E.flash(0.45 * flashA(t, T.percute, 0.3, 1), '255,245,230'); } },
    // 20 — SON ORBITE A RACCOURCI DE 32 MINUTES : Didymos, l'ancienne et la nouvelle orbite de Dimorphos
    { name: 'orbite-32', start: T.res2, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('DART'); dartLook(); PROBE.visible = false; const ang = ANG0 + 0.5 + lt * 0.42; const rr = 112; const Pd = dimoPos(ang, rr); placeDimo(Pd, t * 0.1);
        DIDY.rotation.set(0.2, t * 0.08, 0);
        const old = [], neu = []; for (let i = 0; i <= 200; i++) { old.push(dimoPos(i / 200 * 6.2832, ORBR)); neu.push(dimoPos(i / 200 * 6.2832, rr)); }
        const g = smooth(T.orbite - 0.2, T.n32 + 0.2, t); E.line3(0, old, 0xbfc8d6, 0.4, 1); E.line3(1, neu, 0xffd23f, 0.85 * g, g);
        const away = DSUN.clone().negate(); for (let j = 0; j < 500; j++) { const tr = rand(j * 1.7); const p = Pd.clone().addScaledVector(away, 6 + tr * 120).add(V3((rand(j * 2.3) - 0.5) * (2 + tr * 22), (rand(j * 3.1) - 0.5) * (2 + tr * 14), (rand(j * 4.7) - 0.5) * (2 + tr * 22)));
          E.dot(p, 0.35 + 0.5 * rand(j), new THREE.Color(0.75, 0.7, 0.62).multiplyScalar(0.22 * (1 - tr))); }
        const u = easeIO(k); look(DO.clone().add(V3(lerp(-170, -120, u), lerp(400, 360, u), lerp(640, 600, u))), DO.clone().add(V3(10, -10, 10)), 44); },
      hud(t) { label(540, 440, 'avant : 11 h 55', ease((t - T.res2 - 0.2) / 0.35) * 0.85, 30, '#cfd6e0'); label(540, 500, 'après : 11 h 23  (− 32 min)', ease((t - T.n32 + 0.1) / 0.35) * 0.95, 30, '#ffe1a0'); } },
    // 21 — LES DINOSAURES N'AVAIENT PAS DE PROGRAMME SPATIAL. NOUS, OUI. ET TOI ? : lever de Soleil sur la Terre, un astéroïde approche
    { name: 'terre-lever', start: T.lesD, filter: dipIn(0.35),
      update(t, lt, k) { show('EARTH'); const s = V3(-0.04, 0.1, -1).normalize(); earthLook({ sun: s, rot: 2.4 + t * 0.01, city: 0.0 }); earthUni.uT.value = t; astUni.uSun.value.copy(s); astUni.uAmbA.value = 0.03;
        const u = easeIO(k); const tg = V3(0, R * 0.98, 0); look(V3(lerp(-1.6, 0.8, u), R * 1.07, R * 1.95), tg.clone().add(V3(0, 0.3, -R)), 42);
        sunGlow(s.clone().multiplyScalar(600), 600, 1.0 * smooth(T.lesD, T.lesD + 1.6, t) + 0.15);
        const a = smooth(T.toi - 0.4, T.toi + 0.2, t); if (a > 0) { const v = clamp((t - T.toi) / (T.envoie - T.toi)); astUni.uAmbA.value = 0.14; astSet(camRel(lerp(42, 22, v), lerp(3.2, 2.2, v), lerp(4.8, 3.6, v)), 1.1, V3(0.3 + t * 0.1, t * 0.15, 0)); } },
      hud(t) {} },
    // 22 — FIN : troupeau paisible au coucher du soleil, des oiseaux passent (boucle avec l'accroche)
    { name: 'fin', start: T.envoie, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('FOREST'); DINO.visible = true; ENV.uT.value = t; forestDusk(1.0, 1); fUni.uDead.value = 0; dinoPose(t, { walk: 0.3, leg: 0.1 });
        BIRDS.position.set(0, 0, 0); birdsAt(V3(-80, 36, -90).add(FO), V3(1, 0.08, 0.12), lt, 2.4, 10);
        const s = easeIO(k); look(V3(lerp(1, -2, s), fH(0, 4) + lerp(1.5, 2.2, s), lerp(2, 6, s)).add(FO), V3(lerp(3, 1, s), lerp(10, 13, s), -110).add(FO), 55); },
      hud(t) { fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.35; E.bloom.radius = 0.5; scene.fog = null; smReset();
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); L.rim.intensity = 0; scene.background.setRGB(0, 0, 0); starGrp.quaternion.identity();
    volUni.uCrat.value = 0; volUni.uLava.value = 0; seaUni.uSnow.value = 0; fUni.uWind.value = 0; fUni.uDead.value = 0; fUni.uSnow.value = 0;
    AST.visible = false; BIRDS.visible = false; DINO.visible = false; astUni.uAmbA.value = 0.025; DIDY.rotation.set(0.2, 0.3, 0);
    u(t, lt, k); if (water.visible) water.position.set(cam.position.x, water.position.y, cam.position.z); followSky(); smFlush(); }; });
  const sfx = [
    { t: 0.1, type: 'rise' }, { t: T.everest, type: 'pop' }, { t: T.n72, type: 'rise' }, { t: T.boule, type: 'boom' }, { t: T.choc, type: 'boom' },
    { t: T.n150, type: 'pop' }, { t: T.demi, type: 'boom' }, { t: T.embrase, type: 'boom' }, { t: T.ans, type: 'pop' }, { t: T.disp, type: 'boom' },
    { t: T.rebond - 0.6, type: 'rise' }, { t: T.dinos1, type: 'boom' }, { t: T.survecu, type: 'ding' }, { t: T.reperes, type: 'pop' }, { t: T.percute, type: 'boom' },
    { t: T.n32, type: 'ding' }, { t: T.oui, type: 'ding' },
  ];
  return { shots, sfx };
}
