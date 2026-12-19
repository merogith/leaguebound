import { defineConfig } from 'vite';
export default defineConfig({
  // Large imported assets are immutable during ordinary development. On Windows,
  // watching newly copied license/model files can fail while the OS holds them.
  server:{watch:{ignored:['**/public/assets/**']}},
  build:{rollupOptions:{input:{game:'index.html',qa:'qa.html'},output:{manualChunks(id){
    if(id.includes('/node_modules/')&&id.includes('/three/'))return 'arena-three';
    if(id.includes('/node_modules/')&&/\/(react|react-dom|scheduler)\//.test(id))return 'ui-react';
    if(id.endsWith('/national-data.json'))return 'catalogue-data';
    if(id.endsWith('/national-pack.json'))return 'national-kits';
    if(id.endsWith('/standard-pack.json'))return 'standard-data';
  }}}},
});
