import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { FileText } from 'lucide-react'
import { openPdf } from './pdf'

// "p. 3" after a quote: opens the PDF at the page (and highlight) the quote came from.
export default function PdfRefView({ node }: ReactNodeViewProps) {
  const { pdfId, page, markId } = node.attrs as { pdfId: string; page: number; markId: string | null }
  return (
    <NodeViewWrapper as="span" className="note-pdf-ref">
      <button
        type="button"
        contentEditable={false}
        title={`Open the PDF at page ${page}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => openPdf({ pdfId, page, markId: markId ?? undefined })}
      >
        <FileText className="h-3 w-3" aria-hidden="true" />
        p. {page}
      </button>
    </NodeViewWrapper>
  )
}
