// gl.js — minimal raw-WebGL renderer for Lakeside Rescue. One shader program,
// vertex colours + lambert sun + distance fog. Meshes are plain {positions,
// colours, normals, indices} arrays built by the scene modules.
export function createGL(canvas, antialias = true) {
  const gl = canvas.getContext('webgl', { antialias, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL unavailable');
  const vs = `
    attribute vec3 aPos; attribute vec3 aCol; attribute vec3 aNor;
    uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel;
    varying vec3 vCol; varying vec3 vNor; varying float vDepth; varying vec3 vWorld;
    void main(){
      vec4 wp = uModel * vec4(aPos, 1.0);
      vec4 vp = uView * wp;
      vDepth = -vp.z;
      vWorld = wp.xyz;
      vCol = aCol; vNor = mat3(uModel) * aNor;
      gl_Position = uProj * vp;
    }`;
  const fs = `
    precision mediump float;
    varying vec3 vCol; varying vec3 vNor; varying float vDepth; varying vec3 vWorld;
    uniform vec3 uSunDir; uniform vec3 uFogCol; uniform float uFogNear; uniform float uFogFar;
    uniform float uEmissive; uniform vec3 uCamPos; uniform float uSpec;
    void main(){
      vec3 n = normalize(vNor);
      float diff = max(dot(n, normalize(uSunDir)), 0.0);
      vec3 col = vCol * (0.55 + 0.45 * diff) + vCol * uEmissive;
      // Blinn-Phong highlight: painted metal, not flat plastic.
      vec3 vdir = normalize(uCamPos - vWorld);
      vec3 halfv = normalize(normalize(uSunDir) + vdir);
      float spec = pow(max(dot(n, halfv), 0.0), 24.0) * uSpec;
      col += vec3(1.0, 0.96, 0.88) * spec;
      float f = clamp((vDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFogCol, f), 1.0);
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
    aPos: attr('aPos'), aCol: attr('aCol'), aNor: attr('aNor'),
    uProj: loc('uProj'), uView: loc('uView'), uModel: loc('uModel'),
    uSunDir: loc('uSunDir'), uFogCol: loc('uFogCol'),
    uFogNear: loc('uFogNear'), uFogFar: loc('uFogFar'), uEmissive: loc('uEmissive'),
    uCamPos: loc('uCamPos'), uSpec: loc('uSpec'),
    calls: 0, tris: 0,
  };
}

export function makeMesh(r, data) {
  const gl = r.gl;
  const mesh = { count: data.indices.length, vbo: null, ibo: null };
  const pos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.positions), gl.STATIC_DRAW);
  const col = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, col);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.colours), gl.STATIC_DRAW);
  const nor = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nor);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data.normals), gl.STATIC_DRAW);
  const idx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.indices), gl.STATIC_DRAW);
  mesh.pos = pos; mesh.col = col; mesh.nor = nor; mesh.idx = idx;
  mesh.tris = data.indices.length / 3;
  return mesh;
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

export function drawMesh(r, mesh, model, emissive = 0, spec = 0) {
  const gl = r.gl;
  gl.uniformMatrix4fv(r.uModel, false, new Float32Array(model));
  gl.uniform1f(r.uEmissive, emissive);
  gl.uniform1f(r.uSpec, spec);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
  gl.enableVertexAttribArray(r.aPos);
  gl.vertexAttribPointer(r.aPos, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.col);
  gl.enableVertexAttribArray(r.aCol);
  gl.vertexAttribPointer(r.aCol, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nor);
  gl.enableVertexAttribArray(r.aNor);
  gl.vertexAttribPointer(r.aNor, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  r.calls++;
  r.tris += mesh.tris;
}
