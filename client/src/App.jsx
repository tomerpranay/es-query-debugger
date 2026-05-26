import { useState } from 'react'
import QueryEditor from './components/QueryEditor'
import QueryTree from './components/QueryTree'
import WarningsPanel from './components/WarningsPanel'
import axios from 'axios'

const DEFAULT_QUERY = JSON.stringify({
  query: {
    bool: {
      must: [
        { wildcard: { title: { value: "*rental*" } } },
        { query_string: { query: "car OR bike" } }
      ],
      filter: [
        { match: { city: "delhi" } },
        { range: { price: { gte: 1000, lte: 5000 } } }
      ]
    }
  },
  aggs: {
    popular_categories: {
      terms: {
        field: "category",
        size: 2000
      },
      aggs: {
        avg_price: {
          avg: {
            field: "price"
          }
        }
      }
    }
  },
  sort: [
    {
      price: {
        order: "asc"
      }
    },
    {
      _script: {
        type: "number",
        script: {
          source: "doc['price'].value * params.factor",
          params: {
            factor: 1.1
          }
        },
        order: "asc"
      }
    }
  ]
}, null, 2)

export default function App() {
  const [query, setQuery] = useState(DEFAULT_QUERY)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function analyze() {
    setLoading(true)
    setError(null)
    try {
      const parsed = JSON.parse(query)
      const { data } = await axios.post('http://localhost:3001/api/analyze', { query: parsed })
      setResult(data)
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid JSON or server error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">⚡ ES Query Debugger</h1>
          <p className="text-sm text-gray-400">Paste your Elasticsearch query and find problems instantly</p>
        </div>
        {result && (
          <div className={`text-2xl font-bold ${
            result.scoreColor === 'green' ? 'text-green-400' :
            result.scoreColor === 'blue' ? 'text-blue-400' :
            result.scoreColor === 'yellow' ? 'text-yellow-400' : 'text-red-400'
          }`}>
            {result.score}/100
            <span className="text-sm font-normal text-gray-400 ml-2">{result.scoreLabel}</span>
          </div>
        )}
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Left: Editor */}
        <div className="w-1/2 flex flex-col border-r border-gray-800">
          <div className="px-4 py-2 border-b border-gray-800 flex items-center justify-between">
            <span className="text-sm text-gray-400 font-mono">query.json</span>
            <button
              onClick={analyze}
              disabled={loading}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 
                         text-white text-sm font-medium rounded transition-colors"
            >
              {loading ? 'Analyzing...' : 'Analyze →'}
            </button>
          </div>
          <QueryEditor value={query} onChange={setQuery} />
          {error && (
            <div className="px-4 py-2 bg-red-900/40 border-t border-red-800 text-red-300 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Right: Results */}
        <div className="w-1/2 flex flex-col overflow-hidden">
          {!result ? (
            <div className="flex-1 flex items-center justify-center text-gray-600">
              <div className="text-center">
                <div className="text-4xl mb-3">🔍</div>
                <p>Paste a query and click Analyze</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full overflow-hidden">
              <WarningsPanel warnings={result.warnings} />
              <QueryTree tree={result.tree} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}