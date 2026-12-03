import {defineField, defineType} from 'sanity'
import {UserIcon} from '@sanity/icons/User'

export const TEAM_CATEGORIES = [
  {title: 'Team', value: 'team'},
  {title: 'Coaches', value: 'coach'},
  {title: 'Mentors', value: 'mentor'},
  {title: 'Tutors', value: 'tutor'},
  {title: 'Trustees', value: 'trustee'},
]

export const teamMember = defineType({
  name: 'teamMember',
  title: 'Team member',
  type: 'document',
  icon: UserIcon,
  fields: [
    defineField({
      name: 'name',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'category',
      type: 'string',
      description: 'Which section of the Team page this person appears in.',
      options: {list: TEAM_CATEGORIES, layout: 'radio'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'role',
      type: 'string',
      description: 'Optional job title, e.g. "Head of Sport" or "Chair". Leave blank to show the name only.',
    }),
    defineField({
      name: 'photo',
      type: 'image',
      description: 'Portrait photo. Click the crop icon to set the focal point so faces stay in frame.',
      options: {hotspot: true},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'order',
      title: 'Display order',
      type: 'number',
      description: 'Lower numbers appear first within the section. People with the same number are sorted by name.',
      initialValue: 100,
      validation: (rule) => rule.integer().min(0),
    }),
  ],
  orderings: [
    {
      title: 'Section, then display order',
      name: 'categoryOrder',
      by: [
        {field: 'category', direction: 'asc'},
        {field: 'order', direction: 'asc'},
        {field: 'name', direction: 'asc'},
      ],
    },
  ],
  preview: {
    select: {title: 'name', role: 'role', category: 'category', media: 'photo'},
    prepare({title, role, category, media}) {
      const section = TEAM_CATEGORIES.find((item) => item.value === category)?.title
      return {title, subtitle: [section, role].filter(Boolean).join(' · '), media}
    },
  },
})
