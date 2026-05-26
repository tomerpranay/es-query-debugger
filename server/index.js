import express from 'express'
import cors from 'cors'
import { parseQuery, parseAggs, parseSort } from './parser.js'
import { runRules } from './rules.js'
import { scoreQuery, scoreLabel } from './scorer.js'
import { createRequire } from 'module'

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

// Main analysis endpoint
app.post('/api/analyze', (req, res) => {
  const { query } = req.body

  if (!query) {
    return res.status(400).json({ error: 'No query provided' })
  }

  try {
    // Check if query is a full search request containing query, aggs, or sort
    const hasTopLevelKeys = query && (
      query.query !== undefined ||
      query.aggs !== undefined ||
      query.aggregations !== undefined ||
      query.sort !== undefined
    )

    let tree
    if (hasTopLevelKeys) {
      const children = []
      
      if (query.query) {
        const parsedQ = parseQuery(query.query, 2, 'query')
        if (parsedQ) {
          children.push({
            type: 'query_root',
            depth: 1,
            context: 'query',
            children: Array.isArray(parsedQ) ? parsedQ : [parsedQ]
          })
        }
      }
      
      const aggsBlock = query.aggs || query.aggregations
      if (aggsBlock) {
        const parsedAggs = parseAggs(aggsBlock, 2)
        if (parsedAggs && parsedAggs.length > 0) {
          children.push({
            type: 'aggs_root',
            depth: 1,
            context: 'aggregation',
            children: parsedAggs
          })
        }
      }
      
      if (query.sort) {
        const parsedSort = parseSort(query.sort, 2)
        if (parsedSort && parsedSort.length > 0) {
          children.push({
            type: 'sort_root',
            depth: 1,
            context: 'sort',
            children: parsedSort
          })
        }
      }
      
      tree = {
        type: 'request',
        depth: 0,
        children
      }
    } else {
      // Fallback to parsing raw query directly
      tree = parseQuery(query, 0, 'query')
    }

    const treeArray = Array.isArray(tree) ? tree : [tree]

    // Run rules against tree, passing full query body as rawQuery context
    const warnings = runRules(treeArray[0], query)

    // Calculate score
    const score = scoreQuery(warnings)
    const { label, color } = scoreLabel(score)

    return res.json({
      tree: treeArray[0],
      warnings,
      score,
      scoreLabel: label,
      scoreColor: color
    })
  } catch (err) {
    return res.status(500).json({ error: `Parse error: ${err.message}` })
  }
})

// Health check
app.get('/api/health', (_, res) => res.json({ ok: true }))

const PORT = process.env.PORT || 3001
app.listen(PORT, () => {
  console.log(`ES Query Debugger server running on http://localhost:${PORT}`)
})