import {defineConfig} from 'vite'

export default defineConfig({
  build:{
    rollupOptions:{
      output:{
        // Reuse the WebGL engine across updates to the rooms and finishes.
        manualChunks(id){
          if(id.includes('/node_modules/three/build/three.core'))return 'three-core'
          if(id.includes('/node_modules/three/'))return 'three-renderer'
        }
      }
    }
  }
})
