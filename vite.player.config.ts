import {defineConfig} from 'vite';
// Serve this as inert text in the editor; dev Vite would transform a .js URL and attach a source map.
export default defineConfig({
 build:{outDir:'src/generated',emptyOutDir:true,lib:{entry:'src/player/main.ts',name:'GameStudioPlayer',formats:['iife'],fileName:()=> 'player-source.txt'},rollupOptions:{output:{inlineDynamicImports:true}},minify:true,sourcemap:false}
});
