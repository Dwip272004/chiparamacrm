import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentLoadingTask } from 'pdfjs-dist'
import { fetchResume } from './DocxPreview'
import { Spinner } from './ui'

// PDFs are drawn onto canvases here instead of using an iframe: browsers set to download PDFs (and most mobile
// browsers) save the file rather than showing it. The renderer is only downloaded when a PDF is opened.
export default function PdfPreview({ candidateId }: { candidateId: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')

  useEffect(() => {
    let gone = false
    let task: PDFDocumentLoadingTask | undefined
    async function show() {
      const [data, pdfjs, worker] = await Promise.all([
        fetchResume(candidateId),
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
      ])
      if (gone) return
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      task = pdfjs.getDocument({ data })
      const doc = await task.promise
      const el = box.current
      if (gone || !el) return
      el.replaceChildren()
      const width = Math.min(el.clientWidth || 640, 1000)
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n)
        const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * ratio })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width; canvas.height = viewport.height
        canvas.className = 'mx-auto mb-3 h-auto w-full max-w-[1000px] rounded-lg border border-slate-200 bg-white shadow-card'
        canvas.setAttribute('aria-label', `Resume page ${n} of ${doc.numPages}`)
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
        if (gone) return
        el.appendChild(canvas)
        setState('ready')
      }
    }
    setState('loading')
    show().catch((e) => { if (!gone) setState((e as Error).message || 'Could not show the file') })
    return () => { gone = true; task?.destroy() }
  }, [candidateId])

  return (
    <div className="flex-1">
      {state === 'loading' && <div className="rounded-xl border border-slate-200 bg-white py-14 text-center text-sm text-slate-500"><Spinner />Loading resume…</div>}
      {state !== 'loading' && state !== 'ready' && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{state} — use Download to open it instead.</div>}
      <div ref={box} />
    </div>
  )
}
