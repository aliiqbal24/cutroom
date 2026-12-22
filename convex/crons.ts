import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'
const jobs = cronJobs()
jobs.interval('Hedra video routes', { hours: 6 }, internal.models.sync)
jobs.interval('Retire old reviews', { minutes: 15 }, internal.rooms.purge)
export default jobs
