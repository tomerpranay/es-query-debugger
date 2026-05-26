export function parseQuery(node, depth = 0, parentContext = 'query') {
  if (!node || typeof node !== 'object') return null

  const results = []

  // Bool query
  if (node.bool !== undefined) {
    const boolNode = {
      type: 'bool',
      depth,
      children: [],
      context: parentContext
    }

    const clauses = ['must', 'should', 'must_not', 'filter']
    for (const clause of clauses) {
      if (node.bool[clause]) {
        const items = Array.isArray(node.bool[clause])
          ? node.bool[clause]
          : [node.bool[clause]]

        for (const item of items) {
          const child = parseQuery(item, depth + 1, clause)
          if (child) boolNode.children.push(...(Array.isArray(child) ? child : [child]))
        }
      }
    }

    // Flag deeply nested bools
    if (depth > 2) {
      boolNode.warning = 'DEEP_NESTING'
    }

    results.push(boolNode)
  }

  // Match query
  else if (node.match !== undefined) {
    const field = Object.keys(node.match)[0]
    const value = node.match[field]
    results.push({
      type: 'match',
      field,
      value: typeof value === 'object' ? value.query : value,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Match phrase
  else if (node.match_phrase !== undefined) {
    const field = Object.keys(node.match_phrase)[0]
    results.push({
      type: 'match_phrase',
      field,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Term query
  else if (node.term !== undefined) {
    const field = Object.keys(node.term)[0]
    results.push({
      type: 'term',
      field,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Terms query
  else if (node.terms !== undefined) {
    const field = Object.keys(node.terms)[0]
    results.push({
      type: 'terms',
      field,
      count: node.terms[field]?.length,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Range query
  else if (node.range !== undefined) {
    const field = Object.keys(node.range)[0]
    results.push({
      type: 'range',
      field,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Wildcard query
  else if (node.wildcard !== undefined) {
    const field = Object.keys(node.wildcard)[0]
    const value = node.wildcard[field]
    const pattern = typeof value === 'object' ? value.value : value
    results.push({
      type: 'wildcard',
      field,
      value: pattern,
      leadingWildcard: pattern?.startsWith('*') || pattern?.startsWith('?'),
      depth,
      context: parentContext,
      children: []
    })
  }

  // Prefix query
  else if (node.prefix !== undefined) {
    const field = Object.keys(node.prefix)[0]
    results.push({
      type: 'prefix',
      field,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Query string
  else if (node.query_string !== undefined) {
    results.push({
      type: 'query_string',
      fields: node.query_string.fields || [],
      query: node.query_string.query,
      hasFields: !!(node.query_string.fields?.length),
      depth,
      context: parentContext,
      children: []
    })
  }

  // Multi match
  else if (node.multi_match !== undefined) {
    results.push({
      type: 'multi_match',
      fields: node.multi_match.fields || [],
      matchType: node.multi_match.type || 'best_fields',
      depth,
      context: parentContext,
      children: []
    })
  }

  // Nested query
  else if (node.nested !== undefined) {
    const child = parseQuery(node.nested.query, depth + 1, 'nested')
    results.push({
      type: 'nested',
      path: node.nested.path,
      depth,
      context: parentContext,
      children: child ? (Array.isArray(child) ? child : [child]) : []
    })
  }

  // Exists query
  else if (node.exists !== undefined) {
    results.push({
      type: 'exists',
      field: node.exists.field,
      depth,
      context: parentContext,
      children: []
    })
  }

  // Fallback for unknown node types
  else {
    const type = Object.keys(node)[0]
    results.push({
      type: type || 'unknown',
      depth,
      context: parentContext,
      children: []
    })
  }

  return results.length === 1 ? results[0] : results
}

export function parseAggs(aggsObj, depth = 1) {
  if (!aggsObj || typeof aggsObj !== 'object') return []

  const results = []
  for (const [name, aggDef] of Object.entries(aggsObj)) {
    if (!aggDef || typeof aggDef !== 'object') continue

    // Find the aggregation type key (e.g. 'terms', 'avg', 'cardinality', etc., excluding 'aggs'/'aggregations')
    const aggTypes = Object.keys(aggDef).filter(k => k !== 'aggs' && k !== 'aggregations')
    const aggType = aggTypes[0] || 'unknown_agg'
    const aggValue = aggDef[aggType] || {}

    const node = {
      type: 'aggregation',
      aggName: name,
      aggType,
      field: aggValue.field || null,
      depth,
      context: 'aggregation',
      children: []
    }

    // Process nested aggs if any
    const nestedAggs = aggDef.aggs || aggDef.aggregations
    if (nestedAggs) {
      const children = parseAggs(nestedAggs, depth + 1)
      if (children) {
        node.children.push(...(Array.isArray(children) ? children : [children]))
      }
    }

    // Capture metadata for specific agg types to use in rules
    if (aggType === 'terms') {
      node.size = aggValue.size
    } else if (aggType === 'cardinality') {
      node.precision_threshold = aggValue.precision_threshold
    }

    if (aggValue.script || aggDef.script) {
      node.hasScript = true
    }
    if (aggType === 'scripted_metric') {
      node.hasScript = true
    }

    results.push(node)
  }

  return results
}

export function parseSort(sortObj, depth = 1) {
  if (!sortObj) return []

  const results = []
  const items = Array.isArray(sortObj) ? sortObj : [sortObj]

  for (const item of items) {
    if (typeof item === 'string') {
      results.push({
        type: 'sort',
        field: item,
        depth,
        context: 'sort',
        children: []
      })
    } else if (item && typeof item === 'object') {
      const field = Object.keys(item)[0]
      if (!field) continue
      const sortDef = item[field] || {}
      
      const node = {
        type: 'sort',
        field,
        order: typeof sortDef === 'string' ? sortDef : sortDef.order || 'asc',
        unmapped_type: sortDef.unmapped_type,
        missing: sortDef.missing,
        nested: sortDef.nested,
        depth,
        context: 'sort',
        children: []
      }

      if (field === '_script' || sortDef.script) {
        node.hasScript = true
      }

      results.push(node)
    }
  }

  return results
}