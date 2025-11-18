import { useState } from 'react'
import LectureControl from './components/LectureControl'
import TranscriptionView from './components/TranscriptionView'
import QuestionFeed from './components/QuestionFeed'
import WhisperRecorder from './components/WhisperRecorder'

function App() {
  const [currentLecture, setCurrentLecture] = useState(null)
  const [isRecording, setIsRecording] = useState(false)

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-bold text-gray-900">
            Interactive Education System
          </h1>
          <p className="text-sm text-gray-600 mt-1">Professor Dashboard - Powered by OpenAI Realtime API</p>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        {/* Lecture Control */}
        <div className="mb-6">
          <LectureControl
            currentLecture={currentLecture}
            setCurrentLecture={setCurrentLecture}
            isRecording={isRecording}
            setIsRecording={setIsRecording}
          />
        </div>

        {/* Dashboard Grid */}
        {currentLecture && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Column - Transcription */}
            <div className="lg:col-span-1">
              <TranscriptionView
                lectureId={currentLecture.id}
                isRecording={isRecording}
              />
            </div>

            {/* Right Column - Questions */}
            <div className="lg:col-span-1">
              <QuestionFeed lectureId={currentLecture.id} />
            </div>
          </div>
        )}

        {/* Empty State */}
        {!currentLecture && (
          <div className="text-center py-12">
            <div className="inline-block p-4 bg-blue-50 rounded-full mb-4">
              <svg
                className="w-12 h-12 text-blue-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No Active Lecture
            </h3>
            <p className="text-gray-600">
              Start a new lecture to begin transcription and Q&amp;A
            </p>
          </div>
        )}
      </main>

      {/* WhisperRecorder - uses use-whisper library */}
      <WhisperRecorder
        lectureId={currentLecture?.id}
        isRecording={isRecording}
        onRecordingChange={setIsRecording}
      />
    </div>
  )
}

export default App

