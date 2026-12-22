import { Input, BlobSource, MP4, QTFF, WEBM, CanvasSink } from 'mediabunny'

// Sequential decode visits each frame once. Keep just two tiny pixel buffers
// for comparison, even on a 4K source.
export async function sequential(
  src: string,
  duration: number,
  progress: (n: number) => void,
  signal: AbortSignal,
  difference: (a: Uint8ClampedArray, b: Uint8ClampedArray) => number,
) {
  const blob = await (await fetch(src, { signal })).blob()
  const file = new Input({ source: new BlobSource(blob), formats: [MP4, QTFF, WEBM] })
  try {
    const track = await file.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) return null
    const sink = new CanvasSink(track, { width: 48, poolSize: 2 })
    let prev: Uint8ClampedArray | undefined,
      moving = 5,
      n = 0
    const starts = [0]
    for await (const { timestamp, canvas } of sink.canvases()) {
      signal.throwIfAborted()
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      const ms = Math.round(timestamp * 1000)
      if (prev) {
        const delta = difference(prev, pixels)
        if (delta > Math.max(23, moving * 3) && ms - starts.at(-1)! >= 200 && duration - ms >= 200)
          starts.push(ms)
        moving = moving * 0.84 + Math.min(19, delta) * 0.16
      }
      prev = pixels
      if (++n % 6 === 0) progress(ms / duration)
      if (starts.length > 60) break
    }
    return n ? starts : null
  } finally {
    file.dispose()
  }
}
