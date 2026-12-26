// The colours that the palettes of the first version had. A link from that time says no version (see pack() in design.js), and its map keeps the look it was made with.
const PARTS = ['low', 'mid', 'high', 'peak', 'forest', 'forest2', 'water', 'stream', 'ground', 'road', 'wall', 'roof', 'flat', 'green', 'route', 'names', 'frame', 'label', 'accent'];
const AGO = {
  wall: '2e3038643f306065659ca3a682803f058c6d258dfc53cdf32e30386065659ca3a6b155339ca3a682803fe63328f0f0f02e3038f0f0f0e63328',
  meadow: '93a68abdb394ddd2bcf7f5f040604d40604d3b82b03b82b0ddd2bcf7f5f0f7f5f0c9724abdb39493a68aff5a1f2b2b2b2b2b2bf7f5f0ff5a1f',
  hiking: 'b4cc98d3dca0f0e4beffffff6aa1656aa16555a5da55a5daf0e4beffffffd9d5ccd98b6ac3beb3b4cc98e0322b1f2326ffffff1f2326e0322b',
  snow: 'aeb7bdcbd2d6e6eaecffffff7c8d7f7c8d7f5fb0dc5fb0dce6eaecffffffffffffaeb7bdcbd2d69fb894de2f2f2c3036ffffff2c3036de2f2f',
  glacier: '23476e4f86ada3cfe0ffffff14304a33606b1f7fd11f7fd1dcebf1ffffffffffff5b8baba3cfe093b8a8ff6a13ffffff14304affffffff6a13',
  forest: '24402f4b6b4e94a583e8dbb71b2a211b2a213c8fa83c8fa894a583e8dbb7e8dbb7ae835bcdbf984b6b4ef7c331f7f3e81b2a21f7f3e8f7c331',
  night: '15171b252a323a414b5b64701f3a331f3a332f6d9e2f6d9e15171b3a414b5b64703a414b3a414b1f3a33ffd23ff3f1e915171bf3f1e9ffd23f',
  nordic: '35424b5c6e7997a7aee3e8e92f51462f514655aada55aada35424b5c6e79e3e8e997a7aec0cace2f5146f2b632ffffff24303afffffff2b632',
  desert: '7d3f27b0603ad3935cebc58e6d6a386d6a382fa39f2fa39fd3935cebc58eebc58eb0603ad9b5866d6a38fff8eafff8ea3b211afff8eafff8ea',
  autumn: '4b2d1e8b4a23c77a2eecbb605f5c2c5f5c2c3f748f3f748f4b2d1e8b4a23ecbb608b4a23c77a2e5f5c2cfbf3e2fbf3e233201afbf3e2fbf3e2',
  dusk: '35264d6a4480b26a90f3b59d2d5a582d5a582a7fb82a7fb835264d6a4480f3b59db26a908f5a902d5a58ffe27afff4e2241938fff4e2ffe27a',
  rose: 'b1677dd295a3ecc3cafdf3f37f8f737f8f736fa9bd6fa9bdf6dfe2fdf3f3fdf3f3d98a9aecc3ca9fb8948c1d4f3a1a2bfdf3f33a1a2b8c1d4f',
  riso: 'd2ae80e2c8a3efe0c8f9f3ea5e7a5a5e7a5a1f9aa81f9aa8efe0c8f9f3eaf9f3ea1f9aa8d2ae808fa98aff3d7f2f2a262f2a26f9f3eaff3d7f',
  blueprint: '10305c1b48833268ad6d9bd0081c36081c36081c36081c3610305c3268ad6d9bd03268ad4c80bd1b4883ffffffffffff10305cffffffffffff',
  white: 'f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1f4f4f1d92b2bd92b2bf4f4f1d92b2bd92b2b',
  gold: '1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1f1c1c1fc8a14bc8a14b1c1c1fc8a14bc8a14b',
};
/** The colour of every part in a palette as it was then: {low: '#2e3038', ...}. */
export const colorsAgo = id => { const t = AGO[id] || AGO.wall; return Object.fromEntries(PARTS.map((r, i) => [r, '#' + t.slice(i * 6, i * 6 + 6)])); };
