import { useState, useEffect } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import { submitStudentQuestion } from '../api'

export default function StudentQuestionForm({ lectureId, onQuestionSubmitted, isDemoMode = false, defaultStudentName = '' }) {
  const [studentName, setStudentName] = useState(defaultStudentName)
  const [questionText, setQuestionText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [message, setMessage] = useState(null)

  // 데모 모드일 때 기본 학생 이름 설정
  useEffect(() => {
    if (isDemoMode && defaultStudentName) {
      setStudentName(defaultStudentName)
    }
  }, [isDemoMode, defaultStudentName])

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!studentName.trim() || !questionText.trim()) {
      setMessage({ type: 'error', text: '모든 필드를 입력해주세요.' })
      return
    }

    setIsSubmitting(true)
    setMessage(null)

    try {
      if (isDemoMode) {
        // 데모 모드: 실제 API 호출 없이 시뮬레이션
        await new Promise(resolve => setTimeout(resolve, 500)) // 로딩 시뮬레이션
        
        setMessage({ 
          type: 'success', 
          text: '질문이 제출되었습니다! (데모 모드)' 
        })
        
        // Notify parent component with actual question text
        if (onQuestionSubmitted) {
          onQuestionSubmitted(studentName.trim(), questionText.trim())
        }
        
        // Clear form
        setQuestionText('')
        
        // Auto-clear success message after 3 seconds
        setTimeout(() => setMessage(null), 3000)
      } else {
        // 실제 모드: API 호출
        const result = await submitStudentQuestion(lectureId, studentName.trim(), questionText.trim())
        
        setMessage({ 
          type: 'success', 
          text: '질문이 제출되었습니다! 곧 답변을 받으실 수 있습니다.' 
        })
        
        // Notify parent component
        if (onQuestionSubmitted) {
          onQuestionSubmitted(studentName.trim())
        }
        
        // Clear form
        setQuestionText('')
        
        // Auto-clear success message after 3 seconds
        setTimeout(() => setMessage(null), 3000)
        
        console.log('Question submitted:', result)
      }
    } catch (error) {
      console.error('Error submitting question:', error)
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.detail || '질문 제출에 실패했습니다. 다시 시도해주세요.' 
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-sm p-6">
      <div className="flex items-center mb-4">
        <MessageCircle className="w-6 h-6 mr-2 text-primary-600" />
        <h2 className="text-2xl font-semibold text-gray-900">
          Ask a Question
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Your Name
          </label>
          <input
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="이름을 입력하세요"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            disabled={isSubmitting || (isDemoMode && defaultStudentName)}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Your Question
          </label>
          <textarea
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="질문을 입력하세요"
            rows={4}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            disabled={isSubmitting}
          />
        </div>

        {message && (
          <div className={`p-3 rounded-lg ${
            message.type === 'success' 
              ? 'bg-green-100 text-green-800' 
              : 'bg-red-100 text-red-800'
          }`}>
            {message.text}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center font-medium transition-colors"
        >
          {isSubmitting ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
              Submitting...
            </>
          ) : (
            <>
              <Send className="w-4 h-4 mr-2" />
              Submit Question
            </>
          )}
        </button>
      </form>

      <div className="mt-4 text-sm text-gray-600">
        <p>💡 {isDemoMode ? '데모 모드: 질문이 시뮬레이션됩니다.' : '질문은 AI에 의해 검토되고 필요시 교수자에게 전달됩니다.'}</p>
      </div>
    </div>
  )
}

