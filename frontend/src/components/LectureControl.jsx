import { useState } from 'react'
import { Play, Square, Mic, BookOpen } from 'lucide-react'
import { startLecture, stopLecture } from '../api'

export default function LectureControl({ currentLecture, setCurrentLecture, isRecording, setIsRecording }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const handleStart = async () => {
    if (!title.trim()) {
      alert('Please enter a lecture title')
      return
    }

    setIsLoading(true)
    try {
      const lecture = await startLecture({
        professor_id: 'prof_001',
        title: title.trim(),
        description: description.trim() || null
      })
      setCurrentLecture(lecture)
      setIsRecording(true)
      
      // Start Whisper recording via backend endpoint
      // In production, this would call a dedicated endpoint
      console.log('Lecture started:', lecture)
      
      // Clear form
      setTitle('')
      setDescription('')
    } catch (error) {
      console.error('Error starting lecture:', error)
      alert('Failed to start lecture')
    } finally {
      setIsLoading(false)
    }
  }

  const handleStop = async () => {
    if (!currentLecture) return

    setIsLoading(true)
    try {
      await stopLecture(currentLecture.id)
      setIsRecording(false)
      
      // Stop Whisper recording
      console.log('Lecture stopped')
      
      alert('Lecture ended successfully!')
    } catch (error) {
      console.error('Error stopping lecture:', error)
      alert('Failed to stop lecture')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm p-6">
      <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center">
        <BookOpen className="w-5 h-5 mr-2" />
        Lecture Control
      </h2>

      {!currentLecture ? (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Lecture Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Introduction to Machine Learning"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of today's lecture..."
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          <button
            onClick={handleStart}
            disabled={isLoading}
            className="w-full bg-primary-500 hover:bg-primary-600 text-white font-medium py-3 px-6 rounded-lg flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play className="w-5 h-5 mr-2" />
            Start Lecture
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-primary-50 border border-primary-200 rounded-lg p-4">
            <h3 className="font-semibold text-primary-900 mb-1">
              {currentLecture.title}
            </h3>
            {currentLecture.description && (
              <p className="text-sm text-primary-700">{currentLecture.description}</p>
            )}
            <div className="flex items-center mt-3 text-sm text-primary-600">
              <Mic className={`w-4 h-4 mr-2 ${isRecording ? 'animate-pulse' : ''}`} />
              {isRecording ? 'Recording in progress...' : 'Paused'}
            </div>
          </div>

          <button
            onClick={handleStop}
            disabled={isLoading}
            className="w-full bg-red-600 hover:bg-red-700 text-white font-medium py-3 px-6 rounded-lg flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Square className="w-5 h-5 mr-2" />
            End Lecture
          </button>
        </div>
      )}
    </div>
  )
}

