import { useState, useEffect, useRef } from 'react'
import { Mic, MicOff } from 'lucide-react'

export default function AudioRecorder({ lectureId, isRecording, onRecordingChange }) {
  const [isCapturing, setIsCapturing] = useState(false)
  const [error, setError] = useState(null)
  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])

  useEffect(() => {
    if (isRecording && lectureId) {
      startRecording()
    } else {
      stopRecording()
    }

    return () => {
      stopRecording()
    }
  }, [isRecording, lectureId])

  const startRecording = async () => {
    try {
      console.log('🎤 Requesting microphone access...')
      
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000
        }
      })

      streamRef.current = stream
      
      // Create MediaRecorder with webm format
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      })
      
      mediaRecorderRef.current = mediaRecorder
      chunksRef.current = []
      
      console.log('🎤 Using audio format: audio/webm')

      // Handle data available - send each chunk immediately
      mediaRecorder.ondataavailable = async (event) => {
        if (event.data.size > 0) {
          console.log(`📦 Audio chunk captured: ${event.data.size} bytes`)
          
          // Send chunk to backend immediately
          try {
            const response = await fetch(`/api/lectures/${lectureId}/audio-raw`, {
              method: 'POST',
              headers: {
                'Content-Type': 'audio/webm'
              },
              body: event.data
            })
            
            if (response.ok) {
              console.log('✅ Audio chunk sent to backend')
            } else {
              console.error('❌ Failed to send audio chunk:', response.statusText)
            }
          } catch (error) {
            console.error('❌ Error sending audio chunk:', error)
          }
        }
      }

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event.error)
        setError('Recording error: ' + event.error)
      }

      // Use stop/start approach to get complete webm files
      // This ensures each chunk has proper webm headers
      const recordInterval = setInterval(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop()
          // Start again after a brief delay to get complete file
          setTimeout(() => {
            if (mediaRecorderRef.current && isRecording) {
              mediaRecorderRef.current.start()
            }
          }, 50)
        }
      }, 2000) // Every 2 seconds for more complete audio segments
      
      // Store interval ID for cleanup
      mediaRecorderRef.current.recordInterval = recordInterval
      
      // Start initial recording
      mediaRecorder.start()
      
      setIsCapturing(true)
      setError(null)
      console.log('✅ Recording started (2-second complete chunks for OpenAI Whisper API)')

    } catch (err) {
      console.error('Error accessing microphone:', err)
      setError('Microphone access denied. Please allow microphone access.')
      setIsCapturing(false)
      if (onRecordingChange) {
        onRecordingChange(false)
      }
    }
  }

  const stopRecording = () => {
    // Clear the recording interval
    if (mediaRecorderRef.current?.recordInterval) {
      clearInterval(mediaRecorderRef.current.recordInterval)
    }
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
      console.log('⏹️  Recording stopped')
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    setIsCapturing(false)
  }

  if (!isRecording) {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg p-4 border-2 border-red-500">
      <div className="flex items-center gap-3">
        {isCapturing ? (
          <>
            <Mic className="w-5 h-5 text-red-500 animate-pulse" />
            <div>
              <div className="text-sm font-medium text-gray-900">Recording Active</div>
              <div className="text-xs text-gray-600">Transcribing via OpenAI Whisper...</div>
            </div>
          </>
        ) : (
          <>
            <MicOff className="w-5 h-5 text-gray-400" />
            <div>
              <div className="text-sm font-medium text-gray-900">Starting...</div>
            </div>
          </>
        )}
      </div>
      
      {error && (
        <div className="mt-2 text-xs text-red-600">
          {error}
        </div>
      )}
    </div>
  )
}

