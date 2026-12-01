import type { Element, Root, RootContent, Text } from 'hast'

export function markIncomingText(source: string, starts: readonly number[]): (tree: Root) => void {
  function splitText(node: Text, parentStart: number | undefined): (Text | Element)[] {
    if (!node.value.trim()) return [node]
    const start = node.position?.start.offset ?? parentStart
    const end = node.position?.end.offset
    if (start === undefined) return [node]

    const next = starts.findIndex(offset => offset > start)
    const chunk = next < 0 ? starts.at(-1) : starts[next - 1]
    // Markdown can turn source syntax into different text (for example, escaped punctuation).
    // Split only when the source offsets map directly to the rendered text.
    if (end === undefined || source.slice(start, end) !== node.value) {
      return [chunk === undefined ? node : wrapText(node.value, chunk)]
    }

    const pieces: (Text | Element)[] = []
    let position = start
    let currentChunk = chunk
    for (let index = next; index >= 0 && starts[index] < end; index += 1) {
      const offset = starts[index]
      if ((source.codePointAt(offset - 1) ?? 0) > 0xffff) continue
      pieces.push(wrapText(source.slice(position, offset), currentChunk))
      position = offset
      currentChunk = offset
    }
    pieces.push(wrapText(source.slice(position, end), currentChunk))
    return pieces
  }

  function markChildren<T extends RootContent>(children: T[], parentStart?: number): (T | Text | Element)[] {
    return children.flatMap<T | Text | Element>(node => {
      if (node.type === 'text') return splitText(node, parentStart)
      if (node.type === 'element') node.children = markChildren(node.children, node.position?.start.offset)
      return [node]
    })
  }

  return tree => { tree.children = markChildren(tree.children) }
}

function wrapText(value: string, chunk: number | undefined): Text | Element {
  const text: Text = { type: 'text', value }
  return chunk === undefined ? text : {
    type: 'element', tagName: 'span', properties: { 'data-answer-chunk': chunk }, children: [text],
  }
}
