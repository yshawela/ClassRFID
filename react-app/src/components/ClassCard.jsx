import React from 'react'
import { useClassData } from '../contexts/ClassDataContext'
// Local title-case utility
function formatTitleCase(str) {
  if (!str) return ''
  return String(str).trim().replace(/\s+/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
}

export default function ClassCard({ cls, onSelect, onDeleteClass }) {
  const { activeSessions } = useClassData()
  function formatTime24To12(value) {
    if (!value) return ''
    const [hStr, mStr] = value.split(':')
    if (hStr === undefined || mStr === undefined) return value
    let hour = parseInt(hStr, 10)
    const minute = mStr
    if (Number.isNaN(hour)) return value
    const ampm = hour >= 12 ? 'PM' : 'AM'
    hour = hour % 12
    if (hour === 0) hour = 12
    return `${hour}:${minute} ${ampm}`
  }

  function renderSessionTime(s) {
    if (s.startTime && s.endTime) {
      return `${formatTime24To12(s.startTime)} to ${formatTime24To12(s.endTime)}`
    }
    if (s.time) {
      const parts = s.time.split('-').map(t => t.trim())
      if (parts.length === 2) {
        return `${formatTime24To12(parts[0])} - ${formatTime24To12(parts[1])}`
      }
      return s.time
    }
    return ''
  }
  return (
    <div onClick={() => onSelect && onSelect(cls)} className="p-6 rounded-2xl bg-white shadow-sm border border-gray-100 cursor-pointer transition-all hover:shadow-md hover:border-pink-200">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="text-lg font-semibold text-gray-800">{formatTitleCase(cls.name)}</h3>
            {(activeSessions?.[cls.id]) && (
              <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">
                Active
              </span>
            )}
          </div>
          <p className="text-sm text-gray-600 mb-3">Strand: {cls.strand} • {cls.students ? cls.students.length : 0} students</p>
          <div className="flex flex-wrap gap-2">
            {cls.sessions && cls.sessions.map((s, i) => (
              <span key={i} className="px-3 py-1 text-sm bg-pink-100 text-pink-700 rounded-full">
                {s.day} — {renderSessionTime(s)}
              </span>
            ))}
          </div>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); if (window.confirm(`Delete class \"${formatTitleCase(cls.name)}\"?`)) { onDeleteClass && onDeleteClass(cls) } }}
          className="px-3 py-1.5 text-sm font-medium bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition-colors"
          aria-label="Delete class"
        >
          Delete
        </button>
      </div>
    </div>
  )
}
