// Épisode 006 – Et si Internet s'arrêtait partout dans le monde ? Style classic photoréaliste (base : zones des épisodes 003 à 005 + zones nouvelles : câbles, fonds marins, bureau, satellites).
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
    uniforms: { uSun: { value: SUN_DIR.clone() }, uSea: { value: 0 }, uIceN: { value: 1 }, uIceS: { value: 1 }, uG: { value: GDIR.clone() }, uCity: { value: 1 }, uDim: { value: 1 }, uAmbE: { value: 0 }, uFreeze: { value: 0 }, uShift: { value: 0 } },
    vertexShader: VS,
    fragmentShader: NOISE + `uniform float uShift; uniform vec3 uSun; uniform float uSea; uniform float uIceN; uniform float uIceS; uniform vec3 uG; uniform float uCity; uniform float uDim; uniform float uAmbE; uniform float uFreeze; varying vec3 vP; varying vec3 vN; varying vec3 vW;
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
        float diff = clamp(ndl, 0.0, 1.0) * smoothstep(-0.08, 0.12, ndl0);
        vec3 c = col * diff * 2.2 * uDim + col * uAmbE;
        float spec = pow(max(dot(N, normalize(L + V)), 0.0), 260.0) * (1.0 - land) * (1.0 - ice) + pow(max(dot(N, normalize(L + V)), 0.0), 30.0) * (1.0 - land) * 0.04;
        c += vec3(1.0, 0.92, 0.8) * spec * 0.45 * smoothstep(0.0, 0.2, ndl0) * uDim;
        float term = smoothstep(-0.1, 0.05, ndl0) * (1.0 - smoothstep(0.05, 0.3, ndl0)); c += vec3(0.20, 0.07, 0.02) * term * 0.08 * uDim;
        float night = mix(1.0, 1.0 - smoothstep(-0.12, 0.04, ndl0), uDim);
        float city = step(0.7, noise(p * 90.0)) * smoothstep(0.45, 0.7, fbm(p * 8.0 + 2.0)) * land * (1.0 - ice) * (1.0 - dry * 0.7) * (1.0 - max(ant, gre));
        c += vec3(1.0, 0.62, 0.25) * city * night * 0.9 * uCity * (1.0 - clamp(fz, 0.0, 1.0));
        float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0); c += vec3(0.25, 0.5, 1.0) * fr * smoothstep(-0.2, 0.4, ndl0) * 0.9 * uDim + vec3(0.25, 0.4, 0.7) * fr * uAmbE * 1.5;
        gl_FragColor = vec4(c, 1.0); }` });
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN_DIR.clone() }, uT: { value: 0 }, uDim: { value: 1 } }, vertexShader: VS, transparent: true, depthWrite: false,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uT; uniform float uDim; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 q = p * 3.2 + vec3(uT * 0.01, 0.0, 0.0);
        float w = fbm(q + fbm(q * 1.5) * 1.4); float a = smoothstep(0.52, 0.76, w) * (0.75 + 0.25 * fbm(p * 20.0));
        a *= 1.0 - smoothstep(0.7, 0.9, abs(p.y)) * 0.85;
        float ndl = dot(normalize(vN), normalize(uSun)); float diff = smoothstep(-0.1, 0.5, ndl);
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

  // ======================= ICE : falaise de banquise, océan, icebergs (1 u = 1 m) =======================
  const ICE = new THREE.Group(); scene.add(ICE);
  const edgeZ = x => 4 * Math.sin(x * 0.031) + 2.5 * Math.sin(x * 0.087 + 1.3) + 1.2 * Math.sin(x * 0.21 + 0.4);
  const shelfTop = (x, z) => 34 + 3 * (f2(x / 90 + 2, z / 90) - 0.5) + 0.8 * (f2(x / 20, z / 20) - 0.5);
  const shelfSnow = snowMat(1); shelfSnow.uniforms.uCut.value = 1;
  const shelf = new THREE.Mesh(heightGeo(1800, 1400, 180, 140, 0, -692, shelfTop), shelfSnow); ICE.add(shelf);
  const cliffGeo = (() => { const NX = 1400, NY = 30, pos = [], idx = [];
    for (let i = 0; i <= NX; i++) { const x = -700 + i; const z0 = edgeZ(x); const top = shelfTop(x, z0);
      for (let j = 0; j <= NY; j++) { const v = j / NY; const y = lerp(-10, top, v);
        const d = 1.6 * (f2(x / 7, y / 11) - 0.5) + 0.9 * (f2(x / 1.8 + 9, y / 4) - 0.5) + 2.2 * (f2(x / 40, 3) - 0.5) - (v > 0.97 ? 0.6 : 0);
        pos.push(x, y, z0 + d); } }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) { const a = i * (NY + 1) + j, b = a + NY + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  const cliffMat = iceMat(1, 0.8); cliffMat.uniforms.uTop.value = 33.5;
  const cliff = new THREE.Mesh(cliffGeo, cliffMat); ICE.add(cliff);
  // icebergs tabulaires
  const bergMat = iceMat(1, 0.7);
  const mkBerg = (w, h, d, seed) => { const g = new THREE.BoxGeometry(w, h, d, 24, 10, 24); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const side = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2));
      const k = 1 + 0.18 * (f2(x / 9 + seed, z / 9 + y / 7) - 0.5) - 0.12 * (y < 0 ? -y / h : 0);
      x *= k; z *= k; if (y > h * 0.45) y += 1.2 * (f2(x / 12 + seed, z / 12) - 0.5) - (side > 0.95 ? 0.8 : 0); p.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return new THREE.Mesh(g, bergMat); };
  const BERGS = [[-360, 380, 70, 26, 50, 0.3], [140, 330, 110, 30, 70, 1.2], [-330, 520, 140, 34, 90, 2.1], [380, 640, 90, 24, 60, 0.7], [20, 820, 180, 30, 110, 2.6], [-230, 170, 18, 9, 14, 0.9], [190, 210, 10, 6, 9, 1.7], [-520, 300, 60, 22, 40, 0.2]];
  BERGS.forEach(([x, z, w, h, d, a], i) => { const m = mkBerg(w, h * 1.6, d, i * 3.1); m.position.set(x, h * 0.3, z); m.rotation.y = a; ICE.add(m); });
  // bloc qui se détache (vêlage)
  const chunk = (() => { const g = new THREE.BoxGeometry(46, 44, 4, 30, 26, 4); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + 0.6 * (f2(y / 6, z / 6) - 0.5), y + (y > 21 ? 1.0 * (f2(x / 10, z / 10) - 0.5) : 0), z + 1.4 * (f2(x / 6, y / 9) - 0.5)); }
    g.translate(0, 12, -2); g.computeVertexNormals(); const m = new THREE.Mesh(g, cliffMat); m.visible = false; ICE.add(m); return m; })();
  const fallMat = new THREE.ShaderMaterial({ uniforms: { ...ENV }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vU = uv; vec3 p = position; p.x *= mix(1.9, 0.75, uv.y); p.z += (1.0 - uv.y) * (1.0 - uv.y) * 3.5; vP = p; vN = vec3(0.0, 0.0, 1.0); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG + `varying vec2 vU;
      void main(){ float x = vU.x * 2.0 - 1.0; float st = fbm(vec3(vU.x * 7.0, vU.y * 1.5 + uT * 1.4, 1.0)); float st2 = noise(vec3(vU.x * 28.0, vU.y * 5.0 + uT * 3.2, 2.0));
        float a = smoothstep(1.0, 0.25, abs(x)) * (0.25 + 0.75 * smoothstep(0.35, 0.72, st)) * (0.55 + 0.45 * st2);
        a *= smoothstep(0.0, 0.1, vU.y) * (1.0 - smoothstep(0.96, 1.0, vU.y));
        vec3 col = vec3(0.80, 0.86, 0.9) * (uAmb * 1.3 + uLC * 0.55) * (0.85 + 0.3 * st2);
        gl_FragColor = vec4(fogit(col), min(1.0, a * 1.3)); }` });
  const FALLS = new THREE.Group(); ICE.add(FALLS);
  for (let f = 0; f < 7; f++) { const x = -48 + f * 14 + rand(f * 3.3) * 6; const z0 = edgeZ(x); const top = shelfTop(x, z0);
    const g = new THREE.PlaneGeometry(4 + rand(f) * 4, top + 1, 1, 40); g.translate(0, (top + 1) / 2 - 0.5, 0); const m = new THREE.Mesh(g, fallMat); m.position.set(x, 0, z0 + 1.2); m.userData.x = x; m.userData.z = z0; FALLS.add(m); }
  const iceLook = (mode) => { FALLS.visible = false; // 'gold' (lumière dorée de face), 'back' (contre-jour couchant), 'day', 'grey'
    E.renderer.toneMappingExposure = 0.9; setStars(0); water.position.y = 0; waterMat.uniforms.uScale.value = 1; waterMat.uniforms.uMurk.value = 0;
    cliffMat.uniforms.uWL.value = 0; bergMat.uniforms.uWL.value = 0; waterMat.uniforms.uGlit.value = 1; waterMat.uniforms.uSharp.value = 300;
    if (mode === 'gold') { setEnv({ L: V3(0.55, 0.2, 0.8), LC: [1.45, 1.05, 0.72], amb: [0.24, 0.31, 0.42], fog: [0.62, 0.62, 0.66], fogD: [250, 1400] }); setSky({ day: 1, warm: 0.6, haze: [0.78, 0.72, 0.70] });
      waterMat.uniforms.uTop.value.setRGB(0.10, 0.2, 0.38); waterMat.uniforms.uHor.value.setRGB(0.55, 0.55, 0.6); }
    else if (mode === 'back') { setEnv({ L: V3(-0.55, 0.1, -0.83), LC: [1.6, 0.9, 0.5], amb: [0.22, 0.26, 0.38], fog: [0.62, 0.5, 0.46], fogD: [250, 1300] }); setSky({ day: 0.9, warm: 1.1, haze: [0.82, 0.62, 0.5] });
      waterMat.uniforms.uTop.value.setRGB(0.12, 0.16, 0.3); waterMat.uniforms.uHor.value.setRGB(0.72, 0.5, 0.4); waterMat.uniforms.uSharp.value = 120; }
    else { setEnv({ L: V3(0.4, 0.55, 0.6), LC: [1.25, 1.18, 1.08], amb: [0.32, 0.38, 0.48], fog: [0.7, 0.75, 0.82], fogD: [300, 1500] }); setSky({ day: 1, warm: 0.05, haze: [0.75, 0.8, 0.86] });
      waterMat.uniforms.uTop.value.setRGB(0.12, 0.26, 0.48); waterMat.uniforms.uHor.value.setRGB(0.62, 0.7, 0.78); }
    shelfSnow.uniforms.uMelt.value = 0; chunk.visible = false; followSky(); };

  // ======================= BLOCK : calotte antarctique en coupe (1 u ≈ 250 m) =======================
  const BLOCK = new THREE.Group(); scene.add(BLOCK);
  const CX = 30, CZ = 30, ICE_H = 20, BASE = -70;
  const bedH = (x, z) => { const r = Math.pow(ridge(x / 26 + 5, z / 26 + 3), 1.9); return 0.5 + 15.5 * r + 2.2 * (f2(x / 6, z / 6) - 0.5) + 2 * (f2(x / 60, z / 60) - 0.5); };
  const bedMat = rockMat(14); bedMat.uniforms.uSnowH.value = 14;
  const bed = new THREE.Mesh(heightGeo(240, 240, 360, 360, CX - 120, CZ - 120, bedH), bedMat); BLOCK.add(bed);
  const iceTopMat = snowMat(9); iceTopMat.uniforms.uCut.value = 2; iceTopMat.uniforms.uCX.value = CX; iceTopMat.uniforms.uCZ.value = CZ;
  const iceTop = new THREE.Mesh(heightGeo(2400, 2400, 240, 240, 0, 0, (x, z) => 0.5 * (f2(x / 40, z / 40) - 0.5) + 0.25 * (f2(x / 9, z / 9) - 0.5)), iceTopMat); BLOCK.add(iceTop);
  // faces de la coupe (roche + glace), la hauteur de la glace suit uIce
  const faceUni = { ...ENV, uIce: { value: ICE_H } };
  const mkFace = (axis) => { const N = 900, pos = [], top = [], bedA = [], idx = [];
    for (let i = 0; i <= N; i++) { const s = (CX - 240) + i * 240 / N; const x = axis === 'x' ? CX : s, z = axis === 'x' ? s : CZ; const b = bedH(x, z);
      for (let j = 0; j < 4; j++) { pos.push(x, b, z); top.push(j); bedA.push(b); } }
    for (let i = 0; i < N; i++) { const a = i * 4, c = a + 4; idx.push(a, c, a + 1, a + 1, c, c + 1, a + 2, c + 2, a + 3, a + 3, c + 2, c + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1)); g.setAttribute('aBed', new THREE.Float32BufferAttribute(bedA, 1)); g.setIndex(idx);
    const nrm = axis === 'x' ? V3(1, 0, 0) : V3(0, 0, 1);
    return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...faceUni, uNrm: { value: nrm } }, side: THREE.DoubleSide,
      vertexShader: `attribute float aTop; attribute float aBed; uniform float uIce; uniform vec3 uNrm; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vKind;
        void main(){ vec3 p = position; float y;
          if (aTop < 0.5) { y = ${BASE.toFixed(1)}; vKind = 0.0; } else if (aTop < 1.5) { y = aBed; vKind = 0.0; } else if (aTop < 2.5) { y = aBed; vKind = 1.0; } else { y = max(aBed, uIce); vKind = 1.0; }
          p.y = y; vP = p; vN = uNrm; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: NOISE + ENVG + `uniform float uIce; varying float vKind;
        void main(){ vec3 N = normalize(vN); vec3 w = vW * 9.0; float det = fbm(w * 0.08); float fine = noise(w * 0.6);
          vec3 c;
          if (vKind > 0.5) { float depth = uIce - vW.y; float str = fbm(vec3(w.x * 0.02 + w.z * 0.02, vW.y * 2.2, 1.0));
            vec3 ice = mix(vec3(0.66, 0.72, 0.78), vec3(0.13, 0.25, 0.36), smoothstep(0.0, 18.0, depth)) * (0.8 + 0.35 * str) * (0.92 + 0.12 * det);
            ice = mix(ice, ice * vec3(0.8, 0.88, 1.0), smoothstep(0.55, 0.65, str) * 0.5);
            vec3 Nb = bumpN(vW, N, det * 0.6 + str * 0.4, 0.4); float ndl = max(dot(Nb, uL), 0.0);
            c = ice * (uAmb * 1.1 + uLC * ndl * 0.6) + vec3(0.02, 0.08, 0.13) * 0.4;
            c += uLC * pow(max(dot(Nb, normalize(uL + normalize(cameraPosition - vW))), 0.0), 90.0) * 0.12; }
          else { float str = fbm(vec3(w.x * 0.01, vW.y * 0.9, w.z * 0.01));
            vec3 rock = mix(vec3(0.07, 0.065, 0.06), vec3(0.26, 0.23, 0.2), str) * (0.65 + 0.5 * det) * (0.9 + 0.2 * fine);
            vec3 Nb = bumpN(vW, N, det * 0.8 + str, 0.5); float ndl = max(dot(Nb, uL), 0.0);
            c = rock * (uAmb + uLC * ndl * 0.8); c *= 0.15 + 0.85 * smoothstep(-30.0, 2.0, vW.y); }
          gl_FragColor = vec4(fogit(c), 1.0); }` })); };
  const faceX = mkFace('x'), faceZ = mkFace('z'); BLOCK.add(faceX, faceZ);
  // « mont Blanc » de comparaison, posé à côté de la coupe (même hauteur que la glace la plus épaisse)
  const MB = new THREE.Group(); BLOCK.add(MB); MB.position.set(CX + 13, 0, CZ - 44);
  const mbH = (x, z) => { const r = Math.hypot(x, z); const k = Math.exp(-r * r / (2 * 6.5 * 6.5)); return r > 11 ? -4 * smooth(11, 14, r) : ICE_H * k * (0.82 + 0.3 * ridge(x / 5 + 2, z / 5)) + 0.4 * (f2(x / 2, z / 2) - 0.5); };
  const mbMat = rockMat(14); mbMat.uniforms.uSnowH.value = 14;
  const mb = new THREE.Mesh(heightGeo(30, 30, 200, 200, 0, 0, mbH), mbMat); MB.add(mb);
  // avion radar
  const PLANE = new THREE.Group(); BLOCK.add(PLANE);
  { const body = new THREE.MeshPhysicalMaterial({ color: 0xc9ccd0, roughness: 0.35, metalness: 0.4, clearcoat: 0.6 }); const red = new THREE.MeshStandardMaterial({ color: 0xb8361f, roughness: 0.5 });
    const fus = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.9, 6, 16).rotateZ(Math.PI / 2), body); PLANE.add(fus);
    const wing = new THREE.Mesh(new E.RoundedBoxGeometry(0.28, 0.025, 1.5, 2, 0.01), body); wing.position.set(0.05, 0.02, 0); PLANE.add(wing);
    const tail = new THREE.Mesh(new E.RoundedBoxGeometry(0.16, 0.02, 0.5, 2, 0.008), body); tail.position.set(-0.52, 0.03, 0); PLANE.add(tail);
    const fin = new THREE.Mesh(new E.RoundedBoxGeometry(0.16, 0.24, 0.02, 2, 0.008), red); fin.position.set(-0.53, 0.14, 0); PLANE.add(fin);
    [-0.4, 0.4].forEach(z => { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 12).rotateZ(Math.PI / 2), red); e.position.set(0.14, -0.02, z); PLANE.add(e); }); }
  const blockLook = (mode, ice = ICE_H, cut = true) => { // 'day' | 'gold' | 'night'
    E.renderer.toneMappingExposure = 0.92; setStars(0);
    if (mode === 'gold') { setEnv({ L: V3(0.75, 0.32, 0.45), LC: [1.5, 1.08, 0.75], amb: [0.22, 0.28, 0.4], fog: [0.68, 0.66, 0.68], fogD: [80, 900] }); setSky({ day: 1, warm: 0.55, haze: [0.8, 0.74, 0.72] }); }
    else if (mode === 'night') { setEnv({ L: V3(0.2, 0.5, 0.3), LC: [0.10, 0.12, 0.18], amb: [0.05, 0.07, 0.12], fog: [0.02, 0.03, 0.06], fogD: [200, 1000] }); setSky({ day: 0, milky: 1 }); setStars(1); }
    else { setEnv({ L: V3(0.6, 0.45, 0.5), LC: [1.3, 1.2, 1.08], amb: [0.3, 0.37, 0.48], fog: [0.72, 0.77, 0.84], fogD: [100, 1000] }); setSky({ day: 1, warm: 0.08, haze: [0.76, 0.81, 0.87] }); }
    iceTopMat.uniforms.uH.value = ice; faceUni.uIce.value = ice; iceTopMat.uniforms.uCut.value = cut ? 2 : 0; faceX.visible = faceZ.visible = cut; MB.visible = false; PLANE.visible = false;
    bedMat.uniforms.uWet.value = 0; iceTopMat.uniforms.uMelt.value = 0; followSky(); };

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

  // ======================= SUN : le Soleil (rayon 10) =======================
  const SUNG = new THREE.Group(); scene.add(SUNG);
  const sunUni = { uT: { value: 0 }, uOn: { value: 1 } };
  const sunMat = new THREE.ShaderMaterial({ uniforms: sunUni, vertexShader: VS,
    fragmentShader: NOISE + `uniform float uT; uniform float uOn; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 p = normalize(vP); vec3 V = normalize(cameraPosition - vW); float mu = max(dot(normalize(vN), V), 0.0);
        vec3 q = p * 22.0 + vec3(0.0, uT * 0.06, uT * 0.04); float g = fbm(q + fbm(q * 0.5) * 1.5); float cell = noise(p * 90.0 + uT * 0.3);
        float gran = smoothstep(0.25, 0.85, g) * 0.7 + cell * 0.3;
        float spots = smoothstep(0.70, 0.74, fbm(p * 2.6 + vec3(5.0, 1.0, 2.0))) * smoothstep(0.55, 0.2, abs(p.y));
        float pen = smoothstep(0.64, 0.70, fbm(p * 2.6 + vec3(5.0, 1.0, 2.0))) * smoothstep(0.55, 0.2, abs(p.y));
        float fac = smoothstep(0.58, 0.72, fbm(p * 6.0 + 2.0));
        float limb = pow(mu, 0.5);
        vec3 hot = vec3(2.3, 1.45, 0.62), cool = vec3(1.25, 0.5, 0.12);
        vec3 c = mix(cool, hot, gran) * (0.35 + 0.65 * limb);
        c *= 1.0 - pen * 0.45; c = mix(c, vec3(0.12, 0.04, 0.01), spots * 0.92);
        c += vec3(0.9, 0.55, 0.2) * fac * pow(1.0 - mu, 2.0) * 0.7;
        c = mix(c, c * vec3(1.0, 0.55, 0.25), pow(1.0 - mu, 3.0));
        vec3 dead = vec3(0.022, 0.010, 0.005) * (0.4 + gran) * smoothstep(0.0, 0.4, uOn + 0.25) + vec3(0.004, 0.005, 0.008) * pow(1.0 - mu, 4.0);
        float alive = smoothstep(0.0, 1.0, uOn * 1.45 - pow(1.0 - limb, 1.5) * 0.45 + (g - 0.5) * 0.25);
        c = mix(dead, c * (0.6 + 0.4 * uOn), alive);
        gl_FragColor = vec4(c, 1.0); }` });
  const sunS = new THREE.Mesh(new THREE.SphereGeometry(10, 160, 80), sunMat); SUNG.add(sunS);
  // couronne : plan face caméra, jets radiaux
  const coronaMat = new THREE.ShaderMaterial({ uniforms: { uT: sunUni.uT, uOn: sunUni.uOn, uR: { value: 0.5 / 3.2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uT; uniform float uOn; uniform float uR; varying vec2 vU;
      void main(){ vec2 q = vU - 0.5; float d = length(q) / uR; float a = atan(q.y, q.x); if (d < 0.985) discard;
        float jets = fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, d * 0.6 - uT * 0.04)); float st = pow(fbm(vec3(cos(a) * 9.0, sin(a) * 9.0, 1.0)), 2.0);
        float glow = exp(-(d - 1.0) * 5.0) * 0.9 + exp(-(d - 1.0) * 1.4) * (0.10 + 0.35 * st) * (0.6 + 0.6 * jets);
        float flame = exp(-(d - 1.0) * 26.0) * (0.5 + jets);
        vec3 c = vec3(1.4, 0.75, 0.3) * glow + vec3(1.6, 0.5, 0.12) * flame;
        gl_FragColor = vec4(c * uOn * smoothstep(1.0, 0.6, length(q) * 2.0), 1.0); }` });
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), coronaMat); SUNG.add(corona);
  // protubérances : arcs de plasma
  const promMat = new THREE.ShaderMaterial({ uniforms: { uT: sunUni.uT, uOn: sunUni.uOn }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uT; uniform float uOn; varying vec2 vU; varying vec3 vP;
      void main(){ float n = fbm(vP * 1.6 + vec3(0.0, uT * 0.3, 0.0)); float a = smoothstep(0.35, 0.8, n) * sin(vU.x * 3.1416);
        gl_FragColor = vec4(vec3(1.7, 0.55, 0.15) * a * 0.9 * uOn, 1.0); }` });
  [[0.3, 0.2, 3.2, 0.25], [2.2, -0.3, 2.4, 0.2], [4.2, 0.1, 4.0, 0.3], [5.4, 0.5, 1.8, 0.16], [1.2, -0.6, 2.8, 0.22]].forEach(([ang, tilt, h, w]) => {
    const d0 = V3(Math.cos(ang), tilt, Math.sin(ang)).normalize(); const tg = new THREE.Vector3().crossVectors(d0, V3(0.2, 1, 0.1)).normalize();
    const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; const d = d0.clone().add(tg.clone().multiplyScalar((u - 0.5) * w * 2)).normalize(); pts.push(d.multiplyScalar(9.8 + Math.sin(u * Math.PI) * h)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.32, 10), promMat); SUNG.add(m); });
  const sunLook = (on) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.5 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.82; sunUni.uOn.value = on; corona.lookAt(cam.position); };

  // ======================= SOLAR : Soleil, Terre, Lune (distances non à l'échelle) =======================
  const SOLAR = new THREE.Group(); scene.add(SOLAR);
  const SP = V3(0, 0, 0), ORB = 40;  // Soleil au centre, Terre sur un cercle de rayon 70
  const sunSmall = new THREE.Mesh(new THREE.SphereGeometry(6, 96, 48), sunMat); SOLAR.add(sunSmall);
  const coronaS = new THREE.Mesh(new THREE.PlaneGeometry(38.4, 38.4), coronaMat); SOLAR.add(coronaS);
  const earthSm = new THREE.Group(); SOLAR.add(earthSm); earthSm.scale.setScalar(2.5);
  earthSm.add(new THREE.Mesh(new THREE.SphereGeometry(1.2, 96, 48), earthMat), new THREE.Mesh(new THREE.SphereGeometry(1.21, 64, 32), cloudMat), new THREE.Mesh(new THREE.SphereGeometry(1.254, 64, 32), atmoMat));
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
  const moonSm = new THREE.Mesh(new THREE.SphereGeometry(0.8, 64, 32), moonMat); SOLAR.add(moonSm);
  const earthAt = (ang) => V3(Math.cos(ang) * ORB, 0, Math.sin(ang) * ORB);
  const solarLook = (on) => { lightsOff(); scene.fog = null; setSky({ space: 1, milky: 0.6 }); setStars(1); followSky(); E.renderer.toneMappingExposure = 0.95; sunUni.uOn.value = on; coronaS.lookAt(cam.position); sunSmall.visible = coronaS.visible = true; };
  const orbitPts = (() => { const a = []; for (let i = 0; i <= 360; i++) a.push(earthAt(i / 360 * Math.PI * 2)); return a; })();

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

  // =====================================================================================
  // ÉPISODE 005 – Et si la Terre s'arrêtait de tourner ? Zones ajoutées :
  //  DEB (débris projetés vers l'est dans la ville), WAVE (tsunami géant face à la ville), DESERT (désert brûlant fissuré),
  //  MAG (champ magnétique + vent solaire autour de la Terre), BULGE (bourrelet de marée Terre–Lune)
  // =====================================================================================
  // ----------- DEB : voitures et débris (dans CITY) -----------
  const DEB = new THREE.Group(); CITY.add(DEB);
  const debs = [];
  for (let i = 0; i < 900; i++) { const car = i < 260; let x, z;
    if (car && i % 2) { const k = Math.floor(rand(i * 1.9) * 14) - 7; x = k * 42 + (rand(i * 2.3) > 0.5 ? 3 : -3); z = -560 + rand(i * 3.1) * 620; }
    else if (car) { x = -440 + rand(i * 3.7) * 500; z = (i % 4 === 0 ? -84 : -42 * (1 + Math.floor(rand(i * 2.1) * 6))) + (rand(i * 2.3) > 0.5 ? 3 : -3); }
    else if (i % 3 === 0) { x = -455 + rand(i * 4.7) * 260; z = -84 + (rand(i * 5.3) - 0.5) * 11; }
    else { x = -500 + rand(i * 4.7) * 900; z = -560 + rand(i * 5.3) * 620; }
    const s = car ? (i % 2 ? V3(1.8, 1.4, 4.3) : V3(4.3, 1.4, 1.8)) : V3(0.3 + rand(i * 6.1) * 2.2, 0.2 + rand(i * 6.7) * 1.4, 0.3 + rand(i * 7.3) * 2.2);
    debs.push({ x, z, y: cityH(x, z), s, car, v: (car ? 28 : 40) + rand(i * 8.1) * 70, vy: car ? 1 + rand(i) * 4 : 1.5 + rand(i * 9.1) * 9, sp: V3(rand(i * 1.1) - 0.5, rand(i * 1.2) - 0.5, rand(i * 1.3) - 0.5).multiplyScalar(car ? 4 : 12), delay: rand(i * 2.9) * 0.5 }); }
  const debI = new THREE.InstancedMesh(new E.RoundedBoxGeometry(1, 1, 1, 2, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.35 }), debs.length);
  { const cc = [0xd8d8d4, 0x1d2a3c, 0x8a1e1e, 0x2b2b2e, 0x9aa0a6, 0x3a4a5a, 0x6b6150]; const dc = [0x6d655a, 0x4a4540, 0x8b8070, 0x3d3a36, 0x5f4a35];
    debs.forEach((d, i) => debI.setColorAt(i, new THREE.Color(d.car ? cc[i % cc.length] : dc[i % dc.length]))); } DEB.add(debI);
  const dust = mkSmoke(2600, 0x8d8273, 0.55); CITY.add(dust);
  const updDeb = (u) => { debs.forEach((d, i) => { const w = Math.max(0, u - d.delay); const fly = w * w / (w + 0.6);
      let y = d.y + d.s.y / 2 + Math.max(0, d.vy * fly - 4.9 * fly * fly * 0.5); EU.set(d.sp.x * fly, d.sp.y * fly, d.sp.z * fly); Q.setFromEuler(EU);
      M.compose(V3(d.x + d.v * fly, y, d.z), Q, d.s); debI.setMatrixAt(i, M); }); debI.instanceMatrix.needsUpdate = true;
    const n = dust.userData.n; for (let i = 0; i < n; i++) { const ph = (rand(i * 1.7) + Math.max(0, u) * 0.35) % 1; const x = (i % 2 ? -480 : -700) + ph * (i % 2 ? 500 : 1400), z = i % 2 ? -84 + (rand(i * 2.9) - 0.5) * 14 : -620 + rand(i * 2.9) * 700;
      dust.userData.set(i, V3(x, cityH(x, z) + rand(i * 3.3) * (i % 2 ? 7 : 18) * (0.3 + ph), z), (i % 2 ? 3 : 6) + rand(i * 4.1) * (i % 2 ? 6 : 14), clamp(u * 1.6) * (0.5 + 0.5 * rand(i * 5.5)) * Math.sin(ph * Math.PI)); }
    dust.userData.done(); };

  // ----------- vent dans la forêt : poussière et feuilles qui filent vers l'est -----------
  const leaves = mkSmoke(2200, 0x6e5a3c, 0.6); FOREST.add(leaves);
  const updLeaves = (t, a) => { const n = leaves.userData.n; for (let i = 0; i < n; i++) { const ph = (rand(i * 1.3) + t * (0.35 + rand(i * 2.1) * 0.3)) % 1; const x = -200 + ph * 400, z = -10 - rand(i * 3.7) * 160;
      leaves.userData.set(i, V3(x, fH(x, z) + rand(i * 4.9) * 22 + Math.sin(t * 5 + i) * 1.5, z), i % 3 ? 0.5 + rand(i) * 1.2 : 5 + rand(i * 7) * 10, a * (i % 3 ? 0.9 : 0.35) * Math.sin(ph * Math.PI)); }
    leaves.userData.done(); };

  // ----------- WAVE : tsunami (dans CITY, avance vers la côte, z décroissant) -----------
  const waveMat = new THREE.ShaderMaterial({ uniforms: { ...ENV }, side: THREE.DoubleSide,
    vertexShader: `attribute float aU; varying float vU; varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vU = aU; vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG + `varying float vU;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N;
        float n1 = fbm(vec3(vW.x * 0.03, vW.y * 0.06, uT * 0.4)); float n2 = noise(vec3(vW.xy * 0.3, uT)); float st = fbm(vec3(vW.x * 0.08, vW.y * 0.6 - uT * 1.5, 2.0));
        vec3 Nb = bumpN(vW, N, n1 * 2.0 + n2 * 0.3 + st * 0.6, 0.6);
        float thin = smoothstep(0.55, 0.72, vU) * smoothstep(0.92, 0.8, vU);
        vec3 body = mix(vec3(0.008, 0.025, 0.035), vec3(0.03, 0.12, 0.12), thin) * (0.7 + 0.5 * n1);
        float back = clamp(dot(V, -uL) * 0.5 + 0.5, 0.0, 1.0); body += vec3(0.02, 0.10, 0.09) * thin * back * 0.4; float drip = smoothstep(0.55, 0.8, fbm(vec3(vW.x * 0.25, vW.y * 0.02 - uT * 0.8, 4.0))) * smoothstep(0.78, 0.9, vU);
        vec3 R = reflect(-V, Nb); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(Nb, V), 0.0), 5.0);
        vec3 skyc = mix(uFog, vec3(0.2, 0.3, 0.45), smoothstep(0.0, 0.5, R.y));
        vec3 c = mix(body, skyc * 0.7, fr * 0.75) + uLC * pow(max(dot(R, uL), 0.0), 120.0) * 0.8;
        float foam = smoothstep(0.70, 0.76, vU + (st - 0.5) * 0.1) * smoothstep(0.82, 0.78, vU) * smoothstep(0.4, 0.7, st + 0.15);
        foam = max(foam, smoothstep(0.975, 0.995, vU + (n1 - 0.5) * 0.04)); foam = max(foam, smoothstep(0.6, 0.85, st) * 0.25 * thin * step(vU, 0.9));
        vec3 fc = vec3(0.86, 0.9, 0.92) * (uAmb * 1.4 + uLC * (0.4 + 0.6 * max(dot(Nb, uL), 0.0)));
        c = mix(c, fc, clamp(max(foam, drip * 0.45), 0.0, 1.0));
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  const WAVE = (() => { const prof = new THREE.SplineCurve([[0, 260], [0.32, 110], [0.78, 34], [1.0, 8], [0.93, -6], [0.72, -11], [0.42, -5], [0.0, 10]].map(([y, z]) => new THREE.Vector2(z, y)));
    const NX = 360, NU = 70; const pos = [], uu = [], idx = [];
    for (let i = 0; i <= NX; i++) { const x = -1600 + i / NX * 3200; const H = 52 * (0.75 + 0.45 * f2(x / 260 + 3, 1.7)) * (1 - 0.6 * Math.pow(Math.abs(x) / 1600, 3));
      for (let j = 0; j <= NU; j++) { const u = j / NU; const p = prof.getPoint(u); pos.push(x, p.y * H, p.x * (0.6 + 0.4 * H / 52) + 8 * Math.sin(x * 0.004)); uu.push(u); } }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NU; j++) { const a = i * (NU + 1) + j, b = a + NU + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, waveMat); CITY.add(m); return m; })();
  const spray = mkSmoke(2400, 0xdfe6ea, 0.5); CITY.add(spray);
  const updWave = (z, t) => { WAVE.position.set(0, 0, z); WAVE.visible = true; const n = spray.userData.n;
    for (let i = 0; i < n; i++) { const x = -900 + rand(i * 1.3) * 1800; const H = 52 * (0.75 + 0.45 * f2(x / 260 + 3, 1.7)); const ph = (rand(i * 2.7) + t * 0.5) % 1; const crest = i % 2 === 0;
      const p = crest ? V3(x + Math.sin(i) * 4, H * (0.95 + ph * 0.5), z + 4 - ph * 22) : V3(x, ph * 10, z - 8 - ph * 25 * rand(i * 3.3));
      spray.userData.set(i, p, (crest ? 8 : 14) + ph * 18, (crest ? 0.55 : 0.75) * Math.sin(ph * Math.PI)); } spray.userData.done(); };

  // ----------- DESERT : plaine brûlante, sol craquelé, dunes au loin (1 u = 1 m) -----------
  const DESERT = new THREE.Group(); scene.add(DESERT); DESERT.position.set(-6000, 0, 0);
  const DO = DESERT.position;
  const dH = (x, z) => 0.4 * (f2(x / 30, z / 30) - 0.5) + 26 * Math.pow(Math.max(0, f2(x / 220 + 5, z / 220) - 0.42), 1.4) * smooth(-120, -320, z) + 60 * smooth(-500, -900, z) * ridge(x / 300, z / 300);
  const dMat = new THREE.ShaderMaterial({ uniforms: { ...ENV }, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `
      vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float vor(vec2 x){ vec2 n = floor(x), f = fract(x); float m1 = 8.0, m2 = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = h2(n + g); vec2 r = g + o - f; float d = dot(r, r); if (d < m1) { m2 = m1; m1 = d; } else if (d < m2) m2 = d; } return sqrt(m2) - sqrt(m1); }
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; float det = fbm(vec3(q * 0.08, 1.0)); float fine = noise(vec3(q * 4.0, 2.0)); float big = fbm(vec3(q * 0.006, 3.0));
        float cr = vor(q * 0.55 + vec2(fbm(vec3(q * 0.2, 5.0)) * 1.5)); float crack = 1.0 - smoothstep(0.02, 0.09, cr);
        float flat0 = smoothstep(-140.0, -60.0, vW.z - ${DO.z.toFixed(1)});
        vec3 clay = mix(vec3(0.46, 0.33, 0.21), vec3(0.62, 0.48, 0.32), det) * (0.85 + 0.25 * fine);
        vec3 sand = mix(vec3(0.58, 0.40, 0.22), vec3(0.74, 0.55, 0.33), big) * (0.9 + 0.15 * fine);
        float rip = sin(dot(q, vec2(0.6, 0.8)) * 1.6 + fbm(vec3(q * 0.03, 7.0)) * 8.0) * 0.5 + 0.5;
        vec3 col = mix(sand, clay, flat0); col = mix(col, col * 0.35, crack * flat0);
        vec3 Nb = bumpN(vW, N, det * 0.4 + fine * 0.05 + (1.0 - flat0) * rip * 0.12 - crack * flat0 * 0.25 + cr * 0.15 * flat0, 0.8);
        float ndl = max(dot(Nb, uL), 0.0); vec3 c = col * (uAmb + uLC * ndl);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  { const g = heightGeo(3000, 3000, 400, 400, 0, -600, dH); g.translate(DO.x, 0, DO.z); const m = new THREE.Mesh(g, dMat); m.position.set(-DO.x, 0, -DO.z); DESERT.add(m); }
  // rochers et arbres morts
  { const rm = rockMat(1.5); for (let i = 0; i < 60; i++) { const x = (rand(i * 3.1) - 0.5) * 300, z = -20 - rand(i * 4.3) * 280; const s = 0.4 + Math.pow(rand(i * 5.9), 3) * 4;
      const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const v = V3(p.getX(k), p.getY(k), p.getZ(k)); v.multiplyScalar(0.75 + 0.5 * f2(v.x * 2 + i, v.z * 2 + v.y)); p.setXYZ(k, v.x, v.y * 0.6, v.z); } g.computeVertexNormals();
      const m = new THREE.Mesh(g, rm); m.scale.setScalar(s); m.position.set(x, dH(x, z) + s * 0.15, z); m.rotation.y = rand(i) * 6; DESERT.add(m); } }
  { const wm = new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.95 }); [[-14, -38], [22, -70], [-40, -110]].forEach(([x, z], j) => { const tr = new THREE.Group();
      const mk = (a, b, r) => { const c = new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(V3(0.3, 0, 0.2)), b]); tr.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, r, 6), wm)); };
      mk(V3(0, 0, 0), V3(0.3, 3.4, 0), 0.22); for (let k = 0; k < 6; k++) { const y = 1.8 + rand(k + j * 9) * 1.5, a = rand(k * 3 + j) * 6.28; mk(V3(0.2, y, 0), V3(Math.cos(a) * 1.8, y + 1 + rand(k) * 0.8, Math.sin(a) * 1.8), 0.07); }
      tr.position.set(x, dH(x, z) - 0.1, z); tr.scale.setScalar(1.3 + j * 0.3); DESERT.add(tr); }); }
  const desertLook = () => { E.renderer.toneMappingExposure = 0.9; setStars(0); setEnv({ L: V3(0.2, 0.85, -0.45), LC: [1.6, 1.38, 1.1], amb: [0.36, 0.32, 0.28], fog: [0.8, 0.7, 0.58], fogD: [150, 1300], key: 1.6 });
    setSky({ day: 1, warm: 0.25, haze: [0.86, 0.76, 0.62], sun: V3(0.2, 0.85, -0.45).normalize() }); followSky(); };

  // ----------- MAG : champ magnétique (tubes lumineux) + vent solaire -----------
  const MAG = new THREE.Group(); EARTH.add(MAG);
  const fieldMat = new THREE.ShaderMaterial({ uniforms: { uOp: { value: 0.5 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aS; varying float vS; void main(){ vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uOp; uniform float uT; varying float vS; void main(){ float pulse = 0.55 + 0.45 * smoothstep(0.7, 1.0, sin(vS * 40.0 - uT * 3.0)); gl_FragColor = vec4(vec3(0.35, 0.6, 1.0) * uOp * pulse * smoothstep(0.0, 0.08, vS) * smoothstep(1.0, 0.92, vS), 1.0); }` });
  [1.8, 2.6, 3.8, 5.4].forEach((Lr, li) => { for (let k = 0; k < 8; k++) { const ph = k / 8 * Math.PI * 2 + li * 0.3; const pts = [];
      const lat0 = Math.acos(Math.sqrt(1.02 / Lr)); for (let i = 0; i <= 80; i++) { const la = -lat0 + 2 * lat0 * i / 80; const r = Lr * R * Math.cos(la) ** 2; pts.push(V3(Math.cos(la) * Math.cos(ph) * r, Math.sin(la) * r, Math.cos(la) * Math.sin(ph) * r)); }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.035 + li * 0.01, 5); const s = new Float32Array(g.attributes.position.count); for (let i = 0; i < s.length; i++) s[i] = Math.floor(i / 6) / 120; g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); MAG.add(new THREE.Mesh(g, fieldMat)); } });
  const sunGlow = new THREE.Group(); scene.add(sunGlow); sunGlow.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), sunMat)); const sunCor = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), coronaMat); sunGlow.add(sunCor);
  const solarWind = (t, f, sunDir) => { // f = force du champ (1 = normal) ; particules venues du Soleil, déviées par la magnétopause
    const s = lerp(1.25, 6.5, f) * R; const ax = sunDir.clone().normalize(); const b1 = new THREE.Vector3().crossVectors(ax, V3(0, 1, 0)).normalize(), b2 = new THREE.Vector3().crossVectors(ax, b1);
    for (let i = 0; i < 2600; i++) { const ph = (rand(i * 1.7) + t * (0.22 + 0.08 * rand(i * 2.2))) % 1; let x = 150 - ph * 260; const a = rand(i * 3.3) * 6.283; let rr = Math.sqrt(rand(i * 4.4)) * 9 * R;
      if (x < s + 4) { const rb = Math.sqrt(Math.max(0, (s - x) * 2.2 * s)); if (rr < rb) { if (f > 0.4 || rand(i * 9.9) > 0.5) rr = rb + (rr / rb) * 2; } }
      if (rr < R * 1.02 && x < R * 1.1 && x > -R) continue; const p = ax.clone().multiplyScalar(x).add(b1.clone().multiplyScalar(Math.cos(a) * rr)).add(b2.clone().multiplyScalar(Math.sin(a) * rr));
      if (p.distanceTo(cam.position) < 25) continue; const hit = f < 0.4 && rr < R * 1.6 && x < R * 1.6 && x > 0; E.dot(p, hit ? 0.1 : 0.08, hit ? 0xff7a50 : new THREE.Color(1.0, 0.8, 0.55).multiplyScalar(0.9 * Math.sin(ph * Math.PI))); } };

  // ----------- BULGE : bourrelet de marée (Terre du système SOLAR) -----------
  const bulgeMat = new THREE.ShaderMaterial({ uniforms: { uOp: { value: 0.4 }, uSun: { value: V3(1, 0, 0) } }, transparent: true, depthWrite: false, vertexShader: VS,
    fragmentShader: `uniform float uOp; uniform vec3 uSun; varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN); float rim = pow(1.0 - abs(dot(N, V)), 2.0);
      float lit = smoothstep(-0.2, 0.4, dot(N, normalize(uSun))); gl_FragColor = vec4(vec3(0.25, 0.55, 0.95) * (0.3 + lit), uOp * (0.15 + rim * 0.85)); }` });
  const bulge = new THREE.Mesh(new THREE.SphereGeometry(1.2, 64, 32), bulgeMat); earthSm.add(bulge);
  const oblate = new THREE.Mesh(new THREE.SphereGeometry(R * 1.004, 128, 64), bulgeMat.clone()); oblate.scale.set(1.018, 0.975, 1.018); EARTH.add(oblate);

  // ======================= helpers =======================
  const GROUPS = { EARTH, ICE, BLOCK, MTN, CITY, SUNG, SOLAR, MOON, FOREST, DESERT };
  const show = (...names) => { for (const k in GROUPS) GROUPS[k].visible = names.includes(k); water.visible = names.includes('ICE') || names.includes('CITY'); sky.visible = true; };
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
  const thermo = (t, t0, t1, v0, v1, y = 470, a = 1) => { const v = Math.round(lerp(v0, v1, easeIO(smooth(t0, t1, t)))); label(540, y, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' °C', a, 50, v < -20 ? '#bfe4ff' : (v > 35 ? '#ffd0a0' : '#ffffff')); };
  // rotation de la Terre : vitesse w (rad/s) intégrée, arrêt brutal à tStop (durée d)
  const spinAng = (t, w, tStop, d = 0.25) => { if (t < tStop) return w * t; const u = Math.min(t - tStop, d); return w * tStop + w * (u - u * u / (2 * d)); };
  const eqPts = (lat, n = 240) => { const a = []; for (let i = 0; i <= n; i++) { const o = i / n * Math.PI * 2; a.push(V3(Math.cos(lat * DEG) * Math.sin(o), Math.sin(lat * DEG), Math.cos(lat * DEG) * Math.cos(o)).multiplyScalar(R * 1.004)); } return a; };
  const EQ = eqPts(0), LAT49 = eqPts(49);
  const runners = (t, lat, n, col, spd) => { for (let i = 0; i < n; i++) { const o = i / n * Math.PI * 2 + t * spd; for (let k = 0; k < 6; k++) { const oo = o - k * 0.012;
      E.dot(V3(Math.cos(lat * DEG) * Math.sin(oo), Math.sin(lat * DEG), Math.cos(lat * DEG) * Math.cos(oo)).multiplyScalar(R * 1.006), 0.07 * (1 - k / 7), new THREE.Color(col).multiplyScalar(1 - k / 6)); } } };
  // ciel/lumière d'un soleil qui tourne autour du paysage (a = angle, 0 = lever à l'est)
  const sunCycle = (a, base = 'mtn') => { const s = Math.sin(a); const L0 = V3(Math.cos(a) * 0.85, s, -0.45 + 0.2 * Math.cos(a)).normalize(); const day = smooth(-0.12, 0.25, s); const warm = smooth(0.5, 0.05, Math.abs(s)) * day;
    setEnv({ L: L0.y < 0.02 ? V3(L0.x, 0.02, L0.z) : L0, LC: [lerp(0.15, 1.35, day) + warm * 0.3, lerp(0.17, 1.22, day) - warm * 0.2, lerp(0.26, 1.08, day) - warm * 0.5], amb: [lerp(0.035, 0.28, day), lerp(0.045, 0.33, day), lerp(0.075, 0.44, day)],
      fog: [lerp(0.02, 0.68, day) + warm * 0.15, lerp(0.025, 0.73, day), lerp(0.045, 0.8, day) - warm * 0.2], fogD: [260, 1800], key: lerp(0.15, 1.6, day) });
    setSky({ day, warm: warm * 1.2, milky: 0.9, sun: L0, haze: [0.72 + warm * 0.15, 0.78 - warm * 0.1, 0.86 - warm * 0.3] }); setStars(1 - day); followSky(); };


  // =====================================================================================
  // ÉPISODE 006 – Et si Internet s'arrêtait ? Zones ajoutées :
  //  NET (câbles sous-marins lumineux sur la Terre), SEA (fonds marins : câble, ancre, filet, coupe du câble),
  //  DESK (bureau de nuit : téléphone, terminal de paiement, billets, ordinateur de 1989), SATS (satellites GPS)
  // =====================================================================================
  const f32 = Math.fround;
  const frc = x => f32(x - Math.floor(x));
  const hashJ = (x, y, z) => { x = f32(frc(f32(f32(x * 0.3183099) + 0.1)) * 17); y = f32(frc(f32(f32(y * 0.3183099) + 0.1)) * 17); z = f32(frc(f32(f32(z * 0.3183099) + 0.1)) * 17);
    return frc(f32(f32(f32(x * y) * z) * f32(f32(x + y) + z))); };
  const noiseJ = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); const h = (a, b, c) => hashJ(ix + a, iy + b, iz + c);
    return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), fx), lerp(h(0, 1, 0), h(1, 1, 0), fx), fy), lerp(lerp(h(0, 0, 1), h(1, 0, 1), fx), lerp(h(0, 1, 1), h(1, 1, 1), fx), fy), fz); };
  const fbmJ = (x, y, z) => { let a = 0.5, s = 0; for (let i = 0; i < 6; i++) { s += a * noiseJ(x, y, z); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; } return s; };
  const isLand = (p) => { const q = fbmJ(p.x * 4 + 2, p.y * 4 + 2, p.z * 4 + 2); const h = fbmJ(p.x * 2.1 + 3.1 + (q - 0.5) * 0.9, p.y * 2.1 + 1.7 + (q - 0.5) * 0.9, p.z * 2.1 + 0.4 + (q - 0.5) * 0.9);
    const det = fbmJ(p.x * 11, p.y * 11, p.z * 11); if (p.y < -0.76) return true; if (p.y > 0.83) return false; return h + det * 0.03 > 0.535; };

  // ----------- NET : réseau de câbles sous-marins sur la Terre (dans spin) -----------
  const NET = new THREE.Group(); spin.add(NET);
  const cableUni = { uT: { value: 0 } };
  const mkCableMat = (col) => new THREE.ShaderMaterial({ uniforms: { uT: cableUni.uT, uOp: { value: 1 }, uCol: { value: new THREE.Color(col) }, uLen: { value: 10 }, uPh: { value: 0 }, uSpd: { value: 0.6 }, uBreak: { value: -1 }, uPulse: { value: 1 }, uDraw: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uOp; uniform vec3 uCol; uniform float uLen; uniform float uPh; uniform float uSpd; uniform float uBreak; uniform float uPulse; uniform float uDraw; varying float vU;
      void main(){ if (vU > uDraw) discard; float u = vU; float b = 0.0; if (uBreak >= 0.0) { if (abs(u - uBreak) < 0.018) discard; b = step(uBreak, u); }
        float ph = fract(u * uLen - uT * uSpd + uPh); float p = pow(ph, 14.0) * 2.2 + pow(ph, 3.0) * 0.25;
        float e = smoothstep(0.0, 0.03, u) * smoothstep(1.0, 0.97, u);
        vec3 c = uCol * (0.45 + p * uPulse * (1.0 - b)) ; c = mix(c, vec3(1.0, 0.25, 0.15) * 0.35, b * step(0.0, uBreak));
        gl_FragColor = vec4(c * uOp * (0.6 + 0.4 * e), 1.0); }` });
  const CABLES = [];
  { const cand = []; for (let i = 0; i < 9000 && cand.length < 900; i++) { const u = rand(i * 1.37 + 5) * 2 - 1, a = rand(i * 2.71 + 9) * 6.283, s = Math.sqrt(1 - u * u); const p = V3(Math.cos(a) * s, u, Math.sin(a) * s);
      if (Math.abs(p.y) > 0.72 || !isLand(p)) continue; let coast = false; for (let k = 0; k < 6 && !coast; k++) { const d = V3(rand(i * 3.3 + k) - 0.5, rand(i * 4.4 + k) - 0.5, rand(i * 5.5 + k) - 0.5).normalize().multiplyScalar(0.05); if (!isLand(p.clone().add(d).normalize())) coast = true; }
      if (coast) cand.push(p); }
    const slerpN = (a, b, t) => { const om = Math.acos(clamp(a.dot(b), -1, 1)); const so = Math.sin(om); return a.clone().multiplyScalar(Math.sin((1 - t) * om) / so).add(b.clone().multiplyScalar(Math.sin(t * om) / so)); };
    const cols = [0x7fd8ff, 0x9fe6ff, 0x6cc4ff, 0xa8f0e0];
    for (let i = 0; i < 4000 && CABLES.length < 150; i++) { const A = cand[Math.floor(rand(i * 7.7) * cand.length)], B = cand[Math.floor(rand(i * 8.9 + 2) * cand.length)]; if (!A || !B) continue;
      const om = Math.acos(clamp(A.dot(B), -1, 1)); if (om < 0.45 || om > 1.9) continue; let sea = 0, N = 24; for (let k = 3; k < N - 2; k++) if (!isLand(slerpN(A, B, k / N))) sea++; if (sea < (N - 5) * 0.88) continue;
      if (CABLES.some(c => c.A.distanceTo(A) < 0.08 && c.B.distanceTo(B) < 0.08)) continue;
      const pts = []; const side = new THREE.Vector3().crossVectors(A, B).normalize(); const bow = (rand(i * 3.1) - 0.5) * 0.25;
      for (let k = 0; k <= 64; k++) { const t = k / 64; const p = slerpN(A, B, t).add(side.clone().multiplyScalar(Math.sin(t * Math.PI) * bow + Math.sin(t * Math.PI * 3 + i) * 0.012)).normalize(); pts.push(p.multiplyScalar(R * 1.0022)); }
      const curve = new THREE.CatmullRomCurve3(pts); const mat = mkCableMat(cols[i % 4]); mat.uniforms.uLen.value = 2 + om * 5; mat.uniforms.uPh.value = rand(i * 9.3); mat.uniforms.uSpd.value = 0.35 + rand(i * 2.2) * 0.4;
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.011, 5, false), mat); NET.add(m); CABLES.push({ A, B, m, mat, curve, om }); }
    // pastilles d'atterrissement
  }
  const landDots = (a, rk = 1) => { CABLES.forEach((c, i) => { if (i / CABLES.length > rk) return; [c.A, c.B].forEach(p => E.dot(spin.localToWorld(p.clone().multiplyScalar(R * 1.004)), 0.035, new THREE.Color(0x9fe6ff).multiplyScalar(0.8 * a))); }); };
  const netSet = (o = {}) => { NET.visible = true; const n = CABLES.length; const vis = o.count ?? n; CABLES.forEach((c, i) => { c.m.visible = i < vis; c.mat.uniforms.uOp.value = (o.op ?? 1) * (o.dim && o.dim(i) !== undefined ? o.dim(i) : 1); c.mat.uniforms.uBreak.value = -1; c.mat.uniforms.uPulse.value = o.pulse ?? 1; c.mat.uniforms.uDraw.value = o.draw ? o.draw(i) : 1; }); };
  const cableWorld = (c, u) => spin.localToWorld(c.curve.getPoint(u).clone());
  // trois câbles « parallèles » choisis pour le plan du rebondissement : ceux dont le milieu est le plus proche d'une direction donnée
  const pickNear = (dir, k = 3) => CABLES.map((c, i) => ({ i, d: c.curve.getPoint(0.5).clone().normalize().distanceTo(dir) })).sort((a, b) => a.d - b.d).slice(0, k).map(o => o.i);

  // ----------- villes : impulsions de données le long des rues (dans CITY) -----------
  const cityPulses = (t, a, n = 900) => { for (let i = 0; i < n; i++) { const alongX = i % 2 === 0; const k = Math.floor(rand(i * 1.9) * 26) - 15; const ph = (rand(i * 2.7) + t * (0.08 + rand(i * 3.1) * 0.12)) % 1;
      const s = -620 + ph * 900; const x = alongX ? s : k * 42, z = alongX ? -k * 42 - 6 : s - 300; if (z > COAST_Z - 30) continue;
      for (let j = 0; j < 4; j++) { const off = j * 2.2; E.dot(V3(alongX ? x - off : x, cityH(x, z) + 0.6, alongX ? z : z - off), 1.5 * (1 - j / 5), new THREE.Color(i % 5 ? 0x6fd0ff : 0xffd38a).multiplyScalar(a * (1 - j / 4) * 0.75)); } } };

  // ----------- SEA : fonds marins (1 u = 1 m), loin de tout -----------
  const SEA = new THREE.Group(); scene.add(SEA); SEA.position.set(0, 0, 0); const SO = SEA.position;
  const seaUniS = { ...ENV, uCaus: { value: 1 } };
  const sbH = (x, z) => 0.04 * Math.sin(x * 2.1 + Math.sin(z * 0.7) * 1.5) * (0.5 + 0.5 * f2(x / 5, z / 5)) + 1.4 * (f2(x / 30 + 3, z / 30) - 0.5) + 3 * (f2(x / 120, z / 120) - 0.5);
  const sbMat = new THREE.ShaderMaterial({ uniforms: seaUniS, vertexShader: VS,
    fragmentShader: NOISE + ENVG + `uniform float uCaus;
      void main(){ vec3 N = normalize(vN); vec2 q = vW.xz; float det = fbm(vec3(q * 1.2, 1.0)); float fine = noise(vec3(q * 4.0, 2.0)); float big = fbm(vec3(q * 0.06, 3.0));
        float rip = sin(q.x * 6.0 + fbm(vec3(q * 0.4, 5.0)) * 6.0) * 0.5 + 0.5;
        vec3 sand = mix(vec3(0.42, 0.38, 0.30), vec3(0.58, 0.53, 0.42), det) * (0.8 + 0.3 * fine);
        float rock = smoothstep(0.62, 0.7, fbm(vec3(q * 0.35, 7.0))); vec3 rk = mix(vec3(0.12, 0.13, 0.12), vec3(0.25, 0.26, 0.22), det) * (0.7 + 0.5 * fine);
        float weed = smoothstep(0.6, 0.75, fbm(vec3(q * 0.8, 9.0))) * (1.0 - rock); vec3 col = mix(sand, rk, rock); col = mix(col, vec3(0.12, 0.2, 0.1) * (0.7 + 0.6 * fine), weed * 0.6);
        col *= 0.85 + 0.25 * big;
        float bk = 0.45 * (1.0 - smoothstep(1.5, 5.0, length(cameraPosition - vW))); vec3 Nb = bk > 0.01 ? bumpN(vW, N, rip * 0.03 + det * 0.06 + rock * det * 0.25, bk) : N;
        float ndl = max(dot(Nb, uL), 0.0);
        vec2 cq = q * 1.3; float c1 = noise(vec3(cq, uT * 0.6)); float c2 = noise(vec3(cq * 1.7 + 4.0, uT * 0.8));
        float caus = pow(1.0 - abs(c1 - c2), 7.0) * 0.9 * uCaus * (0.6 + 0.4 * noise(vec3(q * 0.5, uT * 0.2)));
        vec3 c = col * (uAmb * 1.2 + uLC * ndl * (0.55 + caus));
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  SEA.add(new THREE.Mesh(heightGeo(400, 400, 400, 400, 0, -120, sbH), sbMat));
  // câble posé sur le fond (axe x, z = 0), déformable : uHook = (x de l'accroche, hauteur, déport z, largeur)
  const cabR = 0.016;
  const cabUni = { uHook: { value: new THREE.Vector4(0, 0, 0, 1) }, uCut: { value: 0 } };
  const cableSeaMat = new THREE.ShaderMaterial({ uniforms: { ...ENV, ...cabUni },
    vertexShader: `uniform vec4 uHook; uniform float uCut; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){ vP = position; vec3 p = position; float g = exp(-pow((p.x - uHook.x) / uHook.w, 2.0)); p.y += uHook.y * g; p.z += uHook.z * g;
        vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + ENVG + `uniform float uCut;
      void main(){ vec3 N = normalize(vN); float det = fbm(vec3(vP.x * 3.0, vP.y * 40.0, vP.z * 40.0)); float sed = smoothstep(0.45, 0.8, fbm(vec3(vP.x * 1.5, vP.y * 30.0 + 2.0, vP.z * 30.0)));
        float top = smoothstep(0.2, 0.9, N.y);
        vec3 col = vec3(0.025, 0.027, 0.03) * (0.85 + 0.3 * det); col = mix(col, vec3(0.32, 0.29, 0.22) * (0.7 + 0.4 * det), sed * top * 0.7);
        float band = step(0.96, fract(vP.x * 0.5)); col = mix(col, vec3(0.5, 0.45, 0.18) * 0.6, band * 0.0);
        vec3 V = normalize(cameraPosition - vW); vec3 H = normalize(uL + V);
        vec3 Nb = bumpN(vW, N, det * 0.002 + sed * 0.002, 1.0); float ndl = max(dot(Nb, uL), 0.0);
        vec3 c = col * (uAmb * 1.4 + uLC * ndl) + uLC * pow(max(dot(Nb, H), 0.0), 50.0) * 0.12 * (1.0 - sed * 0.8) + uFog * 0.15 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
        gl_FragColor = vec4(fogit(c), 1.0); }` });
  { const pts = []; for (let i = 0; i <= 600; i++) { const x = -150 + i * 0.5; const z = 0.25 * Math.sin(x * 0.11) + 0.08 * Math.sin(x * 0.53); pts.push(V3(x, sbH(x, z) + cabR * 0.6, z)); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 2400, cabR, 14, false); SEA.add(new THREE.Mesh(g, cableSeaMat)); }
  // deuxième câble au loin (plan large)
  { const pts = []; for (let i = 0; i <= 300; i++) { const x = -150 + i; const z = -14 + 3 * Math.sin(x * 0.03); pts.push(V3(x, sbH(x, z) + cabR * 0.6, z)); }
    SEA.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, cabR * 1.2, 8, false), cableSeaMat)); }
  // rochers épars
  { const rg = new THREE.IcosahedronGeometry(1, 3); const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 0.75 + 0.5 * f2(v.x * 2 + 3, v.y * 2 + v.z * 1.3); p.setXYZ(i, v.x * k, v.y * k * 0.6, v.z * k); } rg.computeVertexNormals();
    const rm = new THREE.ShaderMaterial({ uniforms: seaUniS, vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = position; mat4 m = modelMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 w = m * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: NOISE + ENVG + `void main(){ vec3 N = normalize(vN); float det = fbm(vW * 4.0); float fine = noise(vW * 30.0); vec3 col = mix(vec3(0.08, 0.09, 0.08), vec3(0.22, 0.22, 0.19), det) * (0.7 + 0.5 * fine);
        col = mix(col, vec3(0.14, 0.22, 0.1), smoothstep(0.5, 0.9, N.y) * smoothstep(0.4, 0.7, det) * 0.7); vec3 Nb = bumpN(vW, N, det * 0.06 + fine * 0.01, 1.0);
        vec3 c = col * (uAmb * 1.2 + uLC * max(dot(Nb, uL), 0.0)); gl_FragColor = vec4(fogit(c), 1.0); }` });
    const n = 160; const ri = new THREE.InstancedMesh(rg, rm, n); for (let i = 0; i < n; i++) { const x = -60 + rand(i * 1.3) * 160, z = -70 + rand(i * 2.1) * 90; if (Math.abs(z) < 1.2) { ri.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; }
      const s = 0.15 + Math.pow(rand(i * 3.7), 3) * 2.2; EU.set(0, rand(i) * 6, 0); Q.setFromEuler(EU); M.compose(V3(x, sbH(x, z) - s * 0.2, z), Q, V3(s, s, s)); ri.setMatrixAt(i, M); } SEA.add(ri); }
  { const pg = new THREE.SphereGeometry(1, 10, 7); const pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const v = V3(pp.getX(i), pp.getY(i), pp.getZ(i)); const k = 0.8 + 0.4 * f2(v.x * 1.5 + 3, v.y * 1.5 + v.z * 1.2); pp.setXYZ(i, v.x * k, v.y * k * 0.5, v.z * k); } pg.computeVertexNormals();
    const pm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, envMapIntensity: 0.4 }); const n = 900; const pi = new THREE.InstancedMesh(pg, pm, n);
    for (let i = 0; i < n; i++) { const x = -6 + rand(i * 2.3) * 18, z = (rand(i * 3.9) - 0.5) * 5; const sc = 0.005 + Math.pow(rand(i * 5.1), 3) * 0.03; EU.set(rand(i) * 3, rand(i * 7) * 6, 0); Q.setFromEuler(EU);
      M.compose(V3(x, sbH(x, z) + sc * 0.2, z), Q, V3(sc, sc, sc)); pi.setMatrixAt(i, M); pi.setColorAt(i, new THREE.Color().setHSL(0.09 + rand(i * 9) * 0.05, 0.1, 0.22 + rand(i * 11) * 0.25)); } SEA.add(pi); }
  // rayons de lumière venus de la surface
  const rayMat = new THREE.ShaderMaterial({ uniforms: { uT: ENV.uT, uOp: { value: 0.12 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uT; uniform float uOp; varying vec2 vU; void main(){ float x = vU.x; float s = noise(vec3(x * 14.0, uT * 0.3, 1.0)) * noise(vec3(x * 5.0, uT * 0.2, 3.0));
      float a = pow(s, 1.5) * smoothstep(0.0, 0.6, vU.y) * smoothstep(1.0, 0.85, vU.y) * smoothstep(0.0, 0.2, x) * smoothstep(1.0, 0.8, x); gl_FragColor = vec4(vec3(0.55, 0.8, 0.85) * a * uOp, 1.0); }` });
  const RAYS = new THREE.Group(); SEA.add(RAYS); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 40), rayMat); m.position.set(-10 + i * 9, 18, -18 - i * 6); m.rotation.set(0, (rand(i) - 0.5) * 0.6, 0.25); RAYS.add(m); }
  // poissons (silhouettes instanciées) et neige marine
  const fishGeo = (() => { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(1, 0.35, 0.16); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x < -0.6) { p.setY(i, p.getY(i) * (1 + (-0.6 - x) * 3)); } } g.computeVertexNormals(); return g; })();
  const fishMat = new THREE.MeshPhysicalMaterial({ color: 0x8a9aa2, roughness: 0.35, metalness: 0.5, clearcoat: 0.5, envMapIntensity: 0.4 });
  const NF = 160; const fishI = new THREE.InstancedMesh(fishGeo, fishMat, NF); SEA.add(fishI);
  const updFish = (t, cx, cz) => { for (let i = 0; i < NF; i++) { const school = i % 2; const a = t * (0.05 + 0.02 * school) + rand(i * 1.9) * 0.6 + school * 2; const r = 18 + school * 10 + rand(i * 2.3) * 4;
      const x = cx + Math.cos(a) * r + (rand(i * 3.3) - 0.5) * 5, z = cz - 20 + Math.sin(a) * r * 0.5 + (rand(i * 4.4) - 0.5) * 4, y = 3 + school * 3 + (rand(i * 5.5) - 0.5) * 3 + Math.sin(t + i) * 0.2;
      EU.set(0, -a - Math.PI / 2 * 0 + Math.PI, Math.sin(t * 6 + i) * 0.08); Q.setFromEuler(EU); const s = 0.18 + rand(i * 6.6) * 0.12; M.compose(V3(x, y, z), Q, V3(s, s, s)); fishI.setMatrixAt(i, M); } fishI.instanceMatrix.needsUpdate = true; };
  const marineSnow = (t, n = 1400, box = 6, col = 0x5a7a80) => { const c = cam.position; const B = box * 2; const md = v => ((v % B) + B) % B;
    for (let i = 0; i < n; i++) { const x = c.x - box + md(rand(i * 1.31) * B + Math.sin(t * 0.3 + i) * 0.2 + t * 0.05), y = c.y - box + md(rand(i * 2.17) * B - t * 0.06 * (0.5 + rand(i))), z = c.z - box + md(rand(i * 3.71) * B);
      E.dot(V3(x, y, z), (0.002 + 0.004 * rand(i * 5.3)) * box / 3, col); } };
  // ancre et chaîne
  const ANCHOR = new THREE.Group(); SEA.add(ANCHOR);
  const rustTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#3b2a20'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const r = rand(i * 1.7); g.fillStyle = r > 0.66 ? 'rgba(120,58,26,0.35)' : (r > 0.33 ? 'rgba(40,30,24,0.4)' : 'rgba(90,80,70,0.25)'); const s = 2 + rand(i * 3.1) * 14; g.beginPath(); g.arc(rand(i * 2.3) * w, rand(i * 4.1) * h, s, 0, 6.3); g.fill(); } }, 1);
  const rustMat = new THREE.MeshStandardMaterial({ map: rustTex, roughness: 0.75, metalness: 0.45, color: 0xd8c0a8, envMapIntensity: 0.9 });
  { const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.6, 16), rustMat); shank.position.y = 1.3; ANCHOR.add(shank);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 12, 24), rustMat); ring.position.y = 2.75; ANCHOR.add(ring);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.1, 12, 32, Math.PI), rustMat); crown.rotation.z = Math.PI; crown.position.y = 0.9; ANCHOR.add(crown);
    [-1, 1].forEach(s => { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 4), rustMat); fl.position.set(0.9 * s, 1.05, 0); fl.rotation.set(0, Math.PI / 4, -0.25 * s); fl.scale.set(1, 1, 0.35); ANCHOR.add(fl); });
    const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 10), rustMat); stock.rotation.x = Math.PI / 2; stock.position.y = 2.45; ANCHOR.add(stock);
    const link = new THREE.TorusGeometry(0.16, 0.04, 8, 16); link.scale(1, 1.6, 1); for (let i = 0; i < 26; i++) { const l = new THREE.Mesh(link, rustMat); l.position.set(-0.4 - i * 0.36, 2.9 + i * 0.32, 0); l.rotation.set(i % 2 ? Math.PI / 2 : 0, 0, 0.85); ANCHOR.add(l); } }
  ANCHOR.scale.setScalar(0.55);
  const mud = mkSmoke(1600, 0x6a6150, 0.5); SEA.add(mud);
  const updMud = (ax, az, a, t) => { const n = mud.userData.n; for (let i = 0; i < n; i++) { const ph = (rand(i * 1.3) + t * 0.15) % 1; const x = ax + 0.6 - ph * 7 + (rand(i * 2.1) - 0.5) * 1.5, z = az + (rand(i * 3.7) - 0.5) * (1 + ph * 4);
      mud.userData.set(i, V3(x, sbH(x, z) + rand(i * 4.9) * (0.2 + ph * 1.2), z), 0.25 + ph * 1.4, a * 0.5 * (0.4 + 0.6 * rand(i * 5.1)) * Math.sin(ph * Math.PI)); } mud.userData.done(); };
  // filet de pêche traîné
  const NETF = (() => { const nx = 40, ny = 22, pos = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) pos.push(i * 0.35, j * 0.3, 0);
    const idx = []; const id = (i, j) => i * (ny + 1) + j; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { if (i < nx) idx.push(id(i, j), id(i + 1, j)); if (j < ny) idx.push(id(i, j), id(i, j + 1)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.base = pos.slice();
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x4f5a48, transparent: true, opacity: 0.85, fog: true })); m.userData.nx = nx; m.userData.ny = ny; SEA.add(m); return m; })();
  const updNet = (t, x0, z0, a) => { NETF.visible = a > 0.01; NETF.material.opacity = 0.8 * a; const p = NETF.geometry.attributes.position; const b = NETF.geometry.userData.base;
    for (let i = 0; i < p.count; i++) { const u = b[i * 3], v = b[i * 3 + 1]; const x = x0 + u * 0.9 + Math.sin(v * 2 + t * 1.5) * 0.15; const z = z0 - u * 0.5 + Math.sin(u * 0.8 + t) * 0.6 + v * 0.3; const y = sbH(x, z) + 0.05 + v * (0.9 - 0.3 * Math.sin(u * 0.3)) + Math.sin(u + t * 2) * 0.08;
      p.setXYZ(i, x - SO.x * 0, y, z); } p.needsUpdate = true; };
  // coupe du câble (échelle ×10 : 1 u = 10 cm), flottant au-dessus du fond
  const CUT = new THREE.Group(); SEA.add(CUT); CUT.position.set(30, 1.2, 8);
  const fibUni = { uT: { value: 0 }, uOn: { value: 1 } };
  { const L = 6; const mk = (geo, mat, x0, x1) => { const m = new THREE.Mesh(geo, mat); m.rotation.z = -Math.PI / 2; m.position.x = (x0 + x1) / 2; CUT.add(m); return m; };
    const pe = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3, envMapIntensity: 0.5 });
    const pe2 = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.4 });
    const steel = new THREE.MeshPhysicalMaterial({ color: 0x9aa0a6, roughness: 0.28, metalness: 1, envMapIntensity: 0.9 });
    const copper = new THREE.MeshPhysicalMaterial({ color: 0xc8744a, roughness: 0.25, metalness: 1, envMapIntensity: 0.9 });
    const insul = new THREE.MeshPhysicalMaterial({ color: 0xd8d4c8, roughness: 0.5, clearcoat: 0.3, envMapIntensity: 0.5 });
    const tubeM = new THREE.MeshPhysicalMaterial({ color: 0xb8bec4, roughness: 0.2, metalness: 1, envMapIntensity: 1 });
    const gel = new THREE.MeshPhysicalMaterial({ color: 0xfff2b0, roughness: 0.05, transmission: 0.6, thickness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 0.6 });
    mk(new THREE.CylinderGeometry(0.62, 0.62, L, 48, 1, true), pe2, -L, 0); { const cap = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 48), pe2); cap.rotation.y = Math.PI / 2; CUT.add(cap); }
    mk(new THREE.CylinderGeometry(0.615, 0.615, L, 48, 1, true), pe, -L, 0);
    for (let i = 0; i < 18; i++) { const a0 = i / 18 * Math.PI * 2; const pts = []; for (let k = 0; k <= 60; k++) { const x = -L + k / 60 * (L + 0.9); const a = a0 + x * 0.55; pts.push(V3(x, Math.cos(a) * 0.5, Math.sin(a) * 0.5)); }
      CUT.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.055, 8), steel)); }
    mk(new THREE.CylinderGeometry(0.44, 0.44, L + 1.6, 40), copper, -L, 1.6);
    mk(new THREE.CylinderGeometry(0.34, 0.34, L + 2.3, 36), insul, -L, 2.3);
    mk(new THREE.CylinderGeometry(0.2, 0.2, L + 3.0, 32), tubeM, -L, 3.0);
    mk(new THREE.CylinderGeometry(0.185, 0.185, L + 3.05, 32), gel, -L, 3.05); }
  const FIB = []; const fibCols = [0x3f7bff, 0xff8a2a, 0x3fd46a, 0x9a5a2a, 0xa8a8a8, 0xf2f2f2, 0xff3b3b, 0x2a2a2a];
  const fibMat = (c) => new THREE.ShaderMaterial({ uniforms: { uT: fibUni.uT, uOn: fibUni.uOn, uC: { value: new THREE.Color(c) }, uPh: { value: rand(c % 97) } }, vertexShader: `varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ vU = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uOn; uniform vec3 uC; uniform float uPh; varying vec2 vU; varying vec3 vN; varying vec3 vV;
      void main(){ float d = max(dot(normalize(vN), normalize(vV)), 0.0); vec3 base = uC * (0.18 + 0.55 * d) + vec3(0.9) * pow(d, 30.0) * 0.25;
        float ph = fract(vU.x * 3.0 - uT * 0.9 + uPh); float p = pow(ph, 10.0) * uOn; vec3 lum = vec3(0.75, 0.95, 1.0) * p * 1.6 + vec3(0.4, 0.8, 1.0) * 0.12 * uOn;
        gl_FragColor = vec4(base + lum, 1.0); }` });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const pts = []; for (let k = 0; k <= 40; k++) { const x = -6 + k / 40 * 10.6; const out = smooth(3.0, 4.6, x); const r = 0.1 + out * 0.32;
      pts.push(V3(x, Math.cos(a) * r + Math.sin(x * 2 + i) * 0.01, Math.sin(a) * r + out * Math.sin(i * 2.1) * 0.05)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.028, 8), fibMat(fibCols[i])); CUT.add(m); FIB.push(pts[pts.length - 1]); }
  const fibTips = (a) => FIB.forEach((p, i) => { const w = CUT.localToWorld(p.clone()); E.dot(w, 0.09 + 0.03 * Math.sin(ENV.uT.value * 9 + i), new THREE.Color(0x9fe8ff).multiplyScalar(a)); });
  const seaFog = new THREE.Fog(0x000000, 1, 30);
  const seaLook = (mode = 'deep') => { E.renderer.toneMappingExposure = 1.0; setStars(0); scene.fog = null;
    if (mode === 'deep') { setEnv({ L: V3(0.25, 1, 0.3), LC: [0.32, 0.5, 0.55], amb: [0.035, 0.07, 0.085], fog: [0.012, 0.045, 0.06], fogD: [1, 26], key: 0.9, hemi: 0.5 }); scene.background.setRGB(0.012, 0.045, 0.06); seaUniS.uCaus.value = 0.5; }
    else if (mode === 'shallow') { setEnv({ L: V3(0.3, 1, 0.25), LC: [0.75, 0.95, 0.95], amb: [0.05, 0.12, 0.14], fog: [0.03, 0.13, 0.16], fogD: [2, 40], key: 1.2, hemi: 0.6 }); scene.background.setRGB(0.03, 0.13, 0.16); seaUniS.uCaus.value = 0.55; }
    L.key.color.setRGB(ENV.uLC.value.r * 1.2, ENV.uLC.value.g * 1.2, ENV.uLC.value.b * 1.2); L.key.position.copy(SO).add(V3(20, 60, 15)); L.key.target.position.copy(SO); if (!L.key.target.parent) scene.add(L.key.target); L.key.target.updateMatrixWorld();
    const bc = scene.background; seaFog.color.copy(bc); seaFog.near = ENV.uFogD.value.x; seaFog.far = ENV.uFogD.value.y; scene.fog = seaFog; };

  // ----------- DESK : intérieurs (1 u = 1 m) -----------
  const DESK = new THREE.Group(); scene.add(DESK); DESK.position.set(0, 0, 9000); const DK = DESK.position;
  const deskMat = new THREE.MeshPhysicalMaterial({ map: woodTex, color: 0xb08868, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.35 });
  { const t = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 1.6), deskMat); t.position.set(0, -0.02, 0); DESK.add(t); }
  // fenêtre floue sur la ville de nuit (bokeh)
  const bokehTex = canvasTex(1024, 768, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#04060d'); gr.addColorStop(0.6, '#0b1222'); gr.addColorStop(1, '#141826'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = rand(i * 1.3) * w, y = h * 0.35 + Math.pow(rand(i * 2.7), 0.7) * h * 0.65, r = 8 + rand(i * 3.1) * 34; const warm = rand(i * 4.3) > 0.35;
      const c = warm ? [255, 180 + rand(i) * 50, 90 + rand(i * 2) * 60] : [120, 170, 255]; const a = 0.08 + rand(i * 5.7) * 0.28; const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(${c[0]},${c[1] | 0},${c[2] | 0},${a})`); rg.addColorStop(0.8, `rgba(${c[0]},${c[1] | 0},${c[2] | 0},${a * 0.8})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); } }, 1);
  bokehTex.wrapS = bokehTex.wrapT = THREE.ClampToEdgeWrapping; bokehTex.repeat.set(1, 1);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.5), new THREE.MeshBasicMaterial({ map: bokehTex, color: 0x9a9a9a, fog: false })); win.position.set(0, 0.9, -2.6); DESK.add(win);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: 0.9 })); wall.position.set(0, 1, -2.62); DESK.add(wall); win.position.z = -2.6;
  // téléphone (posé à plat, écran vers le haut)
  const PHONE = new THREE.Group(); DESK.add(PHONE); PHONE.position.set(0, 0, 0.05); PHONE.rotation.y = 0.18;
  const scrC = document.createElement('canvas'); scrC.width = 540; scrC.height = 1170; const scrG = scrC.getContext('2d'); const scrT = new THREE.CanvasTexture(scrC); scrT.colorSpace = THREE.SRGBColorSpace; scrT.anisotropy = 8;
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const drawScreen = (mode, scroll = 0, spin = 0) => { const g = scrG, w = 540, h = 1170; g.fillStyle = '#0d0f14'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8eaf0'; g.font = '600 30px Inter'; g.textAlign = 'left'; g.fillText('21:47', 44, 62); g.textAlign = 'right';
    for (let i = 0; i < 4; i++) { g.fillStyle = mode === 'off' && i > 0 ? '#4a4d55' : '#e8eaf0'; g.fillRect(430 + i * 12, 58 - 8 - i * 6, 8, 8 + i * 6); } g.fillStyle = '#e8eaf0'; rr(g, 486, 38, 36, 20, 5); g.fill();
    g.save(); g.translate(0, -scroll); const pal = [['#ff9a5a', '#7a3cff'], ['#2ad0c0', '#1a3a8a'], ['#ffd25a', '#ff5a7a'], ['#5ab0ff', '#0a2a4a'], ['#9aff8a', '#1a6a4a']];
    for (let i = 0; i < 6; i++) { const y = 110 + i * 330; g.fillStyle = '#1a1d25'; rr(g, 24, y, 492, 310, 26); g.fill(); const p = pal[i % 5]; const gr = g.createLinearGradient(24, y + 70, 516, y + 300); gr.addColorStop(0, p[0]); gr.addColorStop(1, p[1]);
      g.fillStyle = gr; rr(g, 40, y + 74, 460, 180, 18); g.fill(); g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(40, y + 254); g.lineTo(200, y + 150); g.lineTo(300, y + 220); g.lineTo(380, y + 170); g.lineTo(500, y + 254); g.fill();
      g.fillStyle = p[0]; g.beginPath(); g.arc(70, y + 40, 22, 0, 6.3); g.fill(); g.fillStyle = '#c9ccd6'; g.fillRect(104, y + 28, 160, 12); g.fillStyle = '#6a6e7a'; g.fillRect(104, y + 46, 100, 9);
      g.fillStyle = '#8a8e9a'; g.fillRect(40, y + 272, 300, 10); g.fillRect(40, y + 290, 200, 8); }
    g.restore();
    if (mode === 'off') { g.fillStyle = 'rgba(8,9,12,0.72)'; g.fillRect(0, 90, w, h); g.fillStyle = 'rgba(30,32,40,0.96)'; rr(g, 70, 420, 400, 330, 30); g.fill();
      g.strokeStyle = '#c9ccd6'; g.lineWidth = 7; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(270, 560, 30 + i * 26, Math.PI * 1.25, Math.PI * 1.75); g.stroke(); } g.beginPath(); g.arc(270, 556, 6, 0, 6.3); g.fillStyle = '#c9ccd6'; g.fill();
      g.strokeStyle = '#ff5a5a'; g.lineWidth = 8; g.beginPath(); g.moveTo(205, 470); g.lineTo(335, 590); g.stroke();
      g.textAlign = 'center'; g.fillStyle = '#eef0f5'; g.font = '700 34px Inter'; g.fillText('Aucune connexion', 270, 650); g.fillStyle = '#9a9eaa'; g.font = '500 26px Inter'; g.fillText('Vérifie ton réseau', 270, 694);
      g.strokeStyle = '#7a7e8a'; g.lineWidth = 5; g.beginPath(); g.arc(270, 860, 26, spin, spin + 4.4); g.stroke(); }
    scrT.needsUpdate = true; };
  drawScreen('on');
  { const body = new THREE.Mesh(new E.RoundedBoxGeometry(0.074, 0.008, 0.156, 6, 0.0035), new THREE.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.25, metalness: 0.8, clearcoat: 1, envMapIntensity: 0.6 })); body.position.y = 0.004; PHONE.add(body);
    const glassTop = new THREE.Mesh(new E.RoundedBoxGeometry(0.0725, 0.0006, 0.1545, 4, 0.0003), new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.05, clearcoat: 1, envMapIntensity: 0.8 })); glassTop.position.y = 0.0082; PHONE.add(glassTop);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.147), new THREE.MeshBasicMaterial({ map: scrT, color: 0xbdbdbd, toneMapped: true })); scr.rotation.x = -Math.PI / 2; scr.position.y = 0.0087; PHONE.add(scr);
    const sh = E.P.contactShadow(0.12, 0.22, 0.75); sh.position.y = 0.0005; PHONE.add(sh); }
  // tasse et carnet
  { const mug = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.042, 0.005], [0.043, 0.09], [0.039, 0.09], [0.038, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 40), new THREE.MeshPhysicalMaterial({ color: 0xd9d3c8, roughness: 0.3, clearcoat: 0.8, envMapIntensity: 0.4 }));
    mug.position.set(-0.17, 0, -0.12); DESK.add(mug); const hd = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 10, 20, Math.PI), mug.material); hd.position.set(-0.212, 0.05, -0.12); hd.rotation.z = Math.PI / 2; DESK.add(hd);
    const cof = new THREE.Mesh(new THREE.CircleGeometry(0.038, 32), new THREE.MeshPhysicalMaterial({ color: 0x1a0d06, roughness: 0.05, clearcoat: 1 })); cof.rotation.x = -Math.PI / 2; cof.position.set(-0.17, 0.075, -0.12); DESK.add(cof);
    const ms = E.P.contactShadow(0.14, 0.14, 0.7); ms.position.set(-0.17, 0.0005, -0.12); DESK.add(ms);
    const nb = new THREE.Mesh(new E.RoundedBoxGeometry(0.15, 0.012, 0.21, 2, 0.002), new THREE.MeshStandardMaterial({ color: 0x2c3a4a, roughness: 0.8 })); nb.position.set(0.17, 0.006, -0.08); nb.rotation.y = -0.3; DESK.add(nb);
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 12), new THREE.MeshPhysicalMaterial({ color: 0xb08a3a, metalness: 1, roughness: 0.3 })); pen.rotation.set(0, 0.4, Math.PI / 2); pen.position.set(0.15, 0.016, -0.06); DESK.add(pen); }
  // comptoir de magasin : terminal de paiement, billets, pièces (x = 4)
  const SHOP = new THREE.Group(); DESK.add(SHOP); SHOP.position.set(4, 0, 0);
  const stoneTex = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16000; i++) { g.fillStyle = `rgba(${rand(i) > 0.5 ? '90,88,84' : '255,255,255'},${0.05 + rand(i * 2.2) * 0.12})`; g.fillRect(rand(i * 1.3) * w, rand(i * 3.1) * h, 1 + rand(i * 4.7) * 3, 1 + rand(i * 5.9) * 3); }
    g.strokeStyle = 'rgba(120,115,110,0.25)'; g.lineWidth = 2; for (let k = 0; k < 6; k++) { g.beginPath(); let x = rand(k * 9) * w, y = 0; g.moveTo(x, y); while (y < h) { x += (rand(y + k) - 0.5) * 40; y += 20; g.lineTo(x, y); } g.stroke(); } }, 2);
  { const c = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 1.2), new THREE.MeshPhysicalMaterial({ map: stoneTex, color: 0x6e6a66, roughness: 0.3, clearcoat: 0.6, envMapIntensity: 0.25 })); c.position.y = -0.02; SHOP.add(c); }
  const tpC = document.createElement('canvas'); tpC.width = 400; tpC.height = 300; const tpG = tpC.getContext('2d'); const tpT = new THREE.CanvasTexture(tpC); tpT.colorSpace = THREE.SRGBColorSpace;
  const drawTP = (st, dots = 0) => { const g = tpG; g.fillStyle = '#10161c'; g.fillRect(0, 0, 400, 300); g.textAlign = 'center'; g.fillStyle = '#d8f0ff'; g.font = '600 34px Inter'; g.fillText('PAIEMENT', 200, 60); g.font = '800 64px Inter'; g.fillText('24,90 €', 200, 140);
    if (st === 0) { g.font = '500 30px Inter'; g.fillStyle = '#9ac8e0'; g.fillText('Connexion' + '.'.repeat(dots % 4), 200, 220); }
    else { g.fillStyle = '#ff6a5a'; g.font = '800 30px Inter'; g.fillText('CONNEXION', 200, 210); g.fillText('IMPOSSIBLE', 200, 250); } tpT.needsUpdate = true; };
  drawTP(0);
  const TPAY = new THREE.Group(); SHOP.add(TPAY); TPAY.rotation.set(0.3, -0.2, 0); TPAY.position.set(0, 0.045, 0);
  { const dark = new THREE.MeshPhysicalMaterial({ color: 0x1c1f24, roughness: 0.4, clearcoat: 0.6, envMapIntensity: 0.6 });
    const b = new THREE.Mesh(new E.RoundedBoxGeometry(0.08, 0.035, 0.17, 6, 0.012), dark); TPAY.add(b);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.045), new THREE.MeshBasicMaterial({ map: tpT, color: 0xc8c8c8 })); scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.0178, -0.05); TPAY.add(scr);
    const bez = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.052), new THREE.MeshPhysicalMaterial({ color: 0x050607, roughness: 0.1, clearcoat: 1 })); bez.rotation.x = -Math.PI / 2; bez.position.set(0, 0.0176, -0.05); TPAY.add(bez);
    const keyG = new E.RoundedBoxGeometry(0.016, 0.005, 0.011, 2, 0.002); const keyM = new THREE.MeshPhysicalMaterial({ color: 0x3a3e45, roughness: 0.5, clearcoat: 0.4 });
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const k = new THREE.Mesh(keyG, keyM); k.position.set((c - 1) * 0.021, 0.0185, 0.0 + r * 0.015); TPAY.add(k); }
    [[0xb8322a, -1], [0xd8b030, 0], [0x2a9a4a, 1]].forEach(([col, c]) => { const k = new THREE.Mesh(keyG, new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.45, clearcoat: 0.5 })); k.position.set(c * 0.021, 0.0185, 0.062); TPAY.add(k); });
    const card = new THREE.Mesh(new E.RoundedBoxGeometry(0.054, 0.0008, 0.085, 2, 0.0003), new THREE.MeshPhysicalMaterial({ color: 0x1f4a7a, roughness: 0.3, clearcoat: 1 })); card.position.set(0, 0.0, 0.11); card.rotation.x = 0.0; TPAY.add(card);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.0004, 0.009), new THREE.MeshPhysicalMaterial({ color: 0xd8b060, metalness: 1, roughness: 0.3 })); chip.position.set(-0.012, 0.0007, 0.13); TPAY.add(chip);
    const sh = E.P.contactShadow(0.16, 0.26, 0.6); sh.position.y = -0.028; sh.rotation.x = -Math.PI / 2 + 0.5; TPAY.add(sh); }
  const noteTex = (v, a, b) => canvasTex(512, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1; for (let i = 0; i < 70; i++) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, h / 2 + Math.sin(x * 0.03 + i * 0.3) * (20 + i * 1.5)); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(380, 128, 70, 90, 0, 0, 6.3); g.fill(); g.fillStyle = 'rgba(0,0,0,0.55)'; g.font = '800 90px Inter'; g.fillText(v, 30, 100); g.font = '800 44px Inter'; g.fillText(v, 420, 230);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); }, 1);
  const NOTES = new THREE.Group(); SHOP.add(NOTES); NOTES.position.set(0.32, 0, 0.05);
  { const tx = [noteTex('20', '#8a9cb0', '#4a5e78'), noteTex('50', '#c8a47e', '#8a6446'), noteTex('10', '#b88e86', '#7a5650')];
    for (let i = 0; i < 7; i++) { const g = new THREE.PlaneGeometry(0.14, 0.07, 12, 4); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, 0.004 * Math.sin(p.getX(k) * 30 + i)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tx[i % 3], roughness: 0.85, side: THREE.DoubleSide })); m.rotation.set(-Math.PI / 2, 0, -0.5 + i * 0.17); m.position.set(i * 0.012, 0.001 + i * 0.0012, -i * 0.006); NOTES.add(m); }
    const coinM = new THREE.MeshPhysicalMaterial({ color: 0xd8b878, metalness: 1, roughness: 0.3, envMapIntensity: 1 }); const coinM2 = new THREE.MeshPhysicalMaterial({ color: 0xc8c8c8, metalness: 1, roughness: 0.3, envMapIntensity: 1 });
    for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.0022, 32), i % 3 ? coinM : coinM2); c.position.set(-0.06 + rand(i * 2.1) * 0.12, 0.0011 + (i > 5 ? 0.0022 * (i - 5) : 0), 0.07 + rand(i * 3.3) * 0.05); if (i > 5) c.position.set(0.08, 0.0011 + 0.0022 * (i - 6), 0.09); NOTES.add(c); }
    const sh = E.P.contactShadow(0.3, 0.2, 0.4); NOTES.add(sh); }
  // ordinateur de 1989 (x = -4)
  const RETRO = new THREE.Group(); DESK.add(RETRO); RETRO.position.set(-4, 0, 0);
  const crtC = document.createElement('canvas'); crtC.width = 640; crtC.height = 480; const crtG = crtC.getContext('2d'); const crtT = new THREE.CanvasTexture(crtC); crtT.colorSpace = THREE.SRGBColorSpace;
  const crtLines = ['HYPERTEXTE - PROPOSITION', '', 'Partager l\'information', 'entre ordinateurs', 'du monde entier.', '', '> lien : page 1', '> lien : page 2', '', 'MARS 1989'];
  const drawCRT = (n) => { const g = crtG; g.fillStyle = '#020a04'; g.fillRect(0, 0, 640, 480); g.font = '600 30px "DejaVu Sans Mono", monospace'; g.textAlign = 'left';
    let left = n; crtLines.forEach((s, i) => { const k = Math.max(0, Math.min(s.length, left)); left -= s.length + 2; g.fillStyle = i === 9 ? '#c8ffb0' : '#7aff8a'; g.shadowColor = '#3aff5a'; g.shadowBlur = 8; g.fillText(s.slice(0, k), 70, 70 + i * 38); });
    if (Math.floor(n / 6) % 2 === 0) { g.fillStyle = '#7aff8a'; g.fillRect(70, 70 + 10 * 38 - 22, 16, 26); } g.shadowBlur = 0; crtT.needsUpdate = true; };
  drawCRT(0);
  const crtMat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: crtT }, uT: ENV.uT, uOn: { value: 1 } }, vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uT; uniform float uOn; varying vec2 vU; void main(){ vec2 q = vU - 0.5; float r2 = dot(q, q); vec2 uv = 0.5 + q * (1.0 + 0.12 * r2); vec3 c = vec3(0.0);
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { c = texture2D(uMap, uv).rgb; c += texture2D(uMap, uv + vec2(0.003, 0.0)).rgb * 0.25; }
      c *= 0.82 + 0.18 * sin(uv.y * 900.0); c *= 1.0 - smoothstep(0.12, 0.3, r2); c += vec3(0.01, 0.03, 0.015) * (1.0 - smoothstep(0.0, 0.35, r2)); c *= 0.95 + 0.05 * sin(uT * 50.0);
      gl_FragColor = vec4(c * 1.15 * uOn, 1.0); }` });
  { const beige = new THREE.MeshPhysicalMaterial({ color: 0xc9bea2, roughness: 0.62, clearcoat: 0.15, envMapIntensity: 0.4 });
    const body = new THREE.Mesh(new E.RoundedBoxGeometry(0.4, 0.34, 0.38, 4, 0.03), beige); body.position.set(0, 0.24, -0.05); RETRO.add(body);
    const back = new THREE.Mesh(new E.RoundedBoxGeometry(0.3, 0.26, 0.22, 4, 0.04), beige); back.position.set(0, 0.23, -0.3); RETRO.add(back);
    const base = new THREE.Mesh(new E.RoundedBoxGeometry(0.46, 0.07, 0.42, 3, 0.015), beige); base.position.set(0, 0.035, -0.08); RETRO.add(base);
    const bez = new THREE.Mesh(new E.RoundedBoxGeometry(0.32, 0.25, 0.02, 4, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x1a1c1a, roughness: 0.3, clearcoat: 0.8 })); bez.position.set(0, 0.255, 0.137); RETRO.add(bez);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.21), crtMat); scr.position.set(0, 0.255, 0.148); RETRO.add(scr);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 16, -0.17, 0.34, Math.PI / 2 - 0.13, 0.26), new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.18, envMapIntensity: 1.2 }));
    glass.position.set(0, 0.255, 0.148 - 0.9 + 0.012); RETRO.add(glass);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.006, 0.01), new THREE.MeshStandardMaterial({ color: 0x111111 })); slot.position.set(0.12, 0.06, 0.135); RETRO.add(slot);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.005, 0.005), new THREE.MeshBasicMaterial({ color: 0x5aff6a })); led.position.set(-0.15, 0.06, 0.14); RETRO.add(led);
    const kb = new THREE.Mesh(new E.RoundedBoxGeometry(0.46, 0.03, 0.17, 3, 0.01), beige); kb.position.set(0, 0.015, 0.3); kb.rotation.x = 0.06; RETRO.add(kb);
    const keyG = new E.RoundedBoxGeometry(0.022, 0.012, 0.022, 2, 0.003); const keyI = new THREE.InstancedMesh(keyG, new THREE.MeshPhysicalMaterial({ color: 0xd8cfb6, roughness: 0.55 }), 60);
    for (let i = 0; i < 60; i++) { const r = Math.floor(i / 15), c = i % 15; M.compose(V3(-0.2 + c * 0.0285 + r * 0.006, 0.034 + r * 0.002, 0.245 + r * 0.03), Q.identity(), V3(1, 1, 1)); keyI.setMatrixAt(i, M); } RETRO.add(keyI);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.003, 0.094), new THREE.MeshPhysicalMaterial({ color: 0x1a2a4a, roughness: 0.4, clearcoat: 0.6 })); fl.position.set(0.32, 0.0015, 0.12); fl.rotation.y = 0.4; RETRO.add(fl);
    const sh = E.P.contactShadow(0.7, 0.8, 0.7); sh.position.set(0, 0.0005, 0); RETRO.add(sh); }
  const deskLook = (mode = 'night') => { scene.fog = null; setStars(0); sky.visible = false; scene.background.setRGB(0.008, 0.008, 0.012); E.renderer.toneMappingExposure = 1.0;
    lightsOff(); if (mode === 'night') { L.key.color.setRGB(1.0, 0.78, 0.55); L.key.intensity = 1.5; L.key.position.copy(DK).add(V3(-1.5, 2.2, 0.8)); L.key.target.position.copy(DK); L.hemi.color.setRGB(0.25, 0.3, 0.45); L.hemi.groundColor.setRGB(0.05, 0.04, 0.03); L.hemi.intensity = 0.35; L.rim.color.setRGB(0.4, 0.55, 1.0); L.rim.intensity = 0.6; L.rim.position.copy(DK).add(V3(1.5, 1, -2.5)); L.rim.target.position.copy(DK); }
    else if (mode === 'shop') { scene.background.setRGB(0.03, 0.025, 0.02); L.key.color.setRGB(1.0, 0.86, 0.7); L.key.intensity = 1.25; L.key.position.copy(DK).add(V3(2.5, 3, 1.5)); L.key.target.position.copy(DK).add(V3(4, 0, 0)); L.hemi.color.setRGB(0.4, 0.42, 0.5); L.hemi.groundColor.setRGB(0.12, 0.1, 0.08); L.hemi.intensity = 0.3; L.rim.color.setRGB(0.6, 0.75, 1.0); L.rim.intensity = 0.9; L.rim.position.copy(DK).add(V3(5, 1.5, -2)); L.rim.target.position.copy(DK).add(V3(4, 0, 0)); }
    else { L.key.color.setRGB(1.0, 0.85, 0.65); L.key.intensity = 1.6; L.key.position.copy(DK).add(V3(-5.5, 2.4, 1.2)); L.key.target.position.copy(DK).add(V3(-4, 0, 0)); L.hemi.color.setRGB(0.35, 0.33, 0.3); L.hemi.groundColor.setRGB(0.05, 0.04, 0.03); L.hemi.intensity = 0.3; L.rim.color.setRGB(0.5, 0.6, 0.8); L.rim.intensity = 0.4; L.rim.position.copy(DK).add(V3(-3, 1.5, -2)); L.rim.target.position.copy(DK).add(V3(-4, 0, 0)); }
    [L.key, L.rim].forEach(l => { if (l.target && !l.target.parent) scene.add(l.target); l.target.updateMatrixWorld(); }); };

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
  const SATL = []; for (let i = 0; i < 6; i++) { const s = mkSat(); s.scale.setScalar(1.0); SATS.add(s); SATL.push(s); }
  const BIGSAT = mkSat(); scene.add(BIGSAT);
  const satPos = (i, t) => { const inc = 0.96 + (i % 3) * 0.3, ph = i * 1.05 + t * 0.04; const r = R * 1.62; const p = V3(Math.cos(ph) * r, 0, Math.sin(ph) * r); p.applyAxisAngle(V3(1, 0, 0), inc).applyAxisAngle(V3(0, 1, 0), i * 1.1); return p; };

  Object.assign(GROUPS, { DESK, SEA });
  const T = {
    coup: atN('coup', 0), la: at('Là'), milliards: at('milliards'), messages: at('messages'), videos: at('vidéos'), reseaux: at('réseaux'), fige: at('fige'),
    ca: at('ça'), telephone: atN('téléphone', 0), payer: at('Payer'), carte: at('carte'), reserver: at('réserver'), colis: at('colis'), beaucoup: at('beaucoup'), reseau: at('réseau'),
    sans0: atN('Sans', 0), billets: at('billets'), attends: at('attends'), nuage: at('nuage'), ciel: at('ciel'), cest: at("C'est"), cables0: atN('câbles', 0), ocean: at("l'océan"),
    environ0: atN('Environ', 0), n99: at('99'), continent: at('continent'), voyagent: at('voyagent'), sousmarins: at('sous-marins'), il0: at('Il', 29), n500: at('500'), tuyau: at('tuyau'),
    interieur: at("l'intérieur"), fibres: at('fibres'), verre: at('verre'), lumiere: at('lumière'), chaque: at('Chaque'), n200: at('200'), pannes: at('pannes'), plus1: at('souvent'), ancres: at("d'ancres"), filets: at('filets'), peche: at('pêche'),
    rebond: at('rebondissement'), operateurs: at('opérateurs'), plusieurs: at('plusieurs'), si1: atN('Si', 1), casse: at('casse'), chemin: at('chemin'), pour1: at('Pour', 50), centaines: at('centaines'), temps: at('temps'),
    meme1: at('même', 54), gps: at('GPS'), capte: at('capte'), satellites: at('satellites'), fou: at('fou'), web: at('Web'), inv: at('inventé'), n1989: at('1989'),
    avant: at('Avant'), generations: at('générations'), mais2: at('Mais', 67), journee: at('journée'), eternite: at('éternité'), alors: at('Alors'), tiendrais: at('tiendrais'), envoie: at('Envoie'), abonne: at('abonne-toi'),
  };
  const NIGHT_SUN = V3(-1, 0.1, -0.35).normalize();
  const atl = pickNear(latlon(15, -40), 6);
  const ALT = (() => { const l = pickNear(V3(-0.2, 0.25, 1).normalize(), 3); return l; })();
  const setNightEarth = (o = {}) => { earthLook({ sun: o.sun ?? NIGHT_SUN, city: o.city ?? 1.4, amb: o.amb ?? 0.006 }); };
  const lookPhone = (k, h0 = 0.34, h1 = 0.28, a0 = 0.15, a1 = -0.05) => { const s = easeIO(k); const p = DK.clone().add(V3(lerp(a0, a1, s) * 0.5, lerp(h0, h1, s), lerp(0.2, 0.17, s))); look(p, DK.clone().add(V3(0, 0, 0.04)), 40); };

  const shots = [
    // 1 — ACCROCHE : la Terre de nuit, couverte de câbles lumineux… qui s'éteignent d'un coup
    { name: 'reseau-mondial', start: 0, noFlash: true,
      update(t, lt, k) { show('EARTH'); setNightEarth({ city: t < T.coup + 0.1 ? 1.4 : lerp(1.4, 0.9, smooth(T.coup, T.coup + 1, t)) }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t; spin.rotation.set(0.35, 2.6 + t * 0.03, 0);
        const off = smooth(T.coup + 0.02, T.coup + 0.35, t); netSet({ op: 1 - off * 0.92, pulse: 1 - off }); camDir(V3(-0.55, 0.28, 1), lerp(fitD(R, 40, 0.6), fitD(R, 40, 0.72), easeIO(clamp(t / 3.2))), V3(0, 0, 0), 40); shake(t, t > T.coup ? 0.8 * Math.exp(-(t - T.coup) * 4) : 0); },
      hud(t) { fadeBlack(1 - t / 0.45); } },
    // 2 — 6 MILLIARDS DE PERSONNES : la ville de nuit, des milliers de fenêtres allumées
    { name: 'ville-nuit', start: T.la, filter: dipIn(0.3),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(0, 'night'); E.renderer.toneMappingExposure = 1.25; const s = easeIO(k); look(V3(lerp(-380, -340, s), lerp(230, 205, s), lerp(330, 300, s)), V3(-20, -20, -90), 44); followSky(); },
      hud(t) { label(540, 470, '6 milliards d\'internautes', ease((t - T.milliards) / 0.4) * 0.9, 34, '#ffe1a0'); } },
    // 3 — TES MESSAGES, TES VIDÉOS… TOUT SE FIGE : le téléphone sur le bureau
    { name: 'telephone', start: T.messages, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('DESK'); deskLook('night'); const off = t >= T.fige - 0.05; drawScreen(off ? 'off' : 'on', off ? 380 : Math.min(380, lt * 140), 1.2); lookPhone(k); },
      hud(t) {} },
    // 4 — ÇA NE S'ARRÊTE PAS À TON TÉLÉPHONE : on recule, la ville de nuit au loin derrière la vitre
    { name: 'recul', start: T.ca, filter: dipIn(0.3),
      update(t, lt, k) { show('DESK'); deskLook('night'); drawScreen('off', 380, 1.2); const s = easeIO(k); look(DK.clone().add(V3(lerp(0.2, 0.42, s), lerp(0.3, 0.5, s), lerp(0.42, 0.9, s))), DK.clone().add(V3(lerp(0.0, -0.05, s), lerp(0.0, 0.12, s), lerp(0.0, -0.6, s))), 42); },
      hud(t) {} },
    // 5 — PAYER PAR CARTE : le terminal tente de se connecter… échec
    { name: 'terminal', start: T.payer, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('DESK'); deskLook('shop'); drawTP(t > T.reserver + 0.3 ? 1 : 0, Math.floor(lt * 3)); const s = easeIO(k); const c = DK.clone().add(V3(4, 0.03, 0.01));
        look(c.clone().add(V3(lerp(-0.12, -0.05, s), lerp(0.36, 0.32, s), lerp(0.3, 0.26, s))), c.clone().add(V3(0, 0, 0.0)), 40); },
      hud(t) {} },
    // 6 — BEAUCOUP DE CES GESTES PASSENT PAR LE RÉSEAU : la ville vue d'en haut, des données filent dans les rues
    { name: 'flux-ville', start: T.beaucoup, filter: dipIn(0.3),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(0, 'night'); E.renderer.toneMappingExposure = 1.2; cityPulses(t, smooth(T.beaucoup, T.reseau, t)); const s = easeIO(k);
        look(V3(lerp(-80, -40, s), lerp(330, 300, s), lerp(160, 120, s)), V3(-40, 0, -200), 46); followSky(); },
      hud(t) {} },
    // 7 — RESSORTIR LES BILLETS : billets et pièces sur le comptoir
    { name: 'billets', start: T.sans0, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('DESK'); deskLook('shop'); drawTP(1); const s = easeIO(k); const c = DK.clone().add(V3(4.36, 0, 0.06)); look(c.clone().add(V3(lerp(0.2, 0.12, s), lerp(0.3, 0.24, s), lerp(0.24, 0.2, s))), c.clone().add(V3(-0.03, 0, 0)), 40); },
      hud(t) {} },
    // 8 — CE N'EST PAS UN NUAGE DANS LE CIEL : nuages au-dessus de la mer, au coucher du soleil
    { name: 'nuage', start: T.attends, filter: dipIn(0.35),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(0, 'dusk'); const SD = V3(0.2, 0.06, 0.98).normalize(); setEnv({ L: SD, LC: [1.7, 0.9, 0.5], amb: [0.16, 0.18, 0.28], fog: [0.6, 0.42, 0.34], fogD: [900, 3200] }); E.renderer.toneMappingExposure = 0.8;
        setSky({ day: 0.75, warm: 1.5, sun: SD, haze: [0.8, 0.5, 0.36] }); waterMat.uniforms.uTop.value.setRGB(0.1, 0.13, 0.25); waterMat.uniforms.uHor.value.setRGB(0.75, 0.5, 0.38); waterMat.uniforms.uSharp.value = 90;
        const tilt = lerp(0.24, 0.02, easeIO(smooth(T.ciel - 0.3, T.cest + 0.1, t))); const p = V3(-30 + lt * 1.5, 7, COAST_Z + 30); look(p, p.clone().add(V3(0.17, tilt, 1)), 46); followSky(); },
      hud(t) {} },
    // 9 — DES CÂBLES POSÉS AU FOND DE L'OCÉAN : plongée vers le fond, le câble apparaît
    { name: 'fond', start: T.cest, filter: dipIn(0.4),
      update(t, lt, k) { show('SEA'); seaLook('shallow'); ENV.uT.value = t; updFish(t, 10, 0); const s = easeIO(k);
        const p = SO.clone().add(V3(lerp(-6, -3, s), lerp(5, 1.3, s), lerp(4, 2.2, s))); look(p, SO.clone().add(V3(lerp(4, 3, s), sbH(4, 0) - 0.3, 0)), 46); marineSnow(t, 900, 5, 0x3a6a70); },
      hud(t) {} },
    // 10 — 99 % DES DONNÉES ENTRE CONTINENTS : la Terre, les câbles s'allument un à un
    { name: 'continents', start: T.environ0, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); earthLook({ sun: V3(1, 0.2, -0.25).normalize(), city: 1.2, amb: 0.006 }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t; spin.rotation.set(0.05, 0.4 + lt * 0.05, 0);
        const g = smooth(T.environ0, T.sousmarins + 0.3, t); netSet({ op: 1, draw: i => clamp(g * 3 - (i / CABLES.length) * 2) }); camDir(V3(-0.2, 0.15, 1), lerp(fitD(R, 40, 0.62), fitD(R, 40, 0.68), easeIO(k)), V3(0, 0, 0), 40); },
      hud(t) { label(540, 470, '≈ 99 % des données entre continents', ease((t - T.n99) / 0.4) * 0.9, 30, '#cfe6ff'); } },
    // 11 — À PEINE PLUS LARGE QU'UN TUYAU D'ARROSAGE : le câble au fond, en gros plan, des poissons passent
    { name: 'cable-proche', start: T.il0, filter: dipIn(0.3),
      update(t, lt, k) { show('SEA'); seaLook('shallow'); ENV.uT.value = t; updFish(t, 0, 0); const s = easeIO(k); const x0 = lerp(1.2, 1.6, s); const cz = 0.25 * Math.sin(x0 * 0.11) + 0.08 * Math.sin(x0 * 0.53);
        look(SO.clone().add(V3(x0 - 0.15, sbH(x0, cz) + lerp(0.42, 0.36, s), cz + lerp(1.15, 1.0, s))), SO.clone().add(V3(x0, sbH(x0, cz) + 0.03, cz - 0.4)), 40); marineSnow(t, 1200, 2, 0x3a5a60); },
      hud(t) { label(540, 470, 'plus de 500 câbles', ease((t - T.n500) / 0.4) * 0.85, 30); } },
    // 12 — FIBRES DE VERRE, LUMIÈRE : coupe du câble, la lumière file dans les fibres
    { name: 'coupe', start: T.interieur, filter: zoomIn(0.35, 12),
      update(t, lt, k) { show('SEA'); seaLook('deep'); ENV.uT.value = t; fibUni.uT.value = t; fibUni.uOn.value = smooth(T.lumiere - 0.6, T.lumiere + 0.2, t) * 0.85 + 0.15; E.renderer.toneMappingExposure = 1.15;
        L.key.intensity = 1.6; L.key.color.setRGB(0.7, 0.85, 0.9); L.hemi.intensity = 0.9; const s = easeIO(k); const c = CUT.position.clone().add(SO).add(V3(2.6, 0, 0));
        const a = lerp(0.9, 0.55, s); look(c.clone().add(V3(Math.sin(a) * lerp(9.5, 8.5, s), lerp(2.2, 1.5, s), Math.cos(a) * lerp(9.5, 8.5, s))), c.clone().add(V3(-0.6, -0.1, 0)), 40); fibTips(fibUni.uOn.value); marineSnow(t, 900, 6, 0x2a4a50); },
      hud(t) { const p = E.proj(CUT.localToWorld(V3(4.3, 0.3, 0))); label(540, 470, 'fibres de verre', ease((t - T.fibres) / 0.4) * 0.85, 30, '#cfe6ff'); } },
    // 13 — ENVIRON 200 PANNES PAR AN : des pannes s'allument partout sur le réseau
    { name: 'pannes', start: T.chaque, filter: dipIn(0.3),
      update(t, lt, k) { show('EARTH'); earthLook({ sun: V3(1, 0.2, -0.3).normalize(), city: 1.2, amb: 0.006 }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t; spin.rotation.set(0.1, 1.4 + lt * 0.05, 0); netSet({ op: 0.8 });
        const n = Math.floor(200 * smooth(T.chaque + 0.2, T.pannes + 0.8, t)); for (let i = 0; i < n; i++) { const c = CABLES[Math.floor(rand(i * 3.7) * CABLES.length)]; const p = cableWorld(c, 0.1 + rand(i * 5.1) * 0.8);
          const age = (t - (T.chaque + 0.2) - i / 200 * (T.pannes + 0.6 - T.chaque)); E.dot(p, 0.05 + 0.12 * Math.exp(-Math.max(0, age) * 3), new THREE.Color(1, 0.35, 0.2).multiplyScalar(0.9)); }
        camDir(V3(-0.2, 0.2, 1), lerp(fitD(R, 40, 0.62), fitD(R, 40, 0.68), easeIO(k)), V3(0, 0, 0), 40); },
      hud(t) { label(540, 470, '≈ 200 pannes par an', ease((t - T.n200) / 0.4) * 0.9, 38, '#ffc0a8'); } },
    // 14 — ANCRES DE BATEAUX ET FILETS DE PÊCHE : une ancre racle le fond et soulève le câble, un chalut passe
    { name: 'ancre', start: T.plus1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('SEA'); seaLook('shallow'); ENV.uT.value = t; updFish(t, 0, 6); const u = smooth(T.plus1 - 0.3, T.rebond, t); const ax = lerp(-3.2, 1.0, u), az = 0.1 * Math.sin(u * 3);
        ANCHOR.visible = true; ANCHOR.position.set(ax, sbH(ax, az) - 0.05, az); ANCHOR.rotation.set(0, Math.PI, -0.55 + Math.sin(t * 3) * 0.03); const hook = smooth(-0.6, 0.8, ax);
        cabUni.uHook.value.set(ax + 0.2, hook * 0.35, hook * 0.25, 0.9); updMud(ax, az, 0.9, t); mud.visible = true; 
        const s = easeIO(k); look(SO.clone().add(V3(ax + 1.6, 1.3, 5.2)), SO.clone().add(V3(ax - 0.3, 0.55, -0.6)), 46); shake(t, 0.15); marineSnow(t, 900, 4, 0x3a6a70); },
      hud(t) {} },
    // 15 — LES OPÉRATEURS RÉPARTISSENT LES DONNÉES SUR PLUSIEURS CÂBLES : gros plan sur un océan, plusieurs câbles en parallèle
    { name: 'plusieurs', start: T.rebond, filter: dipIn(0.3),
      update(t, lt, k) { show('EARTH'); spin.rotation.set(0, 0, 0); spin.updateMatrixWorld(true); earthLook({ sun: CABLES[ALT[0]].curve.getPoint(0.5).clone().normalize().add(V3(1.3, 0.8, 0.2)).normalize(), city: 1.2, amb: 0.01 }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t * 1.4;
        const mid = CABLES[ALT[0]].curve.getPoint(0.5).clone().normalize(); netSet({ op: 1, dim: i => ALT.includes(i) ? 2.2 : 0.1 }); ALT.forEach(i => CABLES[i].mat.uniforms.uCol.value.setHex(0xffd890)); const w = spin.localToWorld(mid.clone()); const s = easeIO(k);
        camDir(w.clone().add(V3(0, -0.12, 0)).normalize(), R * lerp(3.3, 3.0, s), V3(0, 0, 0), 42); },
      hud(t) { label(540, 470, 'plusieurs câbles', ease((t - T.plusieurs) / 0.4) * 0.85, 30, '#ffe1a0'); } },
    // 16 — SI L'UN CASSE, UN AUTRE CHEMIN : un câble rompt (rouge), les données basculent sur les autres
    { name: 'reroute', start: T.si1, filter: zoomIn(0.3, 10),
      update(t, lt, k) { show('EARTH'); spin.rotation.set(0, 0, 0); spin.updateMatrixWorld(true); earthLook({ sun: CABLES[ALT[0]].curve.getPoint(0.5).clone().normalize().add(V3(1.3, 0.8, 0.2)).normalize(), city: 1.2, amb: 0.01 }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t * 1.4;
        const mid = CABLES[ALT[0]].curve.getPoint(0.5).clone().normalize(); const br = t > T.casse + 0.1; ALT.forEach(i => CABLES[i].mat.uniforms.uCol.value.setHex(0xffd890));
        netSet({ op: 1, dim: i => i === ALT[0] ? 2.0 : (ALT.includes(i) ? 2.2 + (br ? 1.2 * smooth(T.casse, T.chemin, t) : 0) : 0.1) });
        if (br) { CABLES[ALT[0]].mat.uniforms.uBreak.value = 0.5; const p = cableWorld(CABLES[ALT[0]], 0.5); for (let j = 0; j < 40; j++) { const a = rand(j * 3.3) * 6.28, r = 0.02 + (t - T.casse) * 0.25 * rand(j * 1.1); E.dot(p.clone().add(V3(Math.cos(a) * r, rand(j * 5.5) * r, Math.sin(a) * r)), 0.03, new THREE.Color(1, 0.4, 0.2).multiplyScalar(Math.exp(-(t - T.casse) * 1.2))); } }
        CABLES.forEach((c, i) => { if (ALT.includes(i) && i !== ALT[0]) c.mat.uniforms.uSpd.value = br ? 1.0 : 0.5; });
        const w = spin.localToWorld(mid.clone()); const s = easeIO(k); camDir(w.clone().add(V3(0.1, -0.1, 0)).normalize(), R * lerp(2.6, 2.45, s), V3(0, 0, 0), 42); shake(t, br ? 0.5 * Math.exp(-(t - T.casse) * 4) : 0); },
      hud(t) { label(540, 470, 'autre chemin', ease((t - T.chemin) / 0.4) * 0.9, 34, '#a8ffcf'); } },
    // 17 — DES CENTAINES DE CÂBLES EN MÊME TEMPS : la Terre entière enveloppée par le réseau
    { name: 'centaines', start: T.pour1, filter: dipIn(0.3),
      update(t, lt, k) { show('EARTH'); earthLook({ sun: V3(1, 0.25, -0.1).normalize(), city: 1.2, amb: 0.007 }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t; spin.rotation.set(0.2, 3.6 + lt * 0.12, 0); netSet({ op: 1.1 }); CABLES.forEach(c => { c.mat.uniforms.uSpd.value = 0.5; });
        camDir(V3(0.3, 0.3, 1), lerp(fitD(R, 40, 0.66), fitD(R, 40, 0.58), easeIO(k)), V3(0, 0, 0), 40); landDots(0.9); },
      hud(t) { label(540, 470, 'des centaines de câbles', ease((t - T.centaines) / 0.4) * 0.9, 32, '#cfe6ff'); } },
    // 18 — TON GPS SAURAIT ENCORE OÙ TU ES : satellites en orbite, leurs signaux convergent vers toi
    { name: 'gps', start: T.meme1, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('EARTH'); earthLook({ sun: V3(0.9, 0.3, 0.3).normalize(), city: 1.0, amb: 0.006 }); cloudMat.uniforms.uT.value = t; spin.rotation.set(0.2, 1.0, 0); spin.updateMatrixWorld(true); NET.visible = false; SATS.visible = true;
        L.key.color.setRGB(1, 0.97, 0.92); L.key.intensity = 1.6; L.key.position.set(90, 30, 30); L.hemi.intensity = 0.2;
        const you = spin.localToWorld(latlon(18, 20).multiplyScalar(R * 1.002)); const yd = you.clone().normalize();
        SATL.forEach((s, i) => { const a0 = i / SATL.length * Math.PI * 2 + t * 0.03; const side = new THREE.Vector3().crossVectors(yd, V3(0, 1, 0)).normalize(); const up = new THREE.Vector3().crossVectors(side, yd).normalize();
          const dir = yd.clone().multiplyScalar(0.75).add(side.clone().multiplyScalar(Math.cos(a0) * 0.66)).add(up.clone().multiplyScalar(Math.sin(a0) * 0.66)).normalize(); s.position.copy(dir.multiplyScalar(R * 1.75)); s.lookAt(0, 0, 0); });
        const a = smooth(T.gps, T.gps + 0.8, t); SATL.forEach((s, i) => { const sp = s.position.clone(); E.line3(i, [sp, you], 0x9fd8ff, 0.45 * a, a); const ph = (t * 0.7 + i * 0.17) % 1; E.dot(sp.clone().lerp(you, ph), 0.07, new THREE.Color(0xbfe8ff).multiplyScalar(a)); });
        E.dot(you, 0.14 + 0.03 * Math.sin(t * 6), new THREE.Color(0xffd27a).multiplyScalar(a)); E.ring(0, you, 0.3 + ((t * 0.8) % 1) * 0.7, 0xffd27a, 0.6 * a * (1 - (t * 0.8) % 1), yd);
        const s = easeIO(k); camDir(yd.clone().add(V3(0.3, -0.05, 0.25)), lerp(fitD(R * 1.75, 40, 0.95), fitD(R * 1.75, 40, 1.02), s), you.clone().multiplyScalar(0.45), 40); },
      hud(t) {} },
    // 19 — IL CAPTE DES SATELLITES : un satellite en gros plan, la Terre en dessous
    { name: 'satellite', start: T.capte, filter: dipIn(0.3),
      update(t, lt, k) { show('EARTH'); earthLook({ sun: V3(0.7, 0.4, 0.6).normalize(), city: 0.4 }); cloudMat.uniforms.uT.value = t; spin.rotation.set(0.2, 2.0 + lt * 0.01, 0); NET.visible = false; BIGSAT.visible = true;
        L.key.color.setRGB(1, 0.97, 0.92); L.key.intensity = 1.7; L.key.position.set(70, 40, 60); L.hemi.intensity = 0.25; L.hemi.color.setRGB(0.2, 0.35, 0.6);
        const sp = V3(0, R * 1.18, R * 0.55); BIGSAT.position.copy(sp); BIGSAT.scale.setScalar(0.4); BIGSAT.rotation.set(0.5, 0.3 + lt * 0.05, 0.2); const s = easeIO(k);
        look(sp.clone().add(V3(lerp(1.8, 1.3, s), lerp(0.7, 0.5, s), lerp(2.0, 1.7, s))), sp.clone().add(V3(0, -0.15, 0)), 42); const a = smooth(T.satellites, T.satellites + 0.4, t);
        for (let i = 0; i < 40; i++) { const ph = ((t - T.satellites) * 0.5 + i / 40) % 1; const d = V3(Math.sin(i * 2.4) * 0.25, -1, 0.35 + Math.cos(i * 2.4) * 0.25).normalize(); if (t > T.satellites - 0.2) E.dot(sp.clone().add(d.multiplyScalar(0.3 + ph * 2.5)), 0.012, new THREE.Color(0x9fd8ff).multiplyScalar(a * (1 - ph) * 0.8)); } },
      hud(t) {} },
    // 20 — LE WEB INVENTÉ EN 1989 : ordinateur beige, écran vert
    { name: 'web-1989', start: T.fou, filter: zoomIn(0.3, 12),
      update(t, lt, k) { show('DESK'); deskLook('retro'); ENV.uT.value = t; drawCRT(Math.floor(lt * 26)); const s = easeIO(k); const c = DK.clone().add(V3(-4, 0.2, 0));
        look(c.clone().add(V3(lerp(0.75, 0.55, s), lerp(0.34, 0.3, s), lerp(1.1, 1.0, s))), c.clone().add(V3(0, 0.03, 0)), 40); },
      hud(t) { label(540, 470, '1989', ease((t - T.n1989) / 0.4) * 0.95, 64, '#ffe1a0'); } },
    // 21 — AVANT, DES GÉNÉRATIONS ONT VÉCU SANS LUI : forêt au coucher du soleil, paisible
    { name: 'avant', start: T.avant, filter: dipIn(0.4),
      update(t, lt, k) { show('FOREST'); ENV.uT.value = t; forestLook(0, 0, 'last'); const s = easeIO(k); look(V3(GR.x + lerp(-2, 2, s), fH(0, 7) + 1.7, 8).add(FO), V3(GR.x + 6, fH(0, -40) + 8, -60).add(FO), 46); followSky(); },
      hud(t) {} },
    // 22 — UNE JOURNÉE TE PARAÎTRAIT UNE ÉTERNITÉ : la ville, du jour à la nuit en accéléré
    { name: 'eternite', start: T.mais2, filter: zoomIn(0.3, 10),
      update(t, lt, k) { show('CITY'); ENV.uT.value = t; cityLook(0, 'dusk'); const u = easeIO(smooth(T.mais2, T.eternite + 0.3, t)); const L0 = V3(-0.6, lerp(0.16, -0.06, u), -0.78).normalize();
        setEnv({ L: L0.y < 0.02 ? V3(L0.x, 0.02, L0.z) : L0, LC: [lerp(1.5, 0.07, u), lerp(0.88, 0.08, u), lerp(0.52, 0.12, u)], amb: [lerp(0.2, 0.035, u), lerp(0.24, 0.042, u), lerp(0.36, 0.065, u)], fog: [lerp(0.6, 0.02, u), lerp(0.48, 0.025, u), lerp(0.46, 0.04, u)], fogD: [300, 1600], key: lerp(1.6, 0.2, u) });
        setSky({ day: lerp(0.85, 0, u), warm: lerp(1.1, 0.2, u), sun: L0, haze: [0.82, 0.6, 0.5], milky: 0.8 }); setStars(smooth(0.6, 1, u)); seaUni.uNight.value = smooth(0.2, 0.7, u);
        waterMat.uniforms.uTop.value.setRGB(lerp(0.12, 0.02, u), lerp(0.16, 0.03, u), lerp(0.3, 0.05, u)); waterMat.uniforms.uHor.value.setRGB(lerp(0.7, 0.05, u), lerp(0.52, 0.05, u), lerp(0.44, 0.07, u)); E.renderer.toneMappingExposure = lerp(0.92, 1.25, u);
        const s = easeIO(k); look(V3(lerp(260, 240, s), lerp(90, 80, s), lerp(440, 410, s)), V3(-60, 40, -200), 44); followSky(); },
      hud(t) {} },
    // 23 — QUESTION FINALE : la Terre de nuit, le réseau se rallume
    { name: 'final', start: T.alors, filter: dipIn(0.4),
      update(t, lt, k) { show('EARTH'); setNightEarth({ city: 1.4 }); cloudMat.uniforms.uT.value = t; cableUni.uT.value = t; spin.rotation.set(0.35, 2.3 + t * 0.03, 0); const g = smooth(T.alors, T.envoie, t); netSet({ op: g, draw: i => clamp(g * 2 - i / CABLES.length) });
        camDir(V3(-0.4, 0.25, 1), lerp(fitD(R, 40, 0.62), fitD(R, 40, 0.68), easeIO(k)), V3(0, 0, 0), 40); },
      hud(t) { label(540, 470, 'combien de jours ?', ease((t - T.tiendrais) / 0.4) * 0.9, 38, '#ffe1a0'); fadeBlack(smooth(E.TOTAL - 0.9, E.TOTAL, t)); } },
  ];

  shots.forEach(sh => { const u = sh.update; sh.update = (t, lt, k) => { E.bloom.threshold = 0.88; E.bloom.strength = 0.32; E.bloom.radius = 0.5; chunk.visible = false; waterMat.uniforms.uFreeze.value = 0; seaUni.uSnow.value = 0;
    DEB.visible = dust.visible = WAVE.visible = spray.visible = leaves.visible = MAG.visible = sunGlow.visible = bulge.visible = oblate.visible = false; fUni.uWind.value = 0; cloudS.rotation.set(0, 0, 0);
    [L.key, L.rim].forEach(l => { l.target.position.set(0, 0, 0); l.target.updateMatrixWorld(); }); scene.fog = null;
    NET.visible = false; SATS.visible = false; BIGSAT.visible = false; ANCHOR.visible = false; mud.visible = false; NETF.visible = false; cabUni.uHook.value.set(0, 0, 0, 1); CABLES.forEach(c => { c.mat.uniforms.uBreak.value = -1; });
    sunSmall.visible = coronaS.visible = true; starGrp.rotation.set(0, 0, 0); scene.background.setRGB(0, 0, 0); u(t, lt, k); if (scene.background.r > 0.001 || scene.background.g > 0.001) sky.visible = false; coronaS.lookAt(cam.position); sunCor.lookAt(cam.position); }; });
  const sfx = [
    { t: T.coup, type: 'boom' }, { t: T.milliards, type: 'pop' }, { t: T.fige, type: 'click' }, { t: T.reserver + 0.3, type: 'pop' }, { t: T.reseau, type: 'pop' },
    { t: T.ocean, type: 'rise' }, { t: T.n99, type: 'boom' }, { t: T.tuyau, type: 'pop' }, { t: T.lumiere, type: 'ding' }, { t: T.n200, type: 'boom' },
    { t: T.ancres, type: 'rise' }, { t: T.casse + 0.1, type: 'boom' }, { t: T.chemin, type: 'ding' }, { t: T.centaines, type: 'rise' }, { t: T.satellites, type: 'pop' },
    { t: T.n1989, type: 'boom' }, { t: T.eternite, type: 'ding' },
  ];
  return { shots, sfx };
}
