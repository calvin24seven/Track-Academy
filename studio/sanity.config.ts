import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {schemaTypes, SINGLETON_TYPES} from './schemaTypes'
import {structure} from './structure'

export default defineConfig({
  name: 'default',
  title: 'Track Academy',
  projectId: '4ojuby7c',
  dataset: 'production',

  plugins: [structureTool({structure})],

  schema: {
    types: schemaTypes,
    templates: (templates) => [
      // Singletons can't be created from the "+" menu.
      ...templates.filter(({schemaType}) => !SINGLETON_TYPES.has(schemaType)),
      {
        id: 'teamMember-by-category',
        title: 'Team member in section',
        schemaType: 'teamMember',
        parameters: [{name: 'category', type: 'string'}],
        value: (params: {category: string}) => ({category: params.category, order: 100}),
      },
    ],
  },

  document: {
    // Singletons can only be edited and published, never duplicated or deleted.
    actions: (actions, {schemaType}) =>
      SINGLETON_TYPES.has(schemaType)
        ? actions.filter(({action}) => action && ['publish', 'discardChanges', 'restore'].includes(action))
        : actions,
  },
})
