import type {StructureResolver} from 'sanity/structure'
import {BarChartIcon} from '@sanity/icons/BarChart'
import {UsersIcon} from '@sanity/icons/Users'
import {TEAM_CATEGORIES} from './schemaTypes/documents/team-member'

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Track Academy website')
    .items([
      S.listItem()
        .title('Team')
        .icon(UsersIcon)
        .child(
          S.list()
            .title('Team')
            .items([
              ...TEAM_CATEGORIES.map((category) =>
                S.listItem()
                  .id(category.value)
                  .title(category.title)
                  .child(
                    S.documentTypeList('teamMember')
                      .title(category.title)
                      .filter('_type == "teamMember" && category == $category')
                      .params({category: category.value})
                      .defaultOrdering([
                        {field: 'order', direction: 'asc'},
                        {field: 'name', direction: 'asc'},
                      ])
                      .initialValueTemplates([
                        S.initialValueTemplateItem('teamMember-by-category', {category: category.value}),
                      ]),
                  ),
              ),
              S.divider(),
              S.documentTypeListItem('teamMember').title('Everyone'),
            ]),
        ),
      S.documentTypeListItem('event').title('Events'),
      S.documentTypeListItem('fixture').title('Fixtures'),
      S.divider(),
      S.listItem()
        .title('Impact stats')
        .id('impactStats')
        .icon(BarChartIcon)
        .child(S.document().schemaType('impactStats').documentId('impactStats').title('Impact stats')),
    ])
