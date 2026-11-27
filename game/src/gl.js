// gl.js — minimal raw-WebGL renderer for Lakeside Rescue. One shader program,
// vertex colours + lambert sun + distance fog. Meshes are plain {positions,
// colours, normals, indices} arrays built by the scene modules. Textured
// meshes add {uvs}; the shader samples a canvas texture when uUseTex is set
// (cockpit gauges / MFD screens). uAlpha drives translucent glass + wake;
// uTime drives deterministic water shimmer (sim time, frozen in shots).
export function createGL(canvas, antialias = true) {
  const gl = canvas.getContext('webgl', { antialias, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL unavailable');
  const vs = `
    attribute vec3 aPos; attribute vec3 aCol; attribute vec3 aNor; attribute vec2 aUV;
    uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel;
    varying vec3 vCol; varying vec3 vNor; varying float vDepth; varying vec3 vWorld; varying vec2 vUV;
    void main(){
      vec4 wp = uModel * vec4(aPos, 1.0);
      vec4 vp = uView * wp;
      vDepth = -vp.z;
      vWorld = wp.xyz;
      vCol = aCol; vNor = mat3(uModel) * aNor; vUV = aUV;
      gl_Position = uProj * vp;
    }`;
  const fs = `
    precision mediump float;
    varying vec3 vCol; varying vec3 vNor; varying float vDepth; varying vec3 vWorld; varying vec2 vUV;
    uniform vec3 uSunDir; uniform vec3 uFogCol; uniform float uFogNear; uniform float uFogFar;
    uniform float uEmissive; uniform vec3 uCamPos; uniform float uSpec;
    uniform sampler2D uTex; uniform float uUseTex; uniform float uAlpha;
    uniform float uTime; uniform float uGlitter;
    void main(){
      vec3 n = normalize(vNor);
      vec3 sunDir = normalize(uSunDir);
      float diff = max(dot(n, sunDir), 0.0);
      vec3 col;
      if (uUseTex > 0.5) {
        vec4 tc = texture2D(uTex, vUV);
        col = tc.rgb * (0.72 + 0.28 * diff) + tc.rgb * uEmissive;
      } else {
        col = vCol * (0.55 + 0.45 * diff) + vCol * uEmissive;
        // Warm dawn key: sunlit faces pick up gold, shaded faces stay cool.
        col += vCol * diff * vec3(0.22, 0.10, 0.0);
        vec3 vdir = normalize(uCamPos - vWorld);
        vec3 halfv = normalize(sunDir + vdir);
        float spec = pow(max(dot(n, halfv), 0.0), 24.0) * uSpec;
        col += vec3(1.0, 0.96, 0.88) * spec;
        if (uGlitter > 0.5) {
          // Sun glitter on the lake: the wave normal wobbles with sim time,
          // so the specular sparkle dances along the sun path. Deterministic:
          // uTime is world time, frozen in shot mode.
          vec3 n2 = normalize(n + vec3(
            sin(vWorld.x * 0.90 + uTime * 1.3) * 0.12 + sin(vWorld.z * 0.75 + uTime * 0.9) * 0.08,
            0.0,
            sin(vWorld.z * 0.85 + uTime * 1.1) * 0.12 + sin(vWorld.x * 0.65 + uTime * 0.7) * 0.08));
          float g = pow(max(dot(n2, halfv), 0.0), 120.0);
          col += vec3(1.0, 0.90, 0.70) * g * 0.45;
        }
      }
      float f = clamp((vDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFogCol, f), uAlpha);
    }`;
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const loc = (n) => gl.getUniformLocation(prog, n);
  const attr = (n) => gl.getAttribLocation(prog, n);
  return {
    gl, prog,
    aPos: attr('aPos'), aCol: attr('aCol'), aNor: attr('aNor'), aUV: attr('aUV'),
    uProj: loc('uProj'), uView: loc('uView'), uModel: loc('uModel'),
    uSunDir: loc('uSunDir'), uFogCol: loc('uFogCol'),
    uFogNear: loc('uFogNear'), uFogFar: loc('uFogFar'), uEmissive: loc('uEmissive'),
    uCamPos: loc('uCamPos'), uSpec: loc('uSpec'),
    uTex: loc('uTex'), uUseTex: loc('uUseTex'), uAlpha: loc('uAlpha'),
    uTime: loc('uTime'), uGlitter: loc('uGlitter'),
    calls: 0, tris: 0,
  };
}

function bindAttrib(r, buf, loc, size) {
  const gl = r.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
}

export function makeMesh(r, data) {
  const gl = r.gl;
  const mesh = { count: data.indices.length, uv: null };
  const pos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.positions), gl.STATIC_DRAW);
  const col = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, col);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.colours), gl.STATIC_DRAW);
  const nor = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nor);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), gl.STATIC_DRAW);
  // Zero UVs so the aUV attribute is always bound, textured or not.
  const uv = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uv);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array((data.positions.length / 3) * 2), gl.STATIC_DRAW);
  const idx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.indices), gl.STATIC_DRAW);
  mesh.pos = pos; mesh.col = col; mesh.nor = nor; mesh.uv = uv; mesh.idx = idx;
  mesh.tris = data.indices.length / 3;
  return mesh;
}

