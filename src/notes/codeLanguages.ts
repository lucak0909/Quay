// What students are likely to write, by the name they'd recognise. (Ids are highlight.js names.)
export const LANGUAGES: { id: string; label: string }[] = [
  { id: 'plaintext', label: 'Plain text' },
  { id: 'bash', label: 'Bash / Terminal' },
  { id: 'c', label: 'C' },
  { id: 'cpp', label: 'C++' },
  { id: 'csharp', label: 'C#' },
  { id: 'css', label: 'CSS' },
  { id: 'go', label: 'Go' },
  { id: 'haskell', label: 'Haskell' },
  { id: 'xml', label: 'HTML / XML' },
  { id: 'java', label: 'Java' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'json', label: 'JSON' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'latex', label: 'LaTeX' },
  { id: 'lua', label: 'Lua' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'matlab', label: 'MATLAB' },
  { id: 'php', label: 'PHP' },
  { id: 'python', label: 'Python' },
  { id: 'r', label: 'R' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'rust', label: 'Rust' },
  { id: 'scala', label: 'Scala' },
  { id: 'sql', label: 'SQL' },
  { id: 'swift', label: 'Swift' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'vbnet', label: 'Visual Basic' },
  { id: 'yaml', label: 'YAML' },
]

// Names people type after ``` that aren't highlight.js ids.
const ALIASES: Record<string, string> = { py: 'python', js: 'javascript', ts: 'typescript', html: 'xml', sh: 'bash', shell: 'bash', 'c++': 'cpp', 'c#': 'csharp', cs: 'csharp', text: 'plaintext', txt: 'plaintext', yml: 'yaml', rb: 'ruby', rs: 'rust', kt: 'kotlin', vb: 'vbnet', tex: 'latex', m: 'matlab' }

export function normaliseLanguage(language: string | null | undefined): string | null {
  if (!language) return null
  const id = language.toLowerCase()
  return ALIASES[id] ?? id
}
