// Sankofa visual template library • Apache-2.0
const categories = [
  ['correct', 'Correct', '#116044', '#e1f6ed'],
  ['partial', 'Partial', '#734700', '#fff2cf'],
  ['revise', 'Revise', '#942c35', '#ffe9ed'],
  ['hold', 'On hold', '#37446a', '#edf0fa']
]

/** Present independent observations. This component never calculates a grade. */
export function renderAssessmentEvidence(container, counts) {
  const doc = container.ownerDocument
  const list = doc.createElement('dl')
  list.setAttribute('aria-label', 'Assessment evidence by outcome')
  list.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,7rem),1fr));gap:.5rem;margin:.5rem 0;line-height:1.4'
  for (const [key, label, color, background] of categories) {
    const value = counts?.[key]
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RangeError('Expected a non-negative integer for ' + key)
    }
    const cell = doc.createElement('div')
    cell.style.cssText = 'border-radius:.75rem;padding:.75rem;overflow-wrap:anywhere'
    cell.style.color = color
    cell.style.backgroundColor = background
    const term = doc.createElement('dt')
    term.textContent = label
    const count = doc.createElement('dd')
    count.style.cssText = 'margin:0;font-size:1.4rem;font-weight:700;font-variant-numeric:tabular-nums'
    count.textContent = String(value)
    cell.append(term, count)
    list.append(cell)
  }
  container.replaceChildren(list)
}
