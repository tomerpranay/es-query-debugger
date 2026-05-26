const PENALTIES = {
  high: 25,
  medium: 10,
  low: 5
}

export function scoreQuery(warnings) {
  let score = 100
  for (const warning of warnings) {
    score -= PENALTIES[warning.severity] || 0
  }
  return Math.max(0, score)
}

export function scoreLabel(score) {
  if (score >= 85) return { label: 'Excellent', color: 'green' }
  if (score >= 65) return { label: 'Good', color: 'blue' }
  if (score >= 40) return { label: 'Needs Work', color: 'yellow' }
  return { label: 'Poor', color: 'red' }
}