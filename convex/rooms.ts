import { v, ConvexError } from 'convex/values'
import {
  mutation,
  internalMutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from './_generated/server'
import { plan } from './schema'
import { bill, validate, type Plan } from '../shared/plan'
// The unguessable URL fragment is the edit capability. It never goes to the static host.
const lookup = async (ctx: QueryCtx, key: string) => {
  if (!/^[0-9a-f]{48}$/.test(key)) throw new ConvexError('Invalid link')
  return await ctx.db
    .query('rooms')
    .withIndex('by_key', (q) => q.eq('key', key))
    .unique()
}
async function quote(ctx: MutationCtx, p: Plan, create = false) {
  validate(p)
  const hour = Math.floor(Date.now() / 3600000)
  const meter = await ctx.db.query('meter').unique()
  const writes = (meter?.hour === hour ? meter.writes : 0) + 1,
    creates = (meter?.hour === hour ? meter.creates : 0) + Number(create)
  if (writes > 2400 || creates > 120) throw new ConvexError('Hourly room limit reached')
  if (meter) await ctx.db.patch('meter', meter._id, { hour, writes, creates })
  else await ctx.db.insert('meter', { hour, writes, creates })
  const cat = await ctx.db.query('catalogs').unique()
  const total = bill(p, cat?.data.routes ?? []).total
  return Number.isFinite(total) ? total : null
}
export const open = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => await lookup(ctx, key),
})
export const create = mutation({
  args: { key: v.string(), plan },
  handler: async (ctx, args) => {
    if (await lookup(ctx, args.key)) throw new ConvexError('Already in use')
    const cost = await quote(ctx, args.plan, true)
    await ctx.db.insert('rooms', {
      ...args,
      cost,
      version: 1,
      event: 'Room opened',
      expires: Date.now() + 7 * 86400000,
    })
  },
})
export const save = mutation({
  args: { key: v.string(), plan, version: v.number(), event: v.string() },
  handler: async (ctx, args) => {
    const row = await lookup(ctx, args.key)
    if (!row || row.expires <= Date.now()) throw new ConvexError('Room expired')
    if (row.version !== args.version) return false
    if (
      row.plan.clip !== args.plan.clip ||
      row.plan.duration !== args.plan.duration ||
      row.plan.aspect !== args.plan.aspect ||
      args.event.length > 100
    )
      throw new ConvexError('Invalid revision')
    const cost = await quote(ctx, args.plan)
    await ctx.db.patch('rooms', row._id, {
      plan: args.plan,
      version: row.version + 1,
      event: args.event,
      cost,
    })
    return true
  },
})
export const purge = internalMutation({
  args: {},
  handler: async (ctx) => {
    const expired = await ctx.db
      .query('rooms')
      .withIndex('by_expiry', (q) => q.lte('expires', Date.now()))
      .take(150)
    for (const room of expired) await ctx.db.delete('rooms', room._id)
  },
})
