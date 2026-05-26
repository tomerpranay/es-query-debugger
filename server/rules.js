export function runRules(tree, rawQuery) {
  const warnings = []
  walkTree(tree, (node) => {
    for (const rule of RULES) {
      const result = rule.check(node, rawQuery)
      if (result) warnings.push(result)
    }
  })
  return warnings
}

function walkTree(node, visitor) {
  if (!node) return
  visitor(node)
  if (node.children?.length) {
    for (const child of node.children) walkTree(child, visitor)
  }
}

const RULES = [
  {
    id: 'LEADING_WILDCARD',
    severity: 'high',
    check(node) {
      if (node.type === 'wildcard' && node.leadingWildcard) {
        return {
          rule: 'LEADING_WILDCARD',
          severity: 'high',
          field: node.field,
          message: `Wildcard on '${node.field}' starts with * or ?, forcing a full index scan`,
          fix: 'Use an edge_ngram tokenizer at index time, or an ngram analyzer for substring matching'
        }
      }
    }
  },
  {
    id: 'QUERY_STRING_NO_FIELDS',
    severity: 'high',
    check(node) {
      if (node.type === 'query_string' && !node.hasFields) {
        return {
          rule: 'QUERY_STRING_NO_FIELDS',
          severity: 'high',
          message: 'query_string without explicit fields searches all fields — extremely expensive',
          fix: 'Add a fields: ["title", "description"] array to limit the search scope'
        }
      }
    }
  },
  {
    id: 'DEEP_NESTING',
    severity: 'medium',
    check(node) {
      if (node.type === 'bool' && node.warning === 'DEEP_NESTING') {
        return {
          rule: 'DEEP_NESTING',
          severity: 'medium',
          message: 'Bool query nested more than 3 levels deep — increases scoring complexity',
          fix: 'Flatten the query structure where possible, use filter context for non-scoring clauses'
        }
      }
    }
  },
  {
    id: 'SCORING_IN_FILTER_CONTEXT',
    severity: 'medium',
    check(node) {
      if (['match', 'match_phrase', 'multi_match'].includes(node.type) && node.context === 'filter') {
        return {
          rule: 'SCORING_IN_FILTER_CONTEXT',
          severity: 'medium',
          field: node.field,
          message: `'${node.type}' on '${node.field}' is inside filter context — scoring is computed but ignored`,
          fix: 'Use term/terms in filter context for exact matches, or move to must for scored matching'
        }
      }
    }
  },
  {
    id: 'FILTER_IN_QUERY_CONTEXT',
    severity: 'medium',
    check(node) {
      if (['term', 'terms', 'range', 'exists'].includes(node.type) && node.context === 'must') {
        return {
          rule: 'FILTER_IN_QUERY_CONTEXT',
          severity: 'low',
          field: node.field,
          message: `'${node.type}' on '${node.field}' is in must context but doesn't need scoring`,
          fix: 'Move to filter context to enable caching and skip unnecessary score computation'
        }
      }
    }
  },
  {
    id: 'WILDCARD_ON_TEXT_FIELD',
    severity: 'medium',
    check(node) {
      if (node.type === 'wildcard') {
        return {
          rule: 'WILDCARD_ON_TEXT_FIELD',
          severity: 'medium',
          field: node.field,
          message: `Wildcard queries are slow by nature — avoid on high-cardinality fields like '${node.field}'`,
          fix: 'Consider match with analyzer, or use search-as-you-type field type for autocomplete'
        }
      }
    }
  },
  {
    id: 'PREFIX_WITHOUT_INDEX',
    severity: 'low',
    check(node) {
      if (node.type === 'prefix') {
        return {
          rule: 'PREFIX_WITHOUT_INDEX',
          severity: 'low',
          field: node.field,
          message: `Prefix query on '${node.field}' may be slow without index_prefixes configured`,
          fix: 'Enable index_prefixes in your mapping to cache prefix lookups automatically'
        }
      }
    }
  },
  {
    id: 'LARGE_TERMS_QUERY',
    severity: 'medium',
    check(node) {
      if (node.type === 'terms' && node.count > 100) {
        return {
          rule: 'LARGE_TERMS_QUERY',
          severity: 'medium',
          field: node.field,
          message: `terms query on '${node.field}' has ${node.count} values — large terms queries are memory intensive`,
          fix: 'Consider using a separate index lookup or splitting into batched queries'
        }
      }
    }
  },
  {
    id: 'NESTED_WITHOUT_PATH',
    severity: 'high',
    check(node) {
      if (node.type === 'nested' && !node.path) {
        return {
          rule: 'NESTED_WITHOUT_PATH',
          severity: 'high',
          message: 'nested query missing path field',
          fix: 'Always specify the path parameter matching your nested field mapping'
        }
      }
    }
  },
  {
    id: 'MULTI_MATCH_MANY_FIELDS',
    severity: 'low',
    check(node) {
      if (node.type === 'multi_match' && node.fields?.length > 10) {
        return {
          rule: 'MULTI_MATCH_MANY_FIELDS',
          severity: 'low',
          message: `multi_match across ${node.fields.length} fields — consider copy_to in mapping`,
          fix: 'Use copy_to in your index mapping to combine fields into a single search field'
        }
      }
    }
  },
  {
    id: 'SHOULD_WITHOUT_MINIMUM',
    severity: 'low',
    check(node, rawQuery) {
      const q = rawQuery?.query || rawQuery
      if (
        node.type === 'bool' &&
        node.children?.some(c => c.context === 'should') &&
        !q?.bool?.minimum_should_match
      ) {
        return {
          rule: 'SHOULD_WITHOUT_MINIMUM',
          severity: 'low',
          message: 'bool query has should clauses but no minimum_should_match — all should clauses are optional',
          fix: 'Add minimum_should_match: 1 if at least one should clause must match'
        }
      }
    }
  },
  {
    id: 'MATCH_ALL_IN_MUST',
    severity: 'low',
    check(node, rawQuery) {
      if (node.type === 'bool') {
        const hasMustMatchAll = node.children?.some(
          c => c.context === 'must' && c.type === 'match_all'
        )
        if (hasMustMatchAll) {
          return {
            rule: 'MATCH_ALL_IN_MUST',
            severity: 'low',
            message: 'match_all inside must is redundant — it adds no filtering value',
            fix: 'Remove match_all from must; use it only at the top level when fetching all docs'
          }
        }
      }
    }
  },
  {
    id: 'DEEP_NESTING_AGGS',
    severity: 'medium',
    check(node) {
      if (node.type === 'aggregation' && node.depth > 3) {
        return {
          rule: 'DEEP_NESTING_AGGS',
          severity: 'medium',
          field: node.field,
          message: `Aggregation '${node.aggName}' of type '${node.aggType}' is nested ${node.depth} levels deep — potential combinatorial explosion`,
          fix: 'Flatten the aggregation structure where possible, or use composite aggregations with pagination'
        }
      }
    }
  },
  {
    id: 'TERMS_AGG_HIGH_SIZE',
    severity: 'medium',
    check(node) {
      if (node.type === 'aggregation' && node.aggType === 'terms' && node.size > 1000) {
        return {
          rule: 'TERMS_AGG_HIGH_SIZE',
          severity: 'medium',
          field: node.field,
          message: `Terms aggregation '${node.aggName}' has a very large size (${node.size}) — highly memory intensive`,
          fix: 'Reduce the size parameter or use a composite aggregation to paginate through the terms'
        }
      }
    }
  },
  {
    id: 'TEXT_FIELD_AGGREGATION',
    severity: 'high',
    check(node) {
      if (node.type === 'aggregation' && node.aggType === 'terms' && node.field) {
        const fieldName = node.field.toLowerCase()
        const isLikelyText = !fieldName.includes('.') && 
          (fieldName.includes('text') || fieldName.includes('desc') || fieldName.includes('message') || fieldName.includes('title') || fieldName.includes('content') || fieldName.includes('body') || fieldName.includes('comment'))
        
        if (isLikelyText) {
          return {
            rule: 'TEXT_FIELD_AGGREGATION',
            severity: 'high',
            field: node.field,
            message: `Aggregating on full-text field '${node.field}' directly can cause high heap usage or query failure`,
            fix: `Use a keyword sub-field (e.g. '${node.field}.keyword') or ensure fielddata is enabled`
          }
        }
      }
    }
  },
  {
    id: 'SCRIPT_AGGREGATION',
    severity: 'medium',
    check(node) {
      if (node.type === 'aggregation' && node.hasScript) {
        return {
          rule: 'SCRIPT_AGGREGATION',
          severity: 'medium',
          field: node.field,
          message: `Aggregation '${node.aggName}' uses an inline script — slow performance as it runs for every document`,
          fix: 'Pre-compute and index the value at ingestion time to a separate field'
        }
      }
    }
  },
  {
    id: 'CARDINALITY_PRECISION_THRESHOLD',
    severity: 'low',
    check(node) {
      if (node.type === 'aggregation' && node.aggType === 'cardinality' && node.precision_threshold > 40000) {
        return {
          rule: 'CARDINALITY_PRECISION_THRESHOLD',
          severity: 'low',
          field: node.field,
          message: `Cardinality aggregation '${node.aggName}' has a very high precision_threshold (${node.precision_threshold}) — uses excessive memory`,
          fix: 'Reduce precision_threshold (default is 3000, max is 40000) or accept slightly less precise counts'
        }
      }
    }
  },
  {
    id: 'SCRIPT_SORT',
    severity: 'high',
    check(node) {
      if (node.type === 'sort' && node.hasScript) {
        return {
          rule: 'SCRIPT_SORT',
          severity: 'high',
          message: 'Sorting using custom inline scripts is slow and prevents index-sorting optimization',
          fix: 'Pre-calculate the sorting value at index-time and store it in a dedicated field'
        }
      }
    }
  },
  {
    id: 'MISSING_UNMAPPED_TYPE',
    severity: 'low',
    check(node) {
      if (node.type === 'sort' && 
          !['_score', '_id', '_doc'].includes(node.field) && 
          !node.unmapped_type && 
          node.missing === undefined) {
        return {
          rule: 'MISSING_UNMAPPED_TYPE',
          severity: 'low',
          field: node.field,
          message: `Sorting on '${node.field}' without unmapped_type or missing value can cause query failures if the field is missing from any indices`,
          fix: `Add "unmapped_type": "keyword" (or matching type) to ignore missing field errors`
        }
      }
    }
  },
  {
    id: 'NESTED_SORT_WITHOUT_PATH',
    severity: 'high',
    check(node) {
      if (node.type === 'sort' && node.nested && !node.nested.path) {
        return {
          rule: 'NESTED_SORT_WITHOUT_PATH',
          severity: 'high',
          field: node.field,
          message: `Nested sorting on '${node.field}' is missing the 'path' parameter inside 'nested' definition`,
          fix: "Provide 'nested.path' matching the nested object mapping"
        }
      }
    }
  },
  {
    id: 'SIZE_ZERO_WITH_HITS',
    severity: 'low',
    check(node, rawQuery) {
      if (node.type === 'request' && rawQuery) {
        const hasAggs = node.children?.some(c => c.type === 'aggs_root')
        const sizeExplicit = rawQuery.size !== undefined
        const sizeIsZero = rawQuery.size === 0
        if (hasAggs && (!sizeExplicit || !sizeIsZero)) {
          return {
            rule: 'SIZE_ZERO_WITH_HITS',
            severity: 'low',
            message: 'Query runs aggregations but size is not set to 0 — both search hits and aggs will be computed',
            fix: 'Set size: 0 if you only need the aggregation results to avoid unnecessary document fetching overhead'
          }
        }
      }
    }
  },
  {
    id: 'TRACK_TOTAL_HITS_TRUE',
    severity: 'low',
    check(node, rawQuery) {
      if (node.type === 'request' && rawQuery?.track_total_hits === true) {
        return {
          rule: 'TRACK_TOTAL_HITS_TRUE',
          severity: 'low',
          message: 'track_total_hits: true forces Elasticsearch to visit all matching documents, disabling early termination',
          fix: 'Omit track_total_hits, set it to a numeric limit (e.g. 10000), or set to false if exact counts are not needed'
        }
      }
    }
  }
]