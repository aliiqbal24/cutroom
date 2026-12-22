import { internalAction, internalMutation, query } from './_generated/server'
import { internal } from './_generated/api'
import { catalog } from './schema'
import { refresh } from '../shared/hedra'
export const latest = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query('catalogs').unique())?.data ?? null,
})
export const publish = internalMutation({
  args: { data: catalog },
  handler: async (ctx, { data }) => {
    const row = await ctx.db.query('catalogs').unique()
    if (!row) await ctx.db.insert('catalogs', { data })
    else if (row.data.checked < data.checked) await ctx.db.patch('catalogs', row._id, { data })
  },
})
export const sync = internalAction({
  args: {},
  handler: async (ctx) => {
    const data = await refresh()
    if (!data.routes.length) throw Error('Hedra unavailable')
    await ctx.runMutation(internal.models.publish, { data })
    return { checked: data.checked, routes: data.routes.length, issues: data.issues }
  },
})
