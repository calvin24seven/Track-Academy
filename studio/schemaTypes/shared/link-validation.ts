import type {StringRule} from 'sanity'

/** Accepts https:// links, on-site paths like /contact, and mailto: links. */
export const linkValidation = (rule: StringRule) =>
  rule.required().custom((value) => {
    if (!value) return true
    if (/^(https?:\/\/|mailto:|\/)/.test(value)) return true
    return 'Start with https://, mailto: or / (for a page on this site)'
  })
