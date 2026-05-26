import ReactFlow, { Background, Controls } from "reactflow";
import "reactflow/dist/style.css";
import { useMemo } from "react";

const TYPE_COLORS = {
  bool: "#3b82f6",
  match: "#22c55e",
  match_phrase: "#22c55e",
  term: "#22c55e",
  terms: "#22c55e",
  range: "#22c55e",
  wildcard: "#ef4444",
  prefix: "#f59e0b",
  query_string: "#ef4444",
  multi_match: "#a855f7",
  nested: "#06b6d4",
  exists: "#22c55e",
  unknown: "#6b7280",
  request: "#6366f1",
  query_root: "#3b82f6",
  aggs_root: "#14b8a6",
  sort_root: "#ec4899",
  aggregation: "#0d9488",
  sort: "#db2777"
};

const CONTEXT_LABELS = {
  must: "MUST",
  should: "SHOULD",
  must_not: "MUST NOT",
  filter: "FILTER",
  query: "",
  nested: "NESTED",
  aggregation: "AGG",
  sort: "SORT"
};

function buildNodesAndEdges(
  node,
  parentId = null,
  position = { x: 0, y: 0 },
  counter = { n: 0 },
) {
  if (!node) return { nodes: [], edges: [] };

  const id = `node-${counter.n++}`;
  const color = node.warning ? "#f59e0b" : TYPE_COLORS[node.type] || "#6b7280";

  let labelContent;
  if (node.type === 'aggregation') {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-[9px] font-bold text-teal-300">agg: {node.aggType}</div>
        <div className="text-xs font-semibold text-white truncate max-w-[120px]">{node.aggName}</div>
        {node.field && <div className="text-[9px] opacity-75 font-mono mt-0.5 truncate max-w-[120px]">{node.field}</div>}
      </div>
    );
  } else if (node.type === 'sort') {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-[9px] font-bold text-pink-300">sort: {node.order || 'asc'}</div>
        <div className="text-xs font-semibold text-white font-mono truncate max-w-[120px]">{node.field}</div>
      </div>
    );
  } else if (node.type === 'request') {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-xs font-bold text-indigo-300">Search Request</div>
        <div className="text-[10px] opacity-50">ES Body</div>
      </div>
    );
  } else if (node.type === 'query_root') {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-xs font-bold text-blue-300">Query</div>
      </div>
    );
  } else if (node.type === 'aggs_root') {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-xs font-bold text-teal-300">Aggregations</div>
      </div>
    );
  } else if (node.type === 'sort_root') {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-xs font-bold text-pink-300">Sort</div>
      </div>
    );
  } else {
    labelContent = (
      <div className="text-center px-2 py-1">
        <div className="font-mono text-xs font-bold">{node.type}</div>
        {node.field && (
          <div className="text-xs opacity-75">{node.field}</div>
        )}
        {node.context && CONTEXT_LABELS[node.context] && (
          <div className="text-xs mt-0.5 opacity-50">
            {CONTEXT_LABELS[node.context]}
          </div>
        )}
      </div>
    );
  }

  const nodes = [
    {
      id,
      position,
      data: {
        label: labelContent,
      },
      style: {
        background: color + "22",
        border: `2px solid ${color}`,
        borderRadius: 8,
        color: "#f1f5f9",
        fontSize: 12,
        minWidth: 110,
      },
    },
  ];

  const edges = [];
  if (parentId) {
    edges.push({
      id: `edge-${parentId}-${id}`,
      source: parentId,
      target: id,
      style: { stroke: "#475569" },
      animated: node.warning != null,
    });
  }

  const children = node.children || [];
  const spread = node.type === 'request' ? 280 : node.type === 'query_root' || node.type === 'aggs_root' ? 180 : 160;
  const startX = position.x - ((children.length - 1) * spread) / 2;

  children.forEach((child, i) => {
    const childPos = { x: startX + i * spread, y: position.y + 120 };
    const { nodes: cn, edges: ce } = buildNodesAndEdges(
      child,
      id,
      childPos,
      counter,
    );
    nodes.push(...cn);
    edges.push(...ce);
  });

  return { nodes, edges };
}

export default function QueryTree({ tree }) {
  const { nodes, edges } = useMemo(() => {
    if (!tree) return { nodes: [], edges: [] };
    return buildNodesAndEdges(tree, null, { x: 300, y: 50 });
  }, [tree]);

  return (
    <div className="flex-1 bg-gray-900">
      <div className="px-4 py-2 border-b border-gray-800 text-xs text-gray-400">
        Query Tree — <span className="text-red-400">red/orange = problem</span>,{" "}
        <span className="text-green-400">green = efficient</span>
      </div>
      <div style={{ height: "calc(100% - 33px)" }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          fitView
          fitViewOptions={{ padding: 0.3 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
        >
          <Background color="#1e293b" gap={20} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}
