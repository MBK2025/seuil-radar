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
  { const b = blds.find(b => Math.hypot(b.x - HERO.x, b.z - HERO.z) < 15); if (b) { b.h = 152; b.w = 22; b.d = 22; b.x = HERO.x; b.z = HERO.z; b.y = cityH(b.x, b.z); } else blds.push({ x: HERO.x, z: HERO.z, w: 22, d: 22, h: 152, y: cityH(HERO.x, HERO.z) }); }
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
    uImpP: { value: V3(0, 0, 1) }, uImpK: { value: 0 }, uRing: { value: 0 }, uRingA: { value: 0 }, uDust: { value: 0 }, uBO: { value: -1 }, uAurE: { value: 0 }, uDry: { value: 0 } };
  const earthMat = new THREE.ShaderMaterial({ uniforms: earthUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uCity; uniform float uDim; uniform float uVeil; uniform float uSoot; uniform float uT; uniform float uAmbE;
      uniform vec3 uImpP; uniform float uImpK; uniform float uRing; uniform float uRingA; uniform float uDust; uniform float uBO; uniform float uAurE; uniform float uDry; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP);
        float h = fbm(p * 2.1 + vec3(3.1, 1.7, 0.4) + (fbm(p * 4.0 + 2.0) - 0.5) * 0.9); float det = fbm(p * 11.0); float lat = abs(p.y);
        float ant = smoothstep(-0.70, -0.80, p.y + (det - 0.5) * 0.12); h = mix(h, max(h, 0.6), ant);
        float land = smoothstep(0.52, 0.55, h + det * 0.03); float shallow = smoothstep(0.38, 0.53, h);
        vec3 ocean = mix(vec3(0.003, 0.014, 0.045), vec3(0.008, 0.05, 0.10), shallow);
        vec3 green = mix(vec3(0.03, 0.08, 0.02), vec3(0.07, 0.11, 0.035), det); vec3 desert = mix(vec3(0.36, 0.25, 0.13), vec3(0.50, 0.38, 0.22), det);
        float dry = smoothstep(0.48, 0.66, fbm(p * 2.6 + 7.0)) * (1.0 - smoothstep(0.35, 0.6, lat));
        vec3 lc = mix(green, desert, clamp(dry + uDry * 0.65, 0.0, 1.0)); lc = mix(lc, vec3(0.16, 0.14, 0.11), smoothstep(0.62, 0.74, h + det * 0.1));
        float ice = max(ant, (1.0 - land) * smoothstep(0.93, 0.96, p.y + (det - 0.5) * 0.08)); ice = max(ice, land * smoothstep(0.86, 0.9, p.y));
        float depth = 1.0 - shallow; float rdg = exp(-pow((fbm(p * 3.0 + 11.0) - 0.5) / 0.035, 2.0)); float trn = exp(-pow((fbm(p * 2.2 + 21.0) - 0.42) / 0.012, 2.0));
        vec3 floorc = mix(vec3(0.46, 0.39, 0.29), vec3(0.22, 0.18, 0.15), depth) * (0.78 + 0.4 * det);
        floorc = mix(floorc, vec3(0.32, 0.26, 0.20), rdg * 0.7 * depth); floorc *= 1.0 - trn * 0.55 * depth;
        floorc = mix(floorc, vec3(0.72, 0.70, 0.64), smoothstep(0.6, 0.75, fbm(p * 6.0 + 3.0)) * 0.35 * (1.0 - depth));
        float dryk = clamp(uDry * 2.2 - depth * 0.7 - (fbm(p * 5.0) - 0.5) * 0.5, 0.0, 1.0);
        ocean = mix(ocean, floorc, dryk); ice *= 1.0 - smoothstep(0.0, 0.5, uDry) * (1.0 - land);
        vec3 col = mix(ocean, lc, land); col = mix(col, vec3(0.60, 0.64, 0.70) * (0.92 + 0.1 * det), ice);
        vec3 N = normalize(vN); vec3 Nb = bumpN(vW, N, (land + (1.0 - land) * dryk * 0.8) * (h + det * 0.4 + rdg * 0.15 * dryk), 0.35);
        vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(Nb, L), ndl0 = dot(N, L);
        float diff = clamp(ndl, 0.0, 1.0) * smoothstep(-0.08, 0.12, ndl0);
        vec3 c = col * diff * 2.2 * uDim + col * uAmbE;
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 260.0) * (1.0 - land) * (1.0 - ice) * (1.0 - dryk);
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
  const cloudMat = new THREE.ShaderMaterial({ uniforms: { uSun: earthUni.uSun, uT: earthUni.uT, uDim: earthUni.uDim, uVeil: earthUni.uVeil, uDry: earthUni.uDry }, vertexShader: VS, transparent: true, depthWrite: false,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uT; uniform float uDim; uniform float uVeil; uniform float uDry; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 q = p * 3.2 + vec3(uT * 0.01, 0.0, 0.0);
        float w = fbm(q + fbm(q * 1.5) * 1.4); float a = smoothstep(0.52, 0.76, w) * (0.75 + 0.25 * fbm(p * 20.0)); a *= 1.0 - smoothstep(0.7, 0.9, abs(p.y)) * 0.85; a *= 1.0 - 0.8 * uDry;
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
    earthUni.uImpP.value.copy(IMP); earthUni.uImpK.value = o.impK ?? 0; earthUni.uRing.value = o.ring ?? 0; earthUni.uRingA.value = o.ringA ?? 0; earthUni.uDust.value = o.dust ?? 0; earthUni.uBO.value = o.bo ?? -1; earthUni.uAurE.value = o.aurE ?? 0; earthUni.uDry.value = o.dry ?? 0;
    spin.rotation.set(0.35, o.rot ?? 0, 0); EARTH.updateMatrixWorld(true); };
  const impWorld = () => IMP.clone().applyQuaternion(spin.quaternion).applyQuaternion(EARTH.quaternion).normalize();
  const sunGlow = (p, d, k = 1) => { E.dot(p, d * 0.008, new THREE.Color(1, 0.96, 0.9).multiplyScalar(1.4 * k)); for (let i = 1; i <= 16; i++) E.dot(p, d * 0.008 * (1 + i * 0.28), new THREE.Color(1, 0.8, 0.55).multiplyScalar(0.022 * k * Math.exp(-i * 0.12))); return p; };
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
  const uwLook = () => { E.renderer.toneMappingExposure = 1.05; setEnv({ L: V3(0.2, 1, -0.4), LC: [0.55, 0.85, 0.85], amb: [0.05, 0.16, 0.2], fog: [0.02, 0.11, 0.16], fogD: [3, 38] }); setStars(0); followSky(); };
  // ======================= helpers =======================
  [L.key, L.rim].forEach(l => { if (!l.target.parent) scene.add(l.target); });
  const tagP = (v, s, a = 1, dy = -70, size = 28, col = '#ffffff') => { const [x, y, z] = E.proj(v); if (z > 1) return; label(clamp(x, 190, 890), y + dy, s, a, size, col); };
  const camRel = (d, x, y) => { cam.updateMatrixWorld(); return V3(x, y, -d).applyMatrix4(cam.matrixWorld); };
  const flashA = (t, t0, d = 0.35, a = 0.6) => (t >= t0 && t < t0 + d) ? a * (1 - (t - t0) / d) : 0;
  const slideIn = (d = 0.35) => (t, lt) => lt < d ? `blur(${((d - lt) / d * 6).toFixed(1)}px) brightness(${(0.6 + 0.4 * lt / d).toFixed(2)})` : null;


  // =====================================================================================
  // ÉPISODE 012 – Et si tous les océans disparaissaient ? (nouveaux décors)
  // =====================================================================================
  const VOR = `
    vec2 vor(vec2 q){ vec2 i = floor(q), f = fract(q); float m1 = 8.0, m2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)); vec2 o = vec2(hash(vec3(i + g, 1.0)), hash(vec3(i + g, 2.0)));
        float d = length(g + o - f); if (d < m1){ m2 = m1; m1 = d; } else if (d < m2) m2 = d; }
      return vec2(m1, m2 - m1); }`;
  // ---------- fond marin asséché : sédiments, argile, croûtes de sel, fentes de dessiccation ----------
  const seabedMat = (o = {}) => new THREE.ShaderMaterial({ uniforms: { ...ENV, uO: { value: o.O ?? V3(0, 0, 0) }, uWet: { value: 0 }, uSalt: { value: o.salt ?? 0.3 }, uSaltY: { value: o.saltY ?? 1e9 }, uCrack: { value: o.crack ?? 1 }, uSc: { value: o.sc ?? 1 } }, vertexShader: VS,
    fragmentShader: NOISE + VOR + ENVG + `uniform vec3 uO; uniform float uWet; uniform float uSalt; uniform float uCrack; uniform float uSc; uniform float uSaltY;
      void main(){ vec3 w = (vW - uO) * uSc; vec3 N = normalize(vN); float y = w.y / uSc; float dist = length(cameraPosition - vW) * uSc;
        float big = fbm(w * 0.004); float det = fbm(w * 0.05); float fine = noise(w * 0.6); float str = fbm(vec3(w.x * 0.01, w.y * 0.25, w.z * 0.01));
        float dep = clamp(-y / 370.0, 0.0, 1.0);
        vec3 sand = mix(vec3(0.50, 0.42, 0.30), vec3(0.62, 0.53, 0.39), det);
        vec3 mud = mix(vec3(0.30, 0.27, 0.23), vec3(0.42, 0.37, 0.30), det);
        vec3 clay = mix(vec3(0.26, 0.17, 0.12), vec3(0.38, 0.26, 0.18), det);
        vec3 col = mix(sand, mud, smoothstep(0.02, 0.15, dep)); col = mix(col, clay, smoothstep(0.55, 0.95, dep));
        col *= 0.8 + 0.35 * big + 0.15 * fine;
        float slope = 1.0 - N.y;
        vec3 rock = mix(vec3(0.09, 0.085, 0.08), vec3(0.24, 0.22, 0.20), det) * (0.75 + 0.5 * str);
        col = mix(col, rock, smoothstep(0.25, 0.5, slope + (det - 0.5) * 0.2));
        // fentes de dessiccation (deux échelles)
        vec2 v1 = vor(w.xz * 0.06 + vec2(fbm(w * 0.03), fbm(w * 0.03 + 5.0)) * 1.2); vec2 v2 = vor(w.xz * 0.45 + 3.0);
        float cr = (smoothstep(0.06, 0.0, v1.y) * 0.8 + 0.0 * v2.y) * uCrack * (1.0 - smoothstep(0.2, 0.4, slope));
        col *= 1.0 - cr * (0.25 + 0.2 * fine);
        // croûte de sel blanche dans les creux
        float salt = smoothstep(0.55, 0.75, fbm(w * 0.012 + 4.0) + uSalt * 0.6 - 0.3) * (1.0 - smoothstep(0.15, 0.3, slope)) * smoothstep(uSaltY + 8.0, uSaltY - 8.0, y);
        vec3 saltc = vec3(0.80, 0.78, 0.74) * (0.85 + 0.2 * fine) * (1.0 - cr * 0.4);
        col = mix(col, saltc, salt * uSalt);
        col = mix(col, col * 0.5, uWet); col *= mix(1.0, 0.5, smoothstep(-650.0, -1100.0, y));
        vec3 Nb = bumpN(vW, N, det * 1.4 + fine * 0.25 + str * 0.5 - cr * 0.6 + salt * 0.2, 0.6);
        float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 0.9 + uLC * ndl);
        vec3 V = normalize(cameraPosition - vW); c += uLC * pow(max(dot(reflect(-V, Nb), uL), 0.0), 80.0) * (0.6 * uWet + 0.04 * salt * uSalt);
        gl_FragColor = vec4(fogit(c), 1.0); }` });

  // ======================= SB : côte et fond marin (1 u = 10 m) =======================
  const SB = new THREE.Group(); scene.add(SB); SB.position.set(60000, 0, 0); const SBO = SB.position;
  const sbD = (x, z) => 200 - z + (f2(x / 300, z / 300) - 0.5) * 160;
  const sbH = (x, z) => { const d = sbD(x, z); let h;
    if (d < 0) h = 9 + 22 * f2(x / 150 + 3, z / 150) - d * 0.04;
    else if (d < 30) h = 9 * (1 - d / 30) - 3 * d / 30;
    else if (d < 300) h = -3 - (d - 30) * 0.08;
    else h = -24.6 - 345 * smooth(300, 1150, d);
    h += (d > 300 ? 1 : 0.35) * (7 * (f2(x / 90, z / 90) - 0.5) + 2.2 * (f2(x / 22, z / 22) - 0.5));
    h += 150 * Math.pow(Math.max(0, f2(x / 520 + 7, z / 520 + 2) - 0.55) * 2.3, 2) * smooth(900, 1400, d);
    const cy = Math.sin(x / 230 + f2(x / 400, z / 400) * 2); h -= 45 * Math.exp(-cy * cy * 25) * smooth(250, 500, d) * (1 - smooth(1000, 1300, d));
    return h; };
  const sbMat = seabedMat({ O: SBO, salt: 0.35 });
  SB.add(new THREE.Mesh(heightGeo(6000, 6000, 480, 480, 0, -1800, sbH), sbMat));
  // rochers épars sur le plateau
  { const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.45 * (f2(v.x * 2 + 1, v.y * 2 + v.z) - 0.5); p.setXYZ(i, v.x * k, v.y * k * 0.6, v.z * k); } g.computeVertexNormals();
    const rk = new THREE.InstancedMesh(g, rockMat(10), 900); for (let i = 0; i < 900; i++) { const x = (rand(i * 1.3) - 0.5) * 1400, z = 180 - rand(i * 2.7) * 900; const s = 0.3 + Math.pow(rand(i * 3.9), 3) * 4; EU.set(rand(i), rand(i * 2) * 6, rand(i * 3)); Q.setFromEuler(EU); M.compose(V3(x, sbH(x, z) + s * 0.15, z), Q, V3(s, s, s)); rk.setMatrixAt(i, M); } SB.add(rk); }
  const sbLook = (mode = 'gold') => { E.renderer.toneMappingExposure = 1.0; setStars(0); sbMat.uniforms.uWet.value = 0;
    if (mode === 'gold') { setEnv({ L: V3(-0.55, 0.22, -0.8), LC: [1.6, 1.05, 0.65], amb: [0.22, 0.22, 0.28], fog: [0.62, 0.52, 0.45], fogD: [300, 3200] }); setSky({ day: 0.9, warm: 1.0, haze: [0.85, 0.66, 0.52], top: [0.12, 0.22, 0.45] }); }
    else if (mode === 'dusk') { setEnv({ L: V3(0.7, 0.16, -0.7), LC: [1.5, 0.8, 0.45], amb: [0.13, 0.13, 0.19], fog: [0.36, 0.28, 0.27], fogD: [500, 4200] }); setSky({ day: 0.55, warm: 1.3, haze: [0.6, 0.38, 0.28], top: [0.05, 0.08, 0.2] }); }
    else if (mode === 'dust') { setEnv({ L: V3(-0.4, 0.3, -0.85), LC: [1.25, 0.85, 0.5], amb: [0.25, 0.2, 0.16], fog: [0.56, 0.42, 0.30], fogD: [80, 1800] }); setSky({ day: 1, warm: 0.6, haze: [0.7, 0.52, 0.36], top: [0.42, 0.34, 0.27] }); }
    else { setEnv({ L: V3(0.7, 0.35, -0.5), LC: [1.5, 1.3, 1.05], amb: [0.24, 0.26, 0.32], fog: [0.6, 0.56, 0.52], fogD: [800, 6000] }); setSky({ day: 1, warm: 0.15, haze: [0.75, 0.70, 0.64], top: [0.22, 0.32, 0.5] }); }
    followSky(); };

  // ======================= RIDGE : la dorsale océanique (1 u = 10 m) =======================
  const RG = new THREE.Group(); scene.add(RG); RG.position.set(60000, 0, 60000); const RGO = RG.position;
  const rgH = (x, z) => { const seg = Math.floor((z + 4000) / 900); const xs = x - 160 * Math.sin(seg * 2.3) ;
    const a = Math.exp(-Math.pow(xs / 420, 2)); const rift = Math.exp(-Math.pow(xs / 45, 2));
    return -380 + 250 * a * (0.75 + 0.4 * f2(x / 300, z / 300)) + 150 * (ridge(xs / 140 + 3, z / 140) - 0.5) * Math.exp(-Math.pow(xs / 520, 2)) - 110 * rift * a
      + 25 * (f2(x / 60, z / 60) - 0.5) + 60 * (ridge(x / 300, z / 300) - 0.5) * (1 - a); };
  const rgMat = seabedMat({ O: RGO, salt: 0.15 });
  RG.add(new THREE.Mesh(heightGeo(5000, 9000, 420, 700, 0, -3500, rgH), rgMat));
  const rgLook = () => { E.renderer.toneMappingExposure = 1.0; setStars(0); setEnv({ L: V3(0.75, 0.35, -0.4), LC: [1.5, 1.2, 0.9], amb: [0.26, 0.25, 0.28], fog: [0.6, 0.55, 0.5], fogD: [1200, 9000] });
    setSky({ day: 1, warm: 0.35, haze: [0.8, 0.68, 0.56], top: [0.25, 0.33, 0.5] }); followSky(); };

  // ======================= TR : fosse des Mariannes + Everest (1 u = 10 m) =======================
  const TR = new THREE.Group(); scene.add(TR); TR.position.set(-60000, 0, 0); const TRO = TR.position;
  const trZ = x => 160 * Math.sin(x / 900);
  const trH = (x, z) => { const zz = z - trZ(x); const v = Math.exp(-Math.pow(zz / 620, 2));
    return -580 - 515 * Math.pow(v, 1.2) + 70 * (ridge(x / 260, z / 260) - 0.5) * (0.4 + v) + 18 * (f2(x / 50, z / 50) - 0.5) + 60 * (f2(x / 700 + 4, z / 700) - 0.5) * (1 - v); };
  const trMat = seabedMat({ O: TRO, salt: 0.1, crack: 0.6 });
  TR.add(new THREE.Mesh(heightGeo(9000, 9000, 520, 520, 0, 0, trH), trMat));
  // l'Everest : montagne détaillée (885 u = 8 849 m)
  const EV = new THREE.Group(); TR.add(EV);
  const evMat = rockMat(10);
  { const g = new THREE.PlaneGeometry(1500, 1500, 260, 260); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const r = Math.hypot(x - 40 * Math.sin(z / 90), z * 1.2) / 520;
      const base = Math.max(0, 1 - r); const pk = Math.pow(base, 1.35) * 860; const rd = (ridge(x / 110 + 7, z / 110) - 0.55) * 260 * Math.pow(base, 0.7) * (1 - base * 0.5);
      const sub = 0.5 * Math.max(0, 1 - Math.hypot(x + 160, z - 60) / 260); p.setY(i, pk + rd + 160 * Math.pow(sub, 1.3) + 25 * (f2(x / 30, z / 30) - 0.5) * base - 320 * Math.max(0, r - 0.92)); }
    g.computeVertexNormals(); EV.add(new THREE.Mesh(g, evMat)); }
  // niveau de l'ancienne mer : surface fantôme
  const ghostMat = new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 }, uT: ENV.uT }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform float uA; uniform float uT; varying vec3 vW; void main(){ float n = fbm(vec3(vW.xz * 0.004, uT * 0.1)); float d = length(cameraPosition - vW);
      float grid = smoothstep(0.96, 1.0, abs(sin(vW.x * 0.01))) + smoothstep(0.96, 1.0, abs(sin(vW.z * 0.01)));
      gl_FragColor = vec4(vec3(0.25, 0.55, 0.75) * (0.7 + 0.5 * n) + grid * 0.12, uA * (0.22 + 0.1 * n) * smoothstep(9000.0, 2000.0, d)); }` });
  const GHOST = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), ghostMat); TR.add(GHOST);
  const trLook = (mode = 'day') => { E.renderer.toneMappingExposure = 1.0; setStars(0);
    if (mode === 'deep') { setEnv({ L: V3(0.3, 0.8, -0.5), LC: [0.9, 0.75, 0.6], amb: [0.10, 0.10, 0.12], fog: [0.10, 0.09, 0.09], fogD: [200, 2600] }); setSky({ day: 0.7, warm: 0.6, haze: [0.5, 0.42, 0.36], top: [0.2, 0.26, 0.4] }); }
    else { setEnv({ L: V3(0.55, 0.5, 0.65), LC: [1.5, 1.3, 1.05], amb: [0.26, 0.26, 0.3], fog: [0.66, 0.6, 0.54], fogD: [1500, 11000] }); setSky({ day: 1, warm: 0.2, haze: [0.78, 0.7, 0.6], top: [0.22, 0.32, 0.52] }); }
    evMat.uniforms.uSnowH.value = TRO.y - 1100 + 885 * 0.62; followSky(); };

  // ======================= SALT : croûte de sel en gros plan (1 u = 1 m) =======================
  const SALT = new THREE.Group(); scene.add(SALT); SALT.position.set(60000, 0, -60000); const SAO = SALT.position;
  const saltMat = (sc = 1, O = SAO) => new THREE.ShaderMaterial({ uniforms: { ...ENV, uO: { value: O }, uSc: { value: sc }, uEdge: { value: 0 } }, vertexShader: VS,
    fragmentShader: NOISE + VOR + ENVG + `uniform vec3 uO; uniform float uSc; uniform float uEdge;
      void main(){ vec3 w = (vW - uO) * uSc; vec3 N = normalize(vN); float dist = length(cameraPosition - vW);
        vec2 v = vor(w.xz * 0.55); float rim = smoothstep(0.12, 0.0, v.y); float cell = hash(vec3(floor(w.xz * 0.55), 3.0));
        float fine = noise(w * 9.0), det = fbm(w * 1.3), big = fbm(w * 0.05);
        vec3 col = mix(vec3(0.80, 0.78, 0.74), vec3(0.93, 0.92, 0.89), det) * (0.9 + 0.12 * fine);
        col = mix(col, col * vec3(0.92, 0.86, 0.80), smoothstep(0.5, 0.8, big) * 0.6);
        col *= 0.93 + 0.1 * cell; col = mix(col, vec3(0.98, 0.97, 0.95), rim * 0.5);
        float h = rim * 0.9 + det * 0.35 + fine * 0.08 * smoothstep(40.0, 5.0, dist);
        vec3 Nb = bumpN(vW, N, h, 0.9); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 0.85 + uLC * ndl * 0.92);
        vec3 V = normalize(cameraPosition - vW); c += uLC * pow(max(dot(reflect(-V, Nb), uL), 0.0), 120.0) * 0.18 * fine;
        c = mix(c, c * 0.55, uEdge);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  const saltGround = saltMat(1);
  SALT.add(new THREE.Mesh(heightGeo(1600, 1600, 300, 300, 0, -500, (x, z) => 0.6 * (f2(x / 30, z / 30) - 0.5) + 4 * (f2(x / 400 + 2, z / 400) - 0.5)), saltGround));
  // collines lointaines
  SALT.add(new THREE.Mesh(heightGeo(6000, 3000, 300, 150, 0, -2600, (x, z) => Math.max(0, 260 * (ridge(x / 500, z / 500) - 0.35)) * smooth(-1400, -1900, z)), rockMat(1)));
  const saltLook = () => { E.renderer.toneMappingExposure = 1.15; setStars(0); setEnv({ L: V3(-0.45, 0.14, -0.88), LC: [1.6, 1.1, 0.75], amb: [0.36, 0.36, 0.40], fog: [0.8, 0.7, 0.64], fogD: [80, 2600] });
    setSky({ day: 0.95, warm: 1.2, haze: [0.95, 0.72, 0.6], top: [0.18, 0.28, 0.52] }); followSky(); };
  // couche de sel qui monte dans la ville
  const SALTL = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), saltMat(0.25, V3(0, 0, 0))); SALTL.position.set(0, -10, -500); CITY.add(SALTL);

  // ======================= SEAV : la mer qui s'évapore (eau + nuages) =======================
  const seaLook = (mode = 'rise') => { cityLook(0, mode); E.renderer.toneMappingExposure = 0.95; water.position.y = 0; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uScale.value = 0.15; };

  // ======================= MED : bassin méditerranéen (1 u = 10 m) =======================
  const MED = new THREE.Group(); scene.add(MED); MED.position.set(0, 0, 60000); const MDO = MED.position;
  const SILL_X = 1400;
  const mdH = (x, z) => { const r = Math.hypot(x * 0.8, z) / 1250; const bowl = Math.exp(-Math.pow(r, 4));
    let h = 40 + 60 * f2(x / 300 + 1, z / 300) + 90 * Math.max(0, ridge(x / 400, z / 400) - 0.4) - 230 * bowl + 14 * (f2(x / 50, z / 50) - 0.5) * (0.4 + bowl);
    const sill = Math.exp(-Math.pow((x - SILL_X) / 120, 2)); const gap = Math.exp(-Math.pow(z / 90, 2));
    h = x > SILL_X ? lerp(h, -90 + 20 * (f2(x / 200, z / 200) - 0.5), smooth(SILL_X, SILL_X + 300, x)) : h;
    h = lerp(h, Math.max(h, 70 + 40 * f2(x / 80, z / 80)), sill * (1 - gap));
    // chenal de Gibraltar, qui descend en pente vers le bassin
    const ch = Math.exp(-Math.pow(z / 70, 2)) * smooth(SILL_X - 900, SILL_X - 100, x) * (x < SILL_X + 200 ? 1 : 0);
    h = lerp(h, Math.min(h, lerp(-150, -6, smooth(SILL_X - 900, SILL_X + 80, x))), ch);
    return h; };
  const mdMat = seabedMat({ O: MDO, salt: 1.0, crack: 1, saltY: -90 });
  MED.add(new THREE.Mesh(heightGeo(7000, 7000, 520, 520, 0, 0, mdH), mdMat));
  // l'Atlantique : seconde nappe d'eau au niveau 0, au-delà du seuil
  const ATL = new THREE.Mesh(new THREE.PlaneGeometry(6000, 8000).rotateX(-Math.PI / 2), waterMat); ATL.position.set(SILL_X + 3000, 0, 0); MED.add(ATL);
  // falaise stratifiée : couches de sel, de gypse et de marnes (1 u = 10 m)
  const STR = new THREE.Group(); scene.add(STR); STR.position.set(-60000, 0, -60000); const STO = STR.position;
  const strMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, uO: { value: STO } }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform vec3 uO; void main(){ vec3 w = vW - uO; vec3 N = normalize(vN); float det = fbm(w * 0.08); float fine = noise(w * 1.5);
      float yb = w.y + (fbm(vec3(w.x * 0.004, 0.0, w.z * 0.004)) - 0.5) * 30.0;
      float l1 = noise(vec3(0.0, yb * 0.09, 3.0)); float l2 = noise(vec3(0.0, yb * 0.33, 7.0)); float b = l2;
      vec3 salt = vec3(0.80, 0.78, 0.74) * (0.85 + 0.2 * det); vec3 gyp = vec3(0.58, 0.56, 0.52) * (0.8 + 0.3 * det); vec3 marl = vec3(0.40, 0.34, 0.27) * (0.8 + 0.3 * det);
      vec3 col = mix(gyp, salt, smoothstep(0.35, 0.6, l1 * 0.7 + l2 * 0.4)); col = mix(col, marl, smoothstep(0.86, 0.96, noise(vec3(0.0, yb * 0.55, 11.0))) * 0.7);
      col *= 0.9 + 0.12 * fbm(vec3(w.x * 0.05, w.y * 0.2, w.z * 0.05));
      float zone = smoothstep(4.0, -4.0, w.y) * smoothstep(-130.0, -120.0, w.y); col = mix(marl * 0.9, col, zone);
      float slope = 1.0 - abs(N.y); col = mix(mix(vec3(0.78, 0.76, 0.72), vec3(0.62, 0.58, 0.5), det), col, smoothstep(0.25, 0.45, slope));
      vec3 Nb = normalize(N + vec3(0.0, (det - 0.5) * 0.3, 0.0)); float ndl = clamp(dot(Nb, uL) * 0.6 + 0.5, 0.0, 1.0);
      vec3 c = col * (uAmb * 0.95 + uLC * ndl * 0.8); gl_FragColor = vec4(fogit(c), 1.0); }` });
  { // falaise verticale de ~150 u (1,5 km), plateau en haut et plaine en bas
    const fz = x => 40 * Math.sin(x / 210) + 25 * f2(x / 90, 1) + 6 * f2(x / 35, 3.3);
    const sh = (x, z) => { const zz = z - fz(x); const top = 4 + 6 * (f2(x / 120, z / 120) - 0.5), bot = -128 + 4 * (f2(x / 80, z / 80) - 0.5);
      return zz < -16 ? top + 6 : bot; };
    STR.add(new THREE.Mesh(heightGeo(3000, 1800, 300, 180, 0, 0, sh), strMat));
    const wg = new THREE.PlaneGeometry(3000, 145, 900, 90); const wp = wg.attributes.position;
    for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), y = wp.getY(i) - 62; const n = 3.0 * (f2(x / 14, y / 10) - 0.5) + 0.8 * (f2(x / 3, y / 3) - 0.5) + 1.2 * (f2(x / 60, y / 4) - 0.5);
      wp.setXYZ(i, x, y, fz(x) + n + (y + 62) * 0.05); }
    wg.computeVertexNormals(); STR.add(new THREE.Mesh(wg, strMat)); }
  const strLook = () => { E.renderer.toneMappingExposure = 0.85; setStars(0); setEnv({ L: V3(0.6, 0.45, 0.65), LC: [1.55, 1.15, 0.8], amb: [0.26, 0.26, 0.3], fog: [0.7, 0.6, 0.5], fogD: [300, 3500] });
    setSky({ day: 1, warm: 0.6, haze: [0.86, 0.7, 0.56], top: [0.22, 0.32, 0.52] }); followSky(); };
  const medLook = (sea, mode = 'gold') => { sbLook(mode); ENV.uFogD.value.set(2000, 11000); E.renderer.toneMappingExposure = 0.95; seaUni.uSea.value = -1e5; water.position.y = sea; waterMat.uniforms.uScale.value = 0.2; waterMat.uniforms.uMurk.value = 0; waterMat.uniforms.uGlit.value = 1;
    if (mode === 'gold') { waterMat.uniforms.uTop.value.setRGB(0.08, 0.18, 0.36); waterMat.uniforms.uHor.value.setRGB(0.55, 0.5, 0.48); waterMat.uniforms.uSharp.value = 160; waterMat.uniforms.uDeep.value.setRGB(0.004, 0.03, 0.05); }
    else { waterMat.uniforms.uTop.value.setRGB(0.12, 0.24, 0.45); waterMat.uniforms.uHor.value.setRGB(0.7, 0.7, 0.72); waterMat.uniforms.uSharp.value = 260; }
    mdMat.uniforms.uSalt.value = 1.0; water.scale.set(8, 1, 8); };
  // cascade : particules d'eau + embruns (fumée blanche)
  const chFloor = x => lerp(-150, -6, smooth(SILL_X - 900, SILL_X + 80, x));
  const cascade = (t, k, lvl) => { if (k <= 0.01) return; const x0 = SILL_X + 60;
    for (let i = 0; i < 3800; i++) { const ph = (rand(i * 1.31) + t * (0.35 + 0.25 * rand(i * 2.1))) % 1; const zz = (rand(i * 3.7) - 0.5) * 120 * (0.6 + 0.4 * ph);
      const x = x0 - ph * 900; const y = Math.max(chFloor(x) + 3, lvl) + 2 + 3 * rand(i * 5.1);
      const p = MDO.clone().add(V3(x, y, zz)); const b = 0.55 + 0.45 * rand(i * 6.6); E.dot(p, (0.5 + 0.9 * rand(i * 7.7)) * k, new THREE.Color(0.55, 0.62, 0.66).multiplyScalar(b * 0.6 * k)); }
    for (let j = 0; j < 260; j++) { const ph = (rand(j * 2.9) + t * 0.12) % 1; const x = x0 - rand(j * 4.3) * 900; const yb = Math.max(chFloor(x), lvl);
      const p = MDO.clone().add(V3(x + ph * 30, yb + 4 + ph * 60, (rand(j * 5.9) - 0.5) * 200)); puff(p, (25 + 40 * ph) * (0.7 + 0.6 * rand(j)), 0.35 * Math.sin(ph * Math.PI) * k, _c2.setRGB(0.78, 0.8, 0.82), rand(j)); } };

  // ======================= helpers de plans =======================
  const GROUPS = { EARTH, CITY, FOREST, UW, SB, RG, TR, SALT, MED, STR };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); water.visible = names.includes('SEA'); UWDOME.visible = names.includes('UW'); sky.visible = !names.includes('UW'); };
  const SUNE = V3(1, 0.2, 0.6).normalize();
  const earthWide = (t, o = {}) => { show('EARTH'); earthLook({ sun: o.sun ?? SUNE, rot: o.rot ?? (2.2 + t * 0.02), city: o.city ?? 0.2, dry: o.dry ?? 0 }); earthUni.uT.value = t; };
  const dustAir = (t, n, box, col, a = 0.35, size = 1) => ashFall(t, n, box, 0.4, size, col, a, 2.5);
  const yel = '#ffe1a0';

  // ======================= temps (calés sur la voix) =======================
  const T = {
    plus1: at('Plus'), goutte: at('goutte'), ils: at('Ils'), n70: at('70'), et97: at('et', 6.4), n97: at('97'), terre1: at('Terre.'),
    vue: at('Vue'), bleue1: at('bleue'), brune: at('brune.'), etdessous: at('Et', 12), monde1: at('monde'), jamais: at('jamais'),
    des1: at('Des', 15.5), plaines: at('plaines'), n3: at('3'), profondeur: at('profondeur'), moyenne: at('moyenne.'),
    la1: at('La', 19), chaine: at('chaîne'), montagnes: at('montagnes'), n65: at('65'), cachee: at('cachée'),
    etfosse: at('Et', 23.8), fosse1: at('fosse'), mariannes1: at('Mariannes,'), n11: at('11'),
    everest: at("L'Everest"), entier: at('entier,'), n2: at('2', 28), marge: at('marge.'),
    puis1: at('Puis'), sel1: at('sel.'), selon: at('Selon'), etale: at('étalé'), couche1: at('couche'), n150: at('150'), metres: at('mètres.'),
    hauteur: at('La', 36.8), n40: at('40'), etages: at('étages.'),
    etla: at('Et', 38.9), serieux: at('sérieux.'), ocean2: at("L'océan"), moitie: at('moitié'), oxygene: at("l'oxygène"), plancton: at('plancton.'),
    cest: at("C'est", 44), vapeur: at('vapeur'), nuages: at('nuages.'),
    sans1: at('Sans', 47), pluie: at('pluie'), rare: at('rare,'), continents2: at('continents', 49), deserts: at('déserts.'),
    rebond: at('Rebondissement'), deja: at('déjà'), il6: at('Il', 54.8), n6: at('6'), med: at('Méditerranée'), assechee: at('asséchée.'),
    elle: at('Elle'), couches: at('couches'), kilometre: at('kilomètre.'),
    puis2: at('Puis', 62), deferle: at('déferlé'), gibraltar: at('Gibraltar,'), remplie: at('remplie'),
    sans2: at('Sans', 66), bleue2: at('bleue', 68), probablement: at('Probablement', 69), brun: at('brun.'),
    ettoi: at('Et', 70.6), descendrais: at('descendrais'), mariannes2: at('Mariannes'), envoie: at('Envoie'),
  };

  const shots = [
    // 1 — ACCROCHE : la planète bleue, océans scintillants
    { name: 'accroche', start: 0, noFlash: true,
      update(t, lt, k) { earthWide(t, { rot: 2.4 + t * 0.03 }); const u = easeIO(clamp(t / T.plus1)); camDir(V3(lerp(-0.35, -0.25, u), lerp(0.14, 0.1, u), 1), lerp(R * 6.6, R * 5.9, u), V3(0, 0, 0), 44); },
      hud(t) { fadeBlack(1 - t / 0.35); } },
    // 2 — PLUS UNE SEULE GOUTTE : depuis la falaise, la mer se retire en accéléré
    { name: 'retrait', start: T.plus1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SB', 'SEA'); ENV.uT.value = t * 2; cityLook(0, 'rise'); sbLook('gold'); seaUni.uSea.value = -1e5; waterMat.uniforms.uScale.value = 0.1; waterMat.uniforms.uMurk.value = 0;
        waterMat.uniforms.uTop.value.setRGB(0.12, 0.18, 0.34); waterMat.uniforms.uHor.value.setRGB(0.8, 0.6, 0.48); waterMat.uniforms.uSharp.value = 160;
        const d = easeIO(clamp((t - T.plus1 - 0.2) / (T.ils - T.plus1 - 0.1))); water.position.y = SBO.y - Math.pow(d, 1.6) * 60 + 0.5; sbMat.uniforms.uWet.value = 0.9 * (1 - smooth(0.6, 1, d)) * smooth(0, 0.2, d);
        const s = easeIO(k); look(SBO.clone().add(V3(lerp(-30, -10, s), lerp(75, 80, s), 330)), SBO.clone().add(V3(lerp(20, 40, s), lerp(-20, -40, s), -120)), 46); },
      hud(t) {} },
    // 3 — PLUS DE 70 % DE LA PLANÈTE : la Terre côté Pacifique
    { name: 'surface', start: T.ils, filter: slideIn(0.35),
      update(t, lt, k) { earthWide(t, { rot: 3.4 + t * 0.03, sun: V3(0.6, 0.25, 1).normalize() }); const u = easeIO(k); camDir(V3(lerp(0.15, 0.05, u), lerp(0.02, 0.08, u), 1), lerp(R * 6.0, R * 5.6, u), V3(0, 0, 0), 44); },
      hud(t) { label(540, 560, 'plus de 70 % de la surface', ease((t - T.n70) / 0.35) * 0.95 * (1 - ease((t - T.et97 + 0.25) / 0.25)), 32, '#ffffff'); } },
    // 4 — 97 % DE TOUTE L'EAU : la haute mer au soleil
    { name: 'eau97', start: T.et97, filter: dipIn(0.35),
      update(t, lt, k) { show('SEA'); seaLook('day'); ENV.uT.value = t; waterMat.uniforms.uScale.value = 0.35; waterMat.uniforms.uSharp.value = 220; E.renderer.toneMappingExposure = 0.85;
        setEnv({ L: V3(0.35, 0.45, -1), LC: [1.4, 1.3, 1.1], amb: [0.2, 0.28, 0.42], fog: [0.55, 0.66, 0.8], fogD: [900, 5000] }); setSky({ day: 1, warm: 0.05, haze: [0.6, 0.72, 0.86], top: [0.08, 0.22, 0.5], sun: V3(0.35, 0.45, -1).normalize() });
        waterMat.uniforms.uTop.value.setRGB(0.06, 0.18, 0.4); waterMat.uniforms.uHor.value.setRGB(0.5, 0.62, 0.75); waterMat.uniforms.uDeep.value.setRGB(0.003, 0.03, 0.06);
        const s = easeIO(k); look(V3(lerp(-10, 10, s), lerp(30, 24, s), lerp(40, 0, s)), V3(lerp(-5, 15, s), 6, -400), 46); },
      hud(t) { label(540, 560, "97 % de toute l'eau de la Terre", ease((t - T.n97) / 0.35) * 0.95, 32, '#ffffff'); } },
    // 5 — LA PLANÈTE BLEUE DEVIENDRAIT BRUNE : les océans se vident, vus de l'espace
    { name: 'vidange', start: T.vue, filter: zoomIn(0.35, 12),
      update(t, lt, k) { const d = smooth(T.bleue1 - 0.2, T.brune + 0.6, t); earthWide(t, { rot: 3.8 + t * 0.025, sun: V3(0.9, 0.3, 0.7).normalize(), dry: d });
        const u = easeIO(k); camDir(V3(lerp(-0.2, 0.0, u), lerp(0.1, 0.06, u), 1), lerp(R * 6.2, R * 5.7, u), V3(0, 0, 0), 44); },
      hud(t) {} },
    // 6 — UN MONDE QUE PRESQUE PERSONNE N'A JAMAIS VU : vol rasant au crépuscule au-dessus du fond asséché
    { name: 'monde', start: T.etdessous, filter: dipIn(0.4),
      update(t, lt, k) { show('SB'); sbLook('dusk'); const s = easeIO(k); const z = lerp(-60, -160, s);
        look(SBO.clone().add(V3(lerp(-120, -60, s), sbH(-90, z) + lerp(30, 24, s), z)), SBO.clone().add(V3(lerp(40, 80, s), -220, -900)), 46); },
      hud(t) {} },
    // 7 — DES PLAINES IMMENSES À PLUS DE 3 KM : la plaine abyssale, vue large
    { name: 'plaines', start: T.des1, filter: slideIn(0.35),
      update(t, lt, k) { show('SB'); sbLook('day'); const s = easeIO(k);
        look(SBO.clone().add(V3(lerp(-200, -120, s), lerp(-80, -110, s), lerp(-700, -900, s))), SBO.clone().add(V3(lerp(0, 60, s), -370, -2000)), 48); },
      hud(t) { label(540, 560, 'à plus de 3 km de profondeur', ease((t - T.n3) / 0.35) * 0.95, 32, '#ffffff'); } },
    // 8 — LA PLUS LONGUE CHAÎNE DE MONTAGNES : la dorsale vue d'avion
    { name: 'dorsale', start: T.la1, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('RG'); rgLook(); const s = easeIO(k);
        look(RGO.clone().add(V3(lerp(-1100, -900, s), lerp(700, 640, s), lerp(1200, 600, s))), RGO.clone().add(V3(0, -200, lerp(-1600, -2200, s))), 48); },
      hud(t) { label(540, 560, '65 000 km de long', ease((t - T.n65) / 0.35) * 0.95, 32, yel); } },
    // 9 — LA FOSSE DES MARIANNES, 11 KM : depuis le bord, le gouffre
    { name: 'fosse', start: T.etfosse, filter: dipIn(0.4),
      update(t, lt, k) { show('TR'); trLook('day'); EV.visible = false; ghostMat.uniforms.uA.value = 0; const s = easeIO(k);
        look(TRO.clone().add(V3(lerp(-3800, -3500, s), lerp(700, 600, s), trZ(-3600) + lerp(500, 400, s))), TRO.clone().add(V3(lerp(-300, 0, s), -1000, trZ(-150))), 46); },
      hud(t) { label(540, 560, 'près de 11 km de profondeur', ease((t - T.n11) / 0.35) * 0.95, 32, yel); } },
    // 10 — L'EVEREST Y TIENDRAIT : la montagne descend dans la fosse, encore 2 km de marge
    { name: 'everest', start: T.everest, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('TR'); trLook('day'); EV.visible = true; ENV.uT.value = t;
        const d = easeIO(clamp((t - T.everest + 0.1) / (T.entier - T.everest + 0.5))); EV.position.set(0, lerp(-2050, -1100, d), trZ(0)); shake(t, 0);
        GHOST.position.y = 0; ghostMat.uniforms.uA.value = smooth(T.entier - 0.2, T.n2, t);
        const s = easeIO(k); look(TRO.clone().add(V3(lerp(-2900, -2700, s), lerp(-330, -300, s), trZ(-2800) + lerp(260, 200, s))), TRO.clone().add(V3(0, lerp(-560, -520, s), trZ(0))), 48);
        const g = smooth(T.n2 - 0.2, T.n2 + 0.4, t);
        if (g > 0) { const a = TRO.clone().add(V3(0, -1100 + 885 + 10, trZ(0) + 0)), b = TRO.clone().add(V3(0, -1100 + 885 + 10 + 205 * g, trZ(0))); E.line3(0, [a, b], 0xffe1a0, 0.9, 1);
          E.line3(1, [a.clone().add(V3(0, 0, -160)), a.clone().add(V3(0, 0, 160))], 0xffe1a0, 0.8 * g, 1); E.line3(2, [TRO.clone().add(V3(0, 0, trZ(0) - 160)), TRO.clone().add(V3(0, 0, trZ(0) + 160))], 0xffe1a0, 0.8 * g, 1); } },
      hud(t) { const g = ease((t - T.n2) / 0.35); tagP(TRO.clone().add(V3(0, -1100 + 885 + 110, trZ(0))), '≈ 2 km', g * 0.95, 0, 30, yel);
        tagP(TRO.clone().add(V3(0, 0, trZ(0) - 900)), 'surface de l’ancien océan', ease((t - T.entier) / 0.4) * 0.8, -30, 24, '#cfe8ff');
        tagP(TRO.clone().add(V3(0, -1100 + 885, trZ(0))), 'Everest', ease((t - T.everest - 0.6) / 0.4) * 0.85 * (1 - g), -40, 26, '#ffffff'); } },
    // 11 — PUIS IL Y A LE SEL : croûte de sel au lever du soleil, en gros plan
    { name: 'sel', start: T.puis1, filter: dipIn(0.4),
      update(t, lt, k) { show('SALT'); saltLook(); const s = easeIO(k); look(SAO.clone().add(V3(lerp(-1.5, 0.5, s), lerp(1.3, 1.0, s), lerp(6, 3, s))), SAO.clone().add(V3(lerp(0, 2, s), 0.2, -12)), 46); },
      hud(t) {} },
    // 12 — UNE COUCHE DE PLUS DE 150 M : le sel monte dans la ville
    { name: 'sel-ville', start: T.selon, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(-50, 'day'); seaUni.uSea.value = -1e5;
        const lv = 152 * easeIO(clamp((t - T.etale + 0.1) / (T.metres - T.etale + 0.3))); SALTL.position.y = -6 + lv; SALTL.visible = true;
        const s = easeIO(k); look(V3(lerp(-650, -560, s), lerp(330, 300, s), lerp(700, 620, s)), V3(HERO.x - 60, lerp(40, 110, s), HERO.z - 180), 46);
        dustAir(t, 200, 60, _c1.setRGB(0.85, 0.84, 0.8), 0.12 * smooth(T.etale, T.couche1, t), 2); },
      hud(t) { label(540, 560, 'plus de 150 m de sel', ease((t - T.n150) / 0.35) * 0.95, 32, yel); } },
    // 13 — LA HAUTEUR D'UN IMMEUBLE DE 40 ÉTAGES : plan rapproché sur la tour, le sel au ras du toit
    { name: 'tour', start: T.hauteur, filter: slideIn(0.35),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(-50, 'day'); seaUni.uSea.value = -1e5;
        const s = easeIO(k); look(V3(HERO.x + lerp(-230, -200, s), lerp(4, 6, s), lerp(175, 165, s)), V3(HERO.x, lerp(80, 90, s), HERO.z), 50);
        const g = smooth(T.n40 - 0.3, T.n40 + 0.3, t); if (g > 0) { const y = 152.5; const a = V3(HERO.x - 11.2, y, HERO.z + 11.2), b = V3(HERO.x + 11.2, y, HERO.z + 11.2), c2 = V3(HERO.x - 11.2, y, HERO.z - 11.2);
          E.line3(0, [a.clone().lerp(b, 0.5 - 0.5 * g), a.clone().lerp(b, 0.5 + 0.5 * g)], 0xffe1a0, 0.9, 1); E.line3(1, [a, a.clone().lerp(c2, g)], 0xffe1a0, 0.9, 1); } },
      hud(t) { tagP(V3(HERO.x, 152, HERO.z + 11), '40 étages ≈ 150 m', ease((t - T.n40) / 0.35) * 0.95, -60, 28, yel); } },
    // 14 — ET LÀ, ÇA DEVIENT SÉRIEUX : tempête de poussière sur le fond asséché
    { name: 'serieux', start: T.etla, filter: dipIn(0.45),
      update(t, lt, k) { show('SB'); sbLook('dust'); E.renderer.toneMappingExposure = 0.85; const s = easeIO(k); const z = -400;
        look(SBO.clone().add(V3(lerp(200, 230, s), sbH(210, z) + lerp(5, 6, s), z)), SBO.clone().add(V3(lerp(150, 190, s), sbH(170, z - 400) + 30, z - 400)), 44);
        for (let j = 0; j < 500; j++) { const ph = (rand(j * 1.7) + t * 0.08) % 1; const p = SBO.clone().add(V3(100 + (rand(j * 2.3) - 0.5) * 500 + ph * 300, 0, z - 120 - rand(j * 3.1) * 600)); p.y = sbH(p.x - SBO.x, p.z - SBO.z) + 4 + rand(j * 4.1) * 60;
          puff(p, 30 + 50 * rand(j * 5.3), 0.22 * Math.sin(ph * Math.PI), _c1.setRGB(0.55, 0.42, 0.3), rand(j)); } },
      hud(t) {} },
    // 15 — AU MOINS LA MOITIÉ DE L'OXYGÈNE, GRÂCE AU PLANCTON : sous la surface, nuée de plancton dans les rayons
    { name: 'plancton', start: T.ocean2, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('UW'); ENV.uT.value = t; uwLook(); setEnv({ L: V3(0.2, 1, -0.4), LC: [0.5, 0.85, 0.75], amb: [0.05, 0.16, 0.17], fog: [0.02, 0.12, 0.14], fogD: [2, 30] });
                const s = easeIO(k); const zc = lerp(0, -6, s); look(UO.clone().add(V3(lerp(-1, 1, s), lerp(6, 5, s), zc + 8)), UO.clone().add(V3(0, lerp(7, 6, s), zc - 6)), 46);
        const c = cam.position; UWDOME.position.copy(cam.position); RAYS.forEach(m => { m.lookAt(cam.position.x, m.getWorldPosition(V3(0, 0, 0)).y, cam.position.z); m.rotateZ(0.25); });
        for (let i = 0; i < 2600; i++) { const B = 14; const md = v => ((v % (2 * B)) + 2 * B) % (2 * B); const x = c.x - B + md(rand(i * 1.3) * 2 * B + Math.sin(t * 0.3 + i) * 0.3), y = c.y - B + md(rand(i * 2.1) * 2 * B + t * 0.1), z = c.z - B + md(rand(i * 3.7) * 2 * B);
          const big = rand(i * 4.4) > 0.94; const tw = 0.6 + 0.4 * Math.sin(t * 2 + i);
          E.dot(V3(x, y, z), big ? 0.05 : 0.018, big ? new THREE.Color(0.35, 0.8, 0.45).multiplyScalar(0.55 * tw) : new THREE.Color(0.3, 0.65, 0.5).multiplyScalar(0.35 * tw)); }
        // quelques diatomées en gros plan (disques translucides)
        const pk = smooth(T.plancton - 0.6, T.plancton + 0.2, t);
        for (let j = 0; j < 5; j++) { const p = camRel(1.6 + j * 0.5, (rand(j * 3.3) - 0.5) * 1.2, (rand(j * 5.1) - 0.5) * 1.6 + Math.sin(t + j) * 0.05);
          for (let a = 0; a < 18; a++) { const an = a / 18 * 6.283 + t * 0.2; E.dot(p.clone().add(V3(Math.cos(an) * 0.03, Math.sin(an) * 0.03, 0)), 0.005, new THREE.Color(0.55, 0.95, 0.7).multiplyScalar(0.25 * pk)); }
          E.dot(p, 0.022, new THREE.Color(0.25, 0.6, 0.35).multiplyScalar(0.3 * pk)); } },
      hud(t) { label(540, 560, "au moins 50 % de l'oxygène", ease((t - T.moitie) / 0.35) * 0.95, 32, '#ffffff'); } },
    // 16 — LA VAPEUR D'EAU DES NUAGES : la mer fume au lever du jour, les nuages se forment
    { name: 'vapeur', start: T.cest, filter: dipIn(0.4),
      update(t, lt, k) { show('SEA'); seaLook('day'); ENV.uT.value = t; waterMat.uniforms.uScale.value = 0.3; E.renderer.toneMappingExposure = 0.8; setSky({ day: 1, warm: 0.15, haze: [0.6, 0.7, 0.84], top: [0.08, 0.2, 0.48] }); const s = easeIO(k);
        look(V3(0, lerp(8, 14, s), 40), V3(0, lerp(30, 60, s), -300), 48);
        for (let j = 0; j < 700; j++) { const ph = (rand(j * 1.9) + t * 0.12 * (0.7 + 0.6 * rand(j * 2.2))) % 1; const p = V3((rand(j * 3.3) - 0.5) * 300, 1 + ph * 40, -20 - rand(j * 4.4) * 320);
          puff(p, 6 + ph * 18, 0.12 * Math.sin(ph * Math.PI) * (0.6 + 0.4 * rand(j)), _c1.setRGB(0.75, 0.78, 0.82), rand(j)); }
        const cg = smooth(T.vapeur - 0.5, T.nuages + 0.3, t);
        for (let j = 0; j < 420; j++) { const a = rand(j * 5.5); const p = V3((rand(j * 6.1) - 0.5) * 900, 190 + 80 * rand(j * 7.3) + 60 * Math.pow(rand(j * 8.7), 2), -520 - rand(j * 9.1) * 400);
          const lit = 0.6 + 0.45 * clamp((p.y - 130) / 120); puff(p, 50 + 70 * rand(j * 2.7), 0.5 * cg, _c1.setRGB(0.92 * lit, 0.93 * lit, 0.96 * lit), a); } },
      hud(t) {} },
    // 17 — LES CONTINENTS SE TRANSFORMERAIENT EN DÉSERTS : la forêt se dessèche en accéléré
    { name: 'deserts', start: T.sans1, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; const d = smooth(T.pluie, T.deserts + 0.3, t); forestLook(d, 0, 'last');
        const sa = (t - T.sans1) * 1.3; const sun = V3(Math.cos(sa) * 0.8, 0.25 + 0.2 * Math.sin(sa * 0.5), -0.6).normalize(); ENV.uL.value.copy(sun); skyMat.uniforms.uSun.value.copy(sun); L.key.position.copy(sun).multiplyScalar(200);
        ENV.uLC.value.setRGB(1.5, lerp(0.95, 1.1, d), lerp(0.6, 0.55, d)); ENV.uFog.value.setRGB(lerp(0.55, 0.72, d), lerp(0.5, 0.58, d), lerp(0.5, 0.42, d)); skyMat.uniforms.uHaze.value.setRGB(lerp(0.8, 0.85, d), lerp(0.62, 0.62, d), lerp(0.52, 0.4, d));
        const s = easeIO(k); look(V3(lerp(-300, -270, s), fH(-300, -380) + lerp(14, 11, s), -380).add(FO), V3(lerp(-420, -400, s), fH(-420, -620) + 8, -620).add(FO), 48);
        if (d > 0.4) dustAir(t, 300, 40, _c1.setRGB(0.6, 0.46, 0.32), 0.25 * (d - 0.4), 2.2); },
      hud(t) {} },
    // 18 — REBONDISSEMENT : la Méditerranée d'il y a 6 millions d'années, encore pleine
    { name: 'rebond', start: T.rebond, filter: null, noFlash: true,
      update(t, lt, k) { show('MED', 'SEA'); ENV.uT.value = t; medLook(0, 'gold'); ATL.visible = true; const s = easeIO(k);
        look(MDO.clone().add(V3(lerp(-2300, -2100, s), lerp(1500, 1400, s), lerp(2300, 2100, s))), MDO.clone().add(V3(lerp(-100, 0, s), -150, 0)), 46); },
      hud(t) { E.flash(0.35 * flashA(t, T.rebond, 0.4, 1), '255,240,220'); } },
    // 19 — LA MÉDITERRANÉE S'EST EN GRANDE PARTIE ASSÉCHÉE : le bassin se vide, le sel apparaît
    { name: 'assechement', start: T.il6, filter: dipIn(0.4),
      update(t, lt, k) { show('MED', 'SEA'); ENV.uT.value = t; const d = easeIO(clamp((t - T.med + 0.3) / (T.assechee - T.med + 0.9))); medLook(-d * 165 + 0.3, 'gold'); ATL.visible = true;
        mdMat.uniforms.uWet.value = 0.7 * (1 - d) * smooth(0, 0.15, d);
        const s = easeIO(k); look(MDO.clone().add(V3(lerp(-2000, -1800, s), lerp(1250, 1150, s), lerp(-2100, -1900, s))), MDO.clone().add(V3(lerp(100, 200, s), -190, 200)), 46); },
      hud(t) { label(540, 560, "il y a ≈ 6 millions d'années", ease((t - T.n6) / 0.35) * 0.95, 30, '#ffffff'); } },
    // 20 — DES COUCHES DE SEL DE PLUS D'UN KILOMÈTRE : la falaise stratifiée
    { name: 'strates', start: T.elle, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('STR'); strLook(); const s = easeIO(k);
        look(STO.clone().add(V3(lerp(-520, -470, s), lerp(-95, -88, s), lerp(330, 300, s))), STO.clone().add(V3(lerp(-60, -20, s), -55, 0)), 46);
        const g = smooth(T.kilometre - 0.6, T.kilometre + 0.2, t);
        if (g > 0) { const x = -260, zz = 40 * Math.sin(x / 210) + 25 * f2(x / 90, 1) + 6 * f2(x / 35, 3.3) + 4; const a = STO.clone().add(V3(x, -122, zz)), b = STO.clone().add(V3(x, -122 + 122 * g, zz)); E.line3(0, [a, b], 0xffe1a0, 0.9, 1); } },
      hud(t) { label(540, 560, "plus d'1 km de sel", ease((t - T.kilometre + 0.2) / 0.35) * 0.95, 32, yel); } },
    // 21 — L'ATLANTIQUE A DÉFERLÉ PAR GIBRALTAR : la cascade géante, le bassin se remplit
    { name: 'deluge', start: T.puis2, filter: slideIn(0.35),
      update(t, lt, k) { show('MED', 'SEA'); ENV.uT.value = t; const f = smooth(T.remplie - 0.6, T.remplie + 1.4, t); const lvl = lerp(-150, -95, f);
        medLook(lvl, 'day'); ATL.visible = true; mdMat.uniforms.uSalt.value = 0.9;
        const s = easeIO(k); look(MDO.clone().add(V3(lerp(SILL_X - 1200, SILL_X - 1080, s), lerp(40, 70, s), lerp(-380, -330, s))), MDO.clone().add(V3(SILL_X - 200, lerp(-70, -60, s), 0)), 46);
        cascade(t, smooth(T.puis2, T.deferle + 0.2, t), lvl); shake(t, 0.25 * smooth(T.deferle - 0.2, T.deferle + 0.4, t)); },
      hud(t) { tagP(MDO.clone().add(V3(SILL_X, 10, 0)), 'détroit de Gibraltar', ease((t - T.gibraltar) / 0.35) * 0.9, -70, 26, '#ffffff'); } },
    // 22 — LA TERRE NE SERAIT PLUS LA PLANÈTE BLEUE : de nouveau vue de l'espace, elle brunit
    { name: 'plus-bleue', start: T.sans2, filter: dipIn(0.4),
      update(t, lt, k) { const d = smooth(T.sans2 + 0.3, T.bleue2 + 0.4, t); earthWide(t, { rot: 2.6 + t * 0.02, sun: V3(0.9, 0.3, 0.7).normalize(), dry: d, city: 0.3 });
        const u = easeIO(k); camDir(V3(lerp(-0.6, -0.45, u), lerp(0.12, 0.08, u), 1), lerp(R * 6.0, R * 5.6, u), V3(0, 0, 0), 44); },
      hud(t) {} },
    // 23 — PROBABLEMENT UN IMMENSE DÉSERT BRUN : le fond asséché au coucher du soleil
    { name: 'desert-brun', start: T.probablement, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('SB'); sbLook('gold'); const s = easeIO(k);
        look(SBO.clone().add(V3(lerp(-500, -420, s), lerp(-210, -225, s), lerp(-1150, -1250, s))), SBO.clone().add(V3(lerp(0, 60, s), -330, -2200)), 48);
        dustAir(t, 200, 50, _c1.setRGB(0.6, 0.45, 0.32), 0.14, 2.2); },
      hud(t) {} },
    // 24 — ET TOI, TU DESCENDRAIS AU FOND DE LA FOSSE ? : plongée entre les parois
    { name: 'descente', start: T.ettoi, filter: dipIn(0.4),
      update(t, lt, k) { show('TR'); trLook('day'); E.renderer.toneMappingExposure = 0.8; EV.visible = false; ghostMat.uniforms.uA.value = 0; const s = easeIO(k); const x = lerp(-3000, -2300, s);
        look(TRO.clone().add(V3(x, lerp(-250, -820, s), trZ(x) + 60)), TRO.clone().add(V3(x + 1800, lerp(-800, -1080, s), trZ(x + 1800))), 46); },
      hud(t) {} },
    // 25 — FIN : la planète bleue, intacte
    { name: 'fin', start: T.envoie, filter: zoomIn(0.35, 12),
      update(t, lt, k) { earthWide(t, { rot: 2.0 + t * 0.02, sun: V3(1, 0.25, 0.7).normalize() }); const u = easeIO(k); camDir(V3(lerp(-0.3, -0.15, u), lerp(0.12, 0.1, u), 1), lerp(R * 6.8, R * 6.0, u), V3(0, 0, 0), 44); },
      hud(t) { fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.32; E.bloom.radius = 0.5; scene.fog = null; smReset();
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); L.rim.intensity = 0; scene.background.setRGB(0, 0, 0); starGrp.rotation.set(0, 0, 0);
    seaUni.uSnow.value = 0; fUni.uWind.value = 0; fUni.uDead.value = 0; fUni.uSnow.value = 0; waterMat.uniforms.uFreeze.value = 0; waterMat.uniforms.uScale.value = 1; SALTL.visible = false; ATL.visible = false; water.scale.set(1, 1, 1);
    u(t, lt, k); if (water.visible) water.position.set(cam.position.x, water.position.y, cam.position.z); followSky(); smFlush(); }; });
  const sfx = [
    { t: 0.1, type: 'rise' }, { t: T.goutte, type: 'boom' }, { t: T.n97, type: 'pop' }, { t: T.brune, type: 'boom' },
    { t: T.n3, type: 'pop' }, { t: T.n65, type: 'pop' }, { t: T.n11, type: 'boom' }, { t: T.entier, type: 'click' }, { t: T.n2, type: 'ding' },
    { t: T.n150, type: 'pop' }, { t: T.serieux, type: 'boom' }, { t: T.moitie, type: 'pop' }, { t: T.rebond - 0.5, type: 'rise' },
    { t: T.kilometre, type: 'pop' }, { t: T.deferle, type: 'boom' }, { t: T.bleue2, type: 'ding' },
  ];
  return { shots, sfx };
}
