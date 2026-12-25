// Rebuilds the third-party files in vendor/ from npm packages. Only needed to update a library:
//   npm i three maplibre-gl manifold-3d fflate esbuild @fontsource/fira-sans @fontsource/fira-sans-condensed
//   node scripts/vendor.mjs <node_modules folder>
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const NM = process.argv[2].replaceAll('\\', '/'), out = new URL('../vendor/', import.meta.url), to = p => new URL(p, out);
const { build } = await import(pathToFileURL(NM + '/esbuild/lib/main.js'));
const entry = `
export { BufferAttribute, BufferGeometry, Color, DataTexture, DirectionalLight, Group, HemisphereLight, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NearestFilter, NoToneMapping, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster, RedFormat, RGBAFormat, Scene, ShadowMaterial, ShaderMaterial, OrthographicCamera, WebGLRenderTarget, SRGBColorSpace, Texture, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderer, Box3, Sphere, Spherical, MathUtils, Matrix4, Quaternion } from 'three';
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';`;
await mkdir(out, { recursive: true });
await build({ stdin: { contents: entry, resolveDir: NM + '/..' }, nodePaths: [NM], bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none', outfile: decodeURIComponent(to('three.js').pathname.slice(1)) });
for (const [a, b] of [['three/LICENSE', 'three.LICENSE'], ['fflate/esm/browser.js', 'fflate.js'], ['fflate/LICENSE', 'fflate.LICENSE'], ['maplibre-gl/dist/maplibre-gl.css', 'maplibre/maplibre-gl.css'], ['maplibre-gl/LICENSE.txt', 'maplibre/LICENSE.txt'], ['manifold-3d/manifold.js', 'manifold/manifold.js'], ['manifold-3d/manifold.wasm', 'manifold/manifold.wasm']]) await cp(`${NM}/${a}`, to(b)).catch(e => console.log('skipped', a, e.code));
for (const [a, b] of [['maplibre-gl.mjs', 'maplibre-gl.js'], ['maplibre-gl-worker.mjs', 'maplibre-gl-worker.js']]) await build({ entryPoints: [`${NM}/maplibre-gl/dist/${a}`], bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none', outfile: decodeURIComponent(to('maplibre/' + b).pathname.slice(1)) });
await mkdir(to('fonts/'), { recursive: true });
let css = '';
for (const [pkg, family, weights] of [['fira-sans', 'Fira Sans', [400, 500, 600]], ['fira-sans-condensed', 'Fira Sans Condensed', [500, 600, 700]]]) for (const w of weights) for (const [s, range] of [['latin-ext', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'], ['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD']]) {
  const f = `${pkg}-${s}-${w}-normal.woff2`; await cp(`${NM}/@fontsource/${pkg}/files/${f}`, to('fonts/' + f)); css += `@font-face{font-family:'${family}';font-style:normal;font-weight:${w};font-display:swap;src:url(${f}) format('woff2');unicode-range:${range}}\n`;
}
await writeFile(to('fonts/fonts.css'), css); console.log('vendor files are up to date');
