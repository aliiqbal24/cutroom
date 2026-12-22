import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'
export const plan = v.object({
  name: v.string(),
  clip: v.string(),
  duration: v.number(),
  aspect: v.string(),
  budget: v.number(),
  shots: v.array(
    v.object({
      start: v.number(),
      prompt: v.string(),
      model: v.string(),
      locked: v.boolean(),
      takes: v.number(),
    }),
  ),
})
export const catalog = v.object({
  routes: v.array(
    v.object({
      id: v.string(),
      key: v.string(),
      quality: v.string(),
      audio: v.boolean(),
      rate: v.number(),
      times: v.array(v.number()),
      name: v.string(),
      aspects: v.array(v.string()),
      source: v.string(),
    }),
  ),
  checked: v.number(),
  issues: v.array(v.string()),
})
export default defineSchema({
  catalogs: defineTable({ data: catalog }),
  rooms: defineTable({
    key: v.string(),
    plan,
    version: v.number(),
    event: v.string(),
    expires: v.number(),
    cost: v.union(v.number(), v.null()),
  })
    .index('by_key', ['key'])
    .index('by_expiry', ['expires']),
  meter: defineTable({ hour: v.number(), writes: v.number(), creates: v.number() }),
})
