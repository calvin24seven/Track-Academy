import {defineArrayMember, defineField, defineType} from 'sanity'
import {BarChartIcon} from '@sanity/icons/BarChart'

/** Singleton: the headline figures shown on the Homepage, Impact and Support pages. */
export const impactStats = defineType({
  name: 'impactStats',
  title: 'Impact stats',
  type: 'document',
  icon: BarChartIcon,
  fields: [
    defineField({
      name: 'youngPeopleReached',
      title: 'Young people reached in the past year',
      type: 'number',
      description: 'Shown on the Homepage, Impact and Support pages.',
      validation: (rule) => rule.required().integer().min(0),
    }),
    defineField({
      name: 'demographics',
      title: 'Who we reach (percentages)',
      type: 'array',
      description: 'Shown on the Homepage and Impact pages. Four items fit the layout best.',
      of: [
        defineArrayMember({
          name: 'demographic',
          type: 'object',
          fields: [
            defineField({
              name: 'percentage',
              type: 'number',
              validation: (rule) => rule.required().min(0).max(100),
            }),
            defineField({
              name: 'label',
              type: 'string',
              description: 'Finishes the sentence "XX% …", e.g. "girls" or "from low-income families".',
              validation: (rule) => rule.required().max(90),
            }),
          ],
          preview: {
            select: {percentage: 'percentage', label: 'label'},
            prepare: ({percentage, label}) => ({title: `${percentage ?? '?'}% ${label ?? ''}`}),
          },
        }),
      ],
      validation: (rule) => rule.required().min(1).max(6),
    }),
    defineField({
      name: 'annualReport',
      type: 'object',
      description: 'The download linked from the Impact page.',
      fields: [
        defineField({
          name: 'year',
          type: 'number',
          validation: (rule) => rule.required().integer().min(2000).max(2100),
        }),
        defineField({
          name: 'file',
          title: 'PDF',
          type: 'file',
          options: {accept: 'application/pdf'},
          validation: (rule) => rule.required(),
        }),
      ],
      validation: (rule) => rule.required(),
    }),
  ],
  preview: {
    prepare: () => ({title: 'Impact stats'}),
  },
})
