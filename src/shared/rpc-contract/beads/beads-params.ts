import { z } from 'zod'
import { BEAD_DEPENDENCY_TYPES, BEAD_STATUSES, type BeadPriority } from '../../beads/beads-types'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  OptionalBoolean,
  OptionalPlainString,
  OptionalPositiveInt,
  OptionalString,
  requiredString
} from '../rpc-param-primitives'

const BeadPrioritySchema = z
  .number()
  .int()
  .min(0)
  .max(4)
  .transform((value) => value as BeadPriority)

const OptionalBeadPriority = BeadPrioritySchema.optional()
const OptionalBeadStatus = z.enum(BEAD_STATUSES).optional()
const OptionalBeadListStatus = z.enum([...BEAD_STATUSES, 'all'] as const).optional()
const OptionalBeadDependencyType = z.enum(BEAD_DEPENDENCY_TYPES).optional()
const OptionalStringArray = z.array(requiredString('Invalid list entry')).optional()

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
    status: OptionalBeadListStatus,
    type: OptionalString,
    priority: OptionalBeadPriority,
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
    priority: OptionalBeadPriority,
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
    priority: OptionalBeadPriority,
    assignee: OptionalString,
    labels: OptionalStringArray,
    parent: OptionalString,
    blocks: OptionalStringArray,
    blockedBy: OptionalStringArray
  })
)

export const BeadsUpdateParams = lazyZodSchema(() =>
  z.object({
    ...repoSelectorFields,
    id: requiredString('Bead ID is required'),
    title: OptionalString,
    description: OptionalPlainString,
    notes: OptionalPlainString,
    status: OptionalBeadStatus,
    priority: OptionalBeadPriority,
    type: OptionalString,
    assignee: OptionalPlainString,
    addLabels: OptionalStringArray,
    removeLabels: OptionalStringArray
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
    type: OptionalBeadDependencyType
  })
)