// Textured mesh: data carries {positions, colours, normals, uvs, indices}.
export function makeTexMesh(r, data) {
  const mesh = makeMesh(r, data);
  const gl = r.gl;
  const uv = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uv);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.uvs), gl.STATIC_DRAW);
  mesh.uv = uv;
  return mesh;
}

export function createTexture(r, canvas) {
  const gl = r.gl;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export function updateTexture(r, tex, canvas) {
  const gl = r.gl;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
}

function setCommon(r, model, emissive, spec, alpha, glitter) {
  const gl = r.gl;
  gl.uniformMatrix4fv(r.uModel, false, new Float32Array(model));
  gl.uniform1f(r.uEmissive, emissive);
  gl.uniform1f(r.uSpec, spec);
  gl.uniform1f(r.uAlpha, alpha);
  gl.uniform1f(r.uGlitter, glitter);
}

export function drawMesh(r, mesh, model, emissive = 0, spec = 0, opts = {}) {
  const gl = r.gl;
  const alpha = opts.alpha !== undefined ? opts.alpha : 1;
  setCommon(r, model, emissive, spec, alpha, opts.glitter ? 1 : 0);
  gl.uniform1f(r.uUseTex, 0);
  if (alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
  bindAttrib(r, mesh.pos, r.aPos, 3);
  bindAttrib(r, mesh.col, r.aCol, 3);
  bindAttrib(r, mesh.nor, r.aNor, 3);
  bindAttrib(r, mesh.uv, r.aUV, 2);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  if (alpha < 1) gl.disable(gl.BLEND);
  r.calls++;
  r.tris += mesh.tris;
}

export function drawTexMesh(r, mesh, tex, model, emissive = 0, spec = 0, alpha = 1) {
  const gl = r.gl;
  setCommon(r, model, emissive, spec, alpha, 0);
  gl.uniform1f(r.uUseTex, 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(r.uTex, 0);
  if (alpha < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
  bindAttrib(r, mesh.pos, r.aPos, 3);
  bindAttrib(r, mesh.col, r.aCol, 3);
  bindAttrib(r, mesh.nor, r.aNor, 3);
  bindAttrib(r, mesh.uv, r.aUV, 2);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  if (alpha < 1) gl.disable(gl.BLEND);
  gl.uniform1f(r.uUseTex, 0);
  r.calls++;
  r.tris += mesh.tris;
}

// Build a mesh from a list of quads/triangles given as vertex triples.
// Each vertex: [x,y,z, r,g,b, nx,ny,nz]. Faces are flat-shaded via the given normal.
export function meshFromFaces(faces) {
  const positions = [], colours = [], normals = [], indices = [];
  let vi = 0;
  for (const face of faces) {
    const n = face.normal;
    for (let i = 0; i < face.verts.length; i++) {
      const v = face.verts[i];
      positions.push(v[0], v[1], v[2]);
      colours.push(v[3], v[4], v[5]);
      normals.push(n[0], n[1], n[2]);
    }
    for (let i = 1; i < face.verts.length - 1; i++) {
      indices.push(vi, vi + i, vi + i + 1);
    }
    vi += face.verts.length;
  }
  return { positions, colours, normals, indices };
}

export function box(cx, cy, cz, sx, sy, sz, col) {
  const [r, g, b] = col;
  const x0 = cx - sx / 2, x1 = cx + sx / 2;
  const y0 = cy - sy / 2, y1 = cy + sy / 2;
  const z0 = cz - sz / 2, z1 = cz + sz / 2;
  const V = (x, y, z) => [x, y, z, r, g, b];
  return [
    { normal: [0, 0, 1], verts: [V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)] },
    { normal: [0, 0, -1], verts: [V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0)] },
    { normal: [0, 1, 0], verts: [V(x0, y1, z0), V(x1, y1, z0), V(x1, y1, z1), V(x0, y1, z1)] },
    { normal: [0, -1, 0], verts: [V(x0, y0, z1), V(x1, y0, z1), V(x1, y0, z0), V(x0, y0, z0)] },
    { normal: [1, 0, 0], verts: [V(x1, y0, z0), V(x1, y0, z1), V(x1, y1, z1), V(x1, y1, z0)] },
    { normal: [-1, 0, 0], verts: [V(x0, y0, z1), V(x0, y0, z0), V(x0, y1, z0), V(x0, y1, z1)] },
  ];
}
