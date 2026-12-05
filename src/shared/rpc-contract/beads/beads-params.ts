import { z } from 'zod'
import { BEAD_DEPENDENCY_TYPES, BEAD_STATUSES } from '../../beads/beads-types'
import { normalizeBeadPriority } from '../../beads/beads-display'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  OptionalBoolean,
  OptionalPlainString,
  OptionalPositiveInt,
  OptionalString,
  requiredString
} from '../rpc-param-primitives'

function beadPrioritySchema() {
  return z
    .number()
    .int()
    .min(0)
    .max(4)
    .transform((value) => normalizeBeadPriority(value))
}

const optionalBeadPriority = () => beadPrioritySchema().optional()
const optionalBeadStatus = () => z.enum(BEAD_STATUSES).optional()
const optionalBeadListStatus = () => z.enum([...BEAD_STATUSES, 'all'] as const).optional()
const optionalBeadDependencyType = () => z.enum(BEAD_DEPENDENCY_TYPES).optional()
const optionalStringArray = () => z.array(requiredString('Invalid list entry')).optional()

const repoSelectorFields = {
  repoId: OptionalString,
  repoPath: OptionalString
}

export const BeadsReposParams = lazyZodSchema(() => z.object({}).optional())

export const BeadsStatusParams = lazyZodSchema(() => z.object(repoSelectorFields))

export const BeadsInitParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    stealth: OptionalBoolean,
    prefix: OptionalString
  })
)

export const BeadsListParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    status: optionalBeadListStatus(),
    type: OptionalString,
    priority: optionalBeadPriority(),
    assignee: OptionalString,
    label: OptionalString,
    parent: OptionalString,
    search: OptionalString,
    limit: OptionalPositiveInt
  })
)

export const BeadsReadyParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    type: OptionalString,
    priority: optionalBeadPriority(),
    assignee: OptionalString,
    label: OptionalString,
    limit: OptionalPositiveInt
  })
)

export const BeadsShowParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    id: requiredString('Bead ID is required'),
    includeHistory: OptionalBoolean
  })
)

export const BeadsCreateParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    title: requiredString('Title is required'),
    description: OptionalPlainString,
    type: OptionalString,
    priority: optionalBeadPriority(),
    assignee: OptionalString,
    labels: optionalStringArray(),
    parent: OptionalString,
    blocks: optionalStringArray(),
    blockedBy: optionalStringArray()
  })
)

export const BeadsUpdateParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    id: requiredString('Bead ID is required'),
    title: OptionalString,
    description: OptionalPlainString,
    notes: OptionalPlainString,
    status: optionalBeadStatus(),
    priority: optionalBeadPriority(),
    type: OptionalString,
    assignee: OptionalPlainString,
    addLabels: optionalStringArray(),
    removeLabels: optionalStringArray()
  })
)

export const BeadsCloseParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    id: requiredString('Bead ID is required'),
    reason: OptionalString
  })
)

export const BeadsReopenParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    id: requiredString('Bead ID is required'),
    reason: OptionalString
  })
)

export const BeadsCommentParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    id: requiredString('Bead ID is required'),
    text: requiredString('Comment text is required')
  })
)

export const BeadsDepParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    issueId: requiredString('Issue ID is required'),
    dependsOnId: requiredString('Dependency ID is required'),
    type: optionalBeadDependencyType()
  })
)
