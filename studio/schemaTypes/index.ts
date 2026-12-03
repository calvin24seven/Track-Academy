import {event} from './documents/event'
import {fixture} from './documents/fixture'
import {impactStats} from './documents/impact-stats'
import {teamMember} from './documents/team-member'

export const schemaTypes = [teamMember, event, fixture, impactStats]

/** Document types that exist exactly once and cannot be created, duplicated or deleted. */
export const SINGLETON_TYPES = new Set(['impactStats'])
