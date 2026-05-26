import Editor from '@monaco-editor/react'

export default function QueryEditor({ value, onChange }) {
  return (
    <div className="flex-1">
      <Editor
        height="100%"
        language="json"
        theme="vs-dark"
        value={value}
        onChange={onChange}
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          lineNumbers: 'on',
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          formatOnPaste: true,
        }}
      />
    </div>
  )
}