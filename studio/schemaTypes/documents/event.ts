import {defineField, defineType} from 'sanity'
import {CalendarIcon} from '@sanity/icons/Calendar'
import {linkValidation} from '../shared/link-validation'

const EVENT_TYPES = [
  {title: 'Open meet', value: 'open-meet'},
  {title: 'Community event', value: 'community'},
  {title: 'Schools and groups', value: 'schools'},
]

export const event = defineType({
  name: 'event',
  type: 'document',
  icon: CalendarIcon,
  description:
    'Confirmed public events for the Events page. Past events hide themselves automatically, so there is no need to delete them.',
  fields: [
    defineField({
      name: 'title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'type',
      type: 'string',
      options: {list: EVENT_TYPES, layout: 'radio'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'startDate',
      type: 'date',
      options: {dateFormat: 'D MMMM YYYY'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'endDate',
      type: 'date',
      description: 'Only for events that run over more than one day.',
      options: {dateFormat: 'D MMMM YYYY'},
      validation: (rule) =>
        rule.custom((endDate, context) => {
          const startDate = (context.document as {startDate?: string} | undefined)?.startDate
          if (endDate && startDate && endDate < startDate) return 'End date must be on or after the start date'
          return true
        }),
    }),
    defineField({
      name: 'venue',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'audience',
      type: 'string',
      description: 'Who it is for, e.g. "U13–U17 athletes" or "Families and supporters".',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'details',
      type: 'text',
      rows: 3,
      validation: (rule) => rule.required().max(400),
    }),
    defineField({
      name: 'actionLabel',
      title: 'Button text',
      type: 'string',
      description: 'e.g. "Book a place" or "Find out more".',
      validation: (rule) => rule.required().max(40),
    }),
    defineField({
      name: 'actionUrl',
      title: 'Button link',
      type: 'string',
      description: 'A full web address (https://…), a page on this site (/contact) or an email link (mailto:…).',
      validation: linkValidation,
    }),
  ],
  orderings: [{title: 'Date', name: 'startDate', by: [{field: 'startDate', direction: 'desc'}]}],
  preview: {
    select: {title: 'title', startDate: 'startDate', venue: 'venue'},
    prepare({title, startDate, venue}) {
      return {title, subtitle: [startDate, venue].filter(Boolean).join(' · ')}
    },
  },
})
