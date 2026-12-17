import {defineConfig} from 'vite'
export default defineConfig({define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{outDir:'src/generated',emptyOutDir:false,
 lib:{entry:'src/flow/standalone.tsx',name:'FlowGame',formats:['iife'],fileName:()=> 'flow-player.txt'},
 minify:true,sourcemap:false}})
