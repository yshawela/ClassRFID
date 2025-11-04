import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
// Local title-case helper
function formatTitleCase(str) {
  if (!str) return ''
  return String(str).trim().replace(/\s+/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
}

export default function TeacherProfile({ onCancel, onSave }) {
  const { user, updateUser } = useAuth()
  const [profile, setProfile] = useState({})
  const [draft, setDraft] = useState({
    name: '',
    email: '',
    phone: '',
    school: '',
    bio: ''
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const base = {
      name: user?.username || '',
      email: user?.email || '',
    }
    setDraft(prev => ({ ...base, ...profile }))
  }, [user, profile])

  const saveProfile = () => {
    setSaving(true)
    const clean = {
      ...draft,
      name: formatTitleCase(draft.name),
      school: formatTitleCase(draft.school),
      email: (draft.email || '').trim()
    }
    setProfile(clean)
    
    // Update user in AuthContext
    if (updateUser) {
      updateUser({
        ...user,
        username: clean.name,
        email: clean.email
      })
    }
    
    setSaving(false)
    
    // Navigate back to last active section
    if (onSave) {
      onSave()
    }
  }

  const cancelEdit = () => {
    const base = {
      name: user?.username || '',
      email: user?.email || '',
    }
    setDraft({ ...base, ...profile })
    // Navigate back to first strand
    if (onCancel) {
      onCancel()
    }
  }

  return (
    <div className="bg-white rounded-lg shadow p-6 max-w-3xl mx-auto">
      <h2 className="text-2xl font-bold text-pink-700 mb-1">Teacher Profile</h2>
      <p className="text-sm text-gray-500 mb-6">Manage your personal details for the classroom.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-pink-700 mb-1">Name</label>
          <input value={draft.name} onChange={e=>setDraft(d=>({ ...d, name: e.target.value }))} className="w-full px-3 py-2 border border-pink-200 rounded" placeholder="Your name" />
        </div>
        <div>
          <label className="block text-sm font-medium text-pink-700 mb-1">Email</label>
          <input value={draft.email} onChange={e=>setDraft(d=>({ ...d, email: e.target.value }))} className="w-full px-3 py-2 border border-pink-200 rounded" placeholder="Your email" />
        </div>
        <div>
          <label className="block text-sm font-medium text-pink-700 mb-1">Phone</label>
          <input value={draft.phone} onChange={e=>setDraft(d=>({ ...d, phone: e.target.value }))} className="w-full px-3 py-2 border border-pink-200 rounded" placeholder="Optional" />
        </div>
        <div>
          <label className="block text-sm font-medium text-pink-700 mb-1">School</label>
          <input value={draft.school} onChange={e=>setDraft(d=>({ ...d, school: e.target.value }))} className="w-full px-3 py-2 border border-pink-200 rounded" placeholder="Your school" />
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-pink-700 mb-1">Bio</label>
          <textarea value={draft.bio} onChange={e=>setDraft(d=>({ ...d, bio: e.target.value }))} rows={4} className="w-full px-3 py-2 border border-pink-200 rounded" placeholder="Short bio" />
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        <button onClick={saveProfile} disabled={saving} className="px-5 py-2 rounded bg-pink-600 text-white font-semibold disabled:opacity-40">{saving?'Saving…':'Save Profile'}</button>
        <button onClick={cancelEdit} className="px-5 py-2 rounded bg-gray-100 text-gray-700 font-semibold">Cancel</button>
      </div>
    </div>
  )
}


