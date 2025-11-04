// Utility: Format string to Title Case, trim, and normalize spaces
function formatTitleCase(str) {
  if (!str) return '';
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase());
}
import React, { useState, useEffect } from 'react'

const STRANDS = ['ABM', 'STEM', 'HUMSS', 'GAS']

export default function NewClassModal({ open, onClose, onCreate, defaultStrand, teacherName }) {
  const [name, setName] = useState('')
  const [strand, setStrand] = useState(defaultStrand || STRANDS[0])
  const [sessions, setSessions] = useState([
    { id: Date.now(), day: 'Monday', startTime: '', endTime: '' },
  ])
  const [students, setStudents] = useState([])
  const [newFirstName, setNewFirstName] = useState('')
  const [newMiddleName, setNewMiddleName] = useState('')
  const [newLastName, setNewLastName] = useState('')
  const [newStudentId, setNewStudentId] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [editingStudentId, setEditingStudentId] = useState(null)

  // Update strand when defaultStrand prop changes
  useEffect(() => {
    if (defaultStrand) {
      setStrand(defaultStrand)
    }
  }, [defaultStrand])

  if (!open) return null

  function addSession() {
    setSessions(s => [...s, { id: Date.now() + Math.random(), day: 'Monday', startTime: '', endTime: '' }])
  }

  function removeSession(id) {
    setSessions(s => s.filter(x => x.id !== id))
  }

  function updateSession(id, field, value) {
    setSessions(s => s.map(x => (x.id === id ? { ...x, [field]: value } : x)))
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim()) return
    const normalizedSessions = sessions.map(s => ({
      id: s.id,
      day: s.day,
      // persist both for simple compatibility with older renderers
      startTime: s.startTime || '',
      endTime: s.endTime || '',
      time: s.time || (s.startTime && s.endTime ? `${s.startTime} to ${s.endTime}` : ''),
    }))
  const newClass = { id: Date.now().toString(), name: formatTitleCase(name.trim()), strand, teacher: formatTitleCase(teacherName) || 'Teacher', sessions: normalizedSessions, students: students.map(s => ({...s, name: formatTitleCase(s.name)})) }
    onCreate(newClass)
    // reset
    setName('')
    setStrand(STRANDS[0])
    setSessions([{ id: Date.now(), day: 'Monday', startTime: '', endTime: '' }])
    setStudents([])
    setNewStudentName('')
    setNewStudentId('')
    onClose()
  }

  function addStudentManual() {
    const first = newFirstName.trim()
    const middle = newMiddleName.trim()
    const last = newLastName.trim()
  const name = formatTitleCase([first, middle, last].filter(Boolean).join(' '))
    const id = (newStudentId || '').trim()
    const email = (newEmail || '').trim()
    if (!first || !last || !id || !email) return
    const st = { id, name, email }
    
    if (editingStudentId) {
      // Update existing student
      setStudents(s => s.map(student => 
        student.id === editingStudentId ? st : student
      ))
      setEditingStudentId(null)
    } else {
      // Add new student
      setStudents(s => [...s, st])
    }
    
    setNewFirstName('')
    setNewMiddleName('')
    setNewLastName('')
    setNewStudentId('')
    setNewEmail('')
  }

  function parseCsv(text) {
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0)
    if (lines.length === 0) return []
    const header = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''))
    const firstIdx = header.findIndex(h => /^(first|first\s*name)$/i.test(h))
    const middleIdx = header.findIndex(h => /^(middle|middle\s*name)$/i.test(h))
    const lastIdx = header.findIndex(h => /^(last|last\s*name)$/i.test(h))
    const idIdx = header.findIndex(h => /student\s*id|^id$/i.test(h))
    const mailIdx = header.findIndex(h => /student\s*mail|email/i.test(h))
    const result = []
    for (let i = 1; i < lines.length; i++) {
      const row = lines[i]
      const values = []
      let curr = ''
      let inQuotes = false
      for (let j = 0; j < row.length; j++) {
        const ch = row[j]
        if (ch === '"') {
          if (inQuotes && row[j + 1] === '"') { curr += '"'; j++; } else { inQuotes = !inQuotes }
        } else if (ch === ',' && !inQuotes) {
          values.push(curr); curr = ''
        } else { curr += ch }
      }
      values.push(curr)
      const first = firstIdx >= 0 ? (values[firstIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const middle = middleIdx >= 0 ? (values[middleIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const last = lastIdx >= 0 ? (values[lastIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const id = idIdx >= 0 ? (values[idIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const email = mailIdx >= 0 ? (values[mailIdx] || '').trim().replace(/^"|"$/g, '') : ''
      const name = [first, middle, last].filter(Boolean).join(' ')
      if (first && last && id && email) result.push({ id, name, email })
    }
    return result
  }

  async function importCsv(file) {
    if (!file) return
    const text = await file.text()
    const imported = parseCsv(text)
    if (imported.length === 0) return
    setStudents(prev => {
      const existing = new Set(prev.map(st => String(st.id)))
      const seen = new Set()
      const uniques = []
      for (const row of imported) {
        const id = String(row.id)
        if (existing.has(id) || seen.has(id)) continue
        seen.add(id)
        uniques.push(row)
      }
      return [...prev, ...uniques]
    })
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 md:p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose}></div>

      <form onSubmit={handleSubmit} className="relative z-50 w-full max-w-sm md:max-w-md cute-card rounded-3xl p-3 md:p-6 shadow-xl">
        <h3 className="text-xl font-semibold text-pink-700">Create Class</h3>

        <div className="mt-2 md:mt-4 space-y-1 md:space-y-3">
          <div className="flex flex-row md:flex-col gap-2 md:gap-0">
            <div className="flex-1">
              <label className="block text-sm text-pink-700">Class Name</label>
              <input value={name} onChange={e => setName(e.target.value)} className="w-full rounded-md p-2 md:p-3 bg-white/70" placeholder="e.g., Physics 101" />
            </div>
            <div className="flex-1">
              <label className="block text-sm text-pink-700">Select Strand</label>
              <select value={strand} onChange={e => setStrand(e.target.value)} className="w-full rounded-md p-2 md:p-3 bg-white/70">
                {STRANDS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm text-pink-700">Class Sessions</label>
              <button type="button" onClick={addSession} className="text-sm text-pink-600">+ Add session</button>
            </div>

            <div className="mt-2 space-y-2">
              {sessions.map(s => (
                <div key={s.id} className="flex gap-1 md:gap-2 items-center">
                  <select value={s.day} onChange={e => updateSession(s.id, 'day', e.target.value)} className="h-9 w-24 md:w-32 rounded-md p-1 md:p-2 bg-white/70 flex-shrink-0 text-xs md:text-sm">
                    <option>Monday</option>
                    <option>Tuesday</option>
                    <option>Wednesday</option>
                    <option>Thursday</option>
                    <option>Friday</option>
                    <option>Saturday</option>
                    <option>Sunday</option>
                  </select>
                  <input type="time" value={s.startTime || ''} onChange={e => updateSession(s.id, 'startTime', e.target.value)} className="h-9 w-20 md:w-28 rounded-md p-1 md:p-2 bg-white/70 flex-shrink-0 text-xs md:text-sm" />
                  <span className="text-pink-700 text-xs md:text-sm flex-shrink-0 h-9 flex items-center justify-center">to</span>
                  <input type="time" value={s.endTime || ''} onChange={e => updateSession(s.id, 'endTime', e.target.value)} className="h-9 w-20 md:w-28 rounded-md p-1 md:p-2 bg-white/70 flex-shrink-0 text-xs md:text-sm" />
                  <button type="button" onClick={() => removeSession(s.id)} className="text-red-500 flex-shrink-0 h-9 w-6 md:w-10 flex items-center -ml-1">×</button>
                </div>
              ))}
            </div>
          </div>

          {/* Students section */}
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <label className="text-sm text-pink-700">Students</label>
              <label className="text-sm text-pink-600 cursor-pointer">
                <input type="file" accept=".csv,text/csv" onChange={async e => { const f = e.target.files && e.target.files[0]; if (f) { await importCsv(f) }; e.target.value=''; }} className="hidden" />
                Import Students (.csv)
              </label>
            </div>

            <div className="mt-2 max-h-16 md:max-h-32 overflow-y-auto space-y-1 md:space-y-2">
              {students.map(s => (
                <div key={s.id} className="flex items-center justify-between">
                  <div className="text-sm text-pink-700">{s.name} <span className="text-xs text-pink-600">({s.id})</span></div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { 
                      setEditingStudentId(s.id);
                      setNewStudentId(s.id); 
                      setNewEmail(s.email || ''); 
                      const nameParts = (s.name||'').split(' ');
                      setNewFirstName(nameParts[0]||''); 
                      setNewLastName(nameParts[nameParts.length - 1]||''); 
                      setNewMiddleName(nameParts.slice(1, -1).join(' ')); 
                    }} className="px-2 py-1 rounded-md bg-pink-600 text-white text-xs font-bold hover:bg-pink-700 transition-colors" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}>Edit</button>
                    <button type="button" onClick={() => setStudents(prev => prev.filter(x => x.id !== s.id))} className="px-2 py-1 rounded-md bg-red-500 text-white text-xs">Remove</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-1 md:gap-2 mt-2">
              <label className="text-xs text-pink-700">Student Name</label>
              <input value={newFirstName} onChange={e => setNewFirstName(e.target.value)} className="w-full rounded-md p-2 bg-white/70" placeholder="First" />
              <div className="flex flex-col md:flex-row gap-1 md:gap-2">
                <input value={newMiddleName} onChange={e => setNewMiddleName(e.target.value)} className="w-full md:flex-1 rounded-md p-2 bg-white/70" placeholder="Middle" />
                <input value={newLastName} onChange={e => setNewLastName(e.target.value)} className="w-full md:flex-1 rounded-md p-2 bg-white/70" placeholder="Last" />
              </div>
              <div className="flex flex-col md:flex-row gap-1 md:gap-2 mt-2">
                <div className="w-full md:flex-1">
                  <label className="text-xs text-pink-700">Student ID</label>
                  <input value={newStudentId} onChange={e => setNewStudentId(e.target.value)} placeholder="Student ID" className="w-full rounded-md p-2 bg-white/70" />
                </div>
                <div className="w-full md:flex-1">
                  <label className="text-xs text-pink-700">Student Mail</label>
                  <input value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="Student Email" className="w-full rounded-md p-2 bg-white/70" />
                </div>
              </div>
            </div>
            <div className="mt-2">
              {editingStudentId ? (
                <div className="flex gap-2">
                  <button type="button" onClick={() => {
                    setEditingStudentId(null);
                    setNewFirstName('');
                    setNewMiddleName('');
                    setNewLastName('');
                    setNewStudentId('');
                    setNewEmail('');
                  }} className="px-3 py-2 rounded-md bg-gray-500 text-white">
                    Cancel
                  </button>
                  <button type="button" onClick={addStudentManual} className="flex-1 cute-btn">
                    Update Student
                  </button>
                </div>
              ) : (
                <button type="button" onClick={addStudentManual} className="w-full cute-btn">
                  Add Student
                </button>
              )}
              </div>
            </div>
          </div>

        <div className="mt-4 md:mt-6 flex flex-row justify-end gap-2 md:gap-3">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-md bg-white/60 flex-1">Cancel</button>
          <button type="submit" className="flex-1 cute-btn">Create</button>
        </div>
      </form>
    </div>
  )
}
