function renderSummaryContent(summary) {
  const raw = (summary || '').trim()
  if (!raw) {
    return <p className="text-[15px] leading-relaxed text-muted">Không có nội dung tóm tắt.</p>
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const blocks = []
  let currentBullets = []

  const flushBullets = () => {
    if (currentBullets.length > 0) {
      blocks.push({ type: 'bullets', items: currentBullets })
      currentBullets = []
    }
  }

  for (const line of lines) {
    const bulletMatch = line.match(/^[-*•]\s+(.*)$/)
    if (bulletMatch) {
      currentBullets.push(bulletMatch[1])
    } else {
      flushBullets()
      blocks.push({ type: 'paragraph', text: line })
    }
  }
  flushBullets()

  return (
    <div className="flex flex-col gap-2.5">
      {blocks.map((block, idx) =>
        block.type === 'bullets' ? (
          <ul key={idx} className="flex list-disc flex-col gap-1.5 pl-4.5">
            {block.items.map((item, i) => (
              <li key={i} className="text-[15px] leading-relaxed">
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p key={idx} className="text-[15px] leading-relaxed">
            {block.text}
          </p>
        ),
      )}
    </div>
  )
}

/**
 * Read-only summary: formatted summary (paragraphs/bullets) + list of decisions.
 * Props: summary (string), decisions (string[]), taskCount, onOpenTasks()
 */
export default function SummaryView({ summary, decisions, taskCount, onOpenTasks }) {
  return (
    <div className="flex flex-col gap-5.5 py-4">
      {renderSummaryContent(summary)}
 
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Đã chốt</h2>
        {decisions.length > 0 ? (
          <ul className="flex list-disc flex-col gap-1.5 pl-4.5">
            {decisions.map((decision) => (
              <li key={decision} className="text-sm leading-normal">
                {decision}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Không có quyết định nào được ghi lại.</p>
        )}
      </section>
 
      <section className="flex flex-col gap-2 border-t border-line pt-4">
        <h2 className="text-sm font-semibold">Việc được giao</h2>
        <p className="text-sm leading-normal">
          AI nghe được {taskCount} việc. Xem lại và chọn việc nào gửi đi.
        </p>
        <button type="button" onClick={onOpenTasks} className="self-start text-sm text-accent underline underline-offset-3">
          Xem các việc
        </button>
      </section>
    </div>
  )
}
