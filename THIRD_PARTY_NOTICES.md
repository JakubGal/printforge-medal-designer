# Third-party runtime notices

The static PrintForge artifact packages the Replicad OpenCascade.js single-
threaded runtime for exact B-Rep/STEP generation:

- `replicad-opencascadejs` 1.0.0
- License: LGPL-2.1-only
- Packaged license: `public/assets/medals/cad-kernel/LICENSE.txt`
- Package source/project metadata: distributed by the
  `replicad-opencascadejs` npm package

The WebAssembly and JavaScript runtime are lazy-loaded only when exact STEP
generation needs them. Preserve the packaged license and comply with the LGPL's
source/relinking requirements when distributing the site.

## Trailtile

Trailtile packages these parts in `public/workspaces/trailtile/vendor/`, each
with its license next to it:

| Part | License | Packaged license |
| --- | --- | --- |
| three.js 0.188.0 | MIT | `three.LICENSE` |
| Manifold 4.0.0 | Apache-2.0 | `manifold/LICENSE` |
| MapLibre GL JS 6.23.1 | BSD-3-Clause | `maplibre/LICENSE.txt` |
| fflate 0.8.4 | MIT | `fflate.LICENSE` |
| Fira Sans, Fira Sans Condensed, Open Sans, Nunito, Zilla Slab, Saira Semi Condensed | OFL-1.1 | `fonts/OFL.txt` |

Its maps are made from OpenStreetMap data (© OpenStreetMap contributors, ODbL)
in tiles by OpenFreeMap and OpenMapTiles, with heights from Mapterhorn and
Terrain Tiles. Single buildings also come from Overture Maps, from open data of
the survey offices of Slovakia and Czechia and the City of Prague (CC BY 4.0),
and from free 3D models (CC0, CC BY, CC BY-SA). None of these data are part of
this repository; the browser loads them while a map is made, and the map names
the author, license, and address of each model and scan. Keep the credits on its
start page. Its README lists the sources and explains the credit that has to go
with printed maps that are sold.

## Everything else

Development/build dependencies are recorded in `package.json` and
`pnpm-lock.yaml`; they are not copied wholesale into the static `public/`
artifact. Before a commercial launch, generate and review a complete dependency
license inventory for the exact lockfile and attach any additional notices it
requires.

The optional local AI companion and model files are not part of the static
artifact. Their upstream licenses and links are disclosed inside the local
image-generation information dialog and must ship with any future desktop
installer.
