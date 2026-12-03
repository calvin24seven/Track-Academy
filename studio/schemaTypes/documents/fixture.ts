import {defineField, defineType} from 'sanity'
import {ActivityIcon} from '@sanity/icons/Activity'

export const fixture = defineType({
  name: 'fixture',
  type: 'document',
  icon: ActivityIcon,
  description:
    'Club fixtures for the Competitions page. Past fixtures hide themselves automatically, so there is no need to delete them.',
  fields: [
    defineField({
      name: 'title',
      type: 'string',
      description: 'e.g. "MYAL Fixture 4".',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'date',
      type: 'date',
      options: {dateFormat: 'D MMMM YYYY'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'competition',
      type: 'string',
      description: 'e.g. "Middlesex Youth Athletics League".',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'venue',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'ages',
      title: 'Age groups',
      type: 'string',
      description: 'e.g. "U12–U16".',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'status',
      title: 'Entry type',
      type: 'string',
      options: {
        list: [
          {title: 'Selected squad (coaches pick athletes via Spond)', value: 'selected-squad'},
          {title: 'Self-entry (athletes enter with the organiser)', value: 'self-entry'},
        ],
        layout: 'radio',
      },
      initialValue: 'selected-squad',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'entry',
      title: 'Entry details',
      type: 'text',
      rows: 2,
      description: 'One or two sentences on how to take part.',
      validation: (rule) => rule.required().max(300),
    }),
  ],
  orderings: [{title: 'Date', name: 'date', by: [{field: 'date', direction: 'desc'}]}],
  preview: {
    select: {title: 'title', date: 'date', venue: 'venue'},
    prepare({title, date, venue}) {
      return {title, subtitle: [date, venue].filter(Boolean).join(' · ')}
    },
  },
})
