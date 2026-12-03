import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  api: {
    projectId: '4ojuby7c',
    dataset: 'production',
  },
  // Hosted at https://trackacademy.sanity.studio
  studioHost: 'trackacademy',
  deployment: {autoUpdates: true},
})
