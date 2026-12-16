import { defineBuildConfig } from 'unbuild'

export default defineBuildConfig({
  clean: true,
  // nuxt-vuefire installs consola as its own dependency, so keep it out of the bundle
  externals: ['consola'],
})
