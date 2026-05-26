const SEVERITY_STYLES = {
  high:   { bg: 'bg-red-900/30',    border: 'border-red-700',    badge: 'bg-red-700',    dot: '🔴' },
  medium: { bg: 'bg-yellow-900/30', border: 'border-yellow-700', badge: 'bg-yellow-700', dot: '🟡' },
  low:    { bg: 'bg-blue-900/30',   border: 'border-blue-700',   badge: 'bg-blue-700',   dot: '🔵' },
}

export default function WarningsPanel({ warnings }) {
  if (!warnings?.length) {
    return (
      <div className="px-4 py-3 border-b border-gray-800 bg-green-900/20">
        <p className="text-green-400 text-sm font-medium">✅ No issues found — query looks efficient</p>
      </div>
    )
  }

  const high = warnings.filter(w => w.severity === 'high').length
  const medium = warnings.filter(w => w.severity === 'medium').length
  const low = warnings.filter(w => w.severity === 'low').length

  return (
    <div className="border-b border-gray-800 overflow-y-auto max-h-64">
      {/* Summary bar */}
      <div className="px-4 py-2 border-b border-gray-800 flex gap-4 text-xs sticky top-0 bg-gray-950">
        <span className="text-gray-400">{warnings.length} issues</span>
        {high > 0 && <span className="text-red-400">● {high} high</span>}
        {medium > 0 && <span className="text-yellow-400">● {medium} medium</span>}
        {low > 0 && <span className="text-blue-400">● {low} low</span>}
      </div>

      {/* Warning list */}
      {warnings.map((w, i) => {
        const s = SEVERITY_STYLES[w.severity] || SEVERITY_STYLES.low
        return (
          <div key={i} className={`px-4 py-3 border-b border-gray-800/50 ${s.bg}`}>
            <div className="flex items-start gap-2">
              <span className="text-xs mt-0.5">{s.dot}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs text-gray-300">{w.rule}</span>
                  {w.field && (
                    <span className="text-xs text-gray-500">on <code className="text-blue-300">{w.field}</code></span>
                  )}
                </div>
                <p className="text-sm text-gray-200 mt-1">{w.message}</p>
                <p className="text-xs text-gray-400 mt-1">
                  <span className="text-green-400">Fix: </span>{w.fix}
                </p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}