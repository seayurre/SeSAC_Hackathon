import { useState, useEffect, useRef } from 'react'
import { FileText } from 'lucide-react'
import { getTranscriptions, createWebSocket } from '../api'

export default function TranscriptionView({ lectureId, isRecording }) {
  const [transcriptions, setTranscriptions] = useState([])
  const [ws, setWs] = useState(null)
  const [wsConnected, setWsConnected] = useState(false)
  const containerRef = useRef(null)
  const shouldAutoScroll = useRef(true)

  useEffect(() => {
    if (!lectureId) return

    // Load initial transcriptions
    loadTranscriptions()

    // Set up WebSocket for real-time updates (no more polling!)
    let websocket = null
    let isClosed = false
    
    try {
      websocket = createWebSocket(lectureId)
      
      websocket.onopen = () => {
        console.log('✅ WebSocket CONNECTED for transcription (lecture', lectureId, ')')
        console.log('   Using WebSocket for live updates - no polling needed!')
        setWsConnected(true)
      }

      websocket.onmessage = (event) => {
        const data = JSON.parse(event.data)
        console.log('📨 WebSocket transcription message:', data.type)
        
        if (data.type === 'transcription') {
          console.log('📝 New transcription received:', data.data.text.substring(0, 50) + '...')
          
          setTranscriptions(prev => {
            // Check if this transcription already exists
            const exists = prev.some(t => t.id === data.data.id)
            if (exists) {
              console.log('⚠️  Transcription already exists, skipping')
              return prev
            }
            
            // Add new transcription
            const newTranscription = {
              id: data.data.id,
              text: data.data.text,
              start_time: data.data.start_time,
              end_time: data.data.end_time
            }
            
            console.log('✅ Added transcription to list')
            return [...prev, newTranscription]
          })
        } else if (data.type === 'pong') {
          // Heartbeat response
          console.log('💓 Transcription WebSocket heartbeat')
        }
      }

      websocket.onerror = (error) => {
        // Suppress errors from React StrictMode double mounting
        if (!isClosed) {
          console.warn('⚠️ Transcription WebSocket error:', error)
        }
      }

      websocket.onclose = (event) => {
        if (!isClosed) {
          console.log('❌ Transcription WebSocket CLOSED')
          console.log('   Code:', event.code, 'Reason:', event.reason)
          setWsConnected(false)
        }
      }

      setWs(websocket)
    } catch (error) {
      console.error('Failed to create transcription WebSocket:', error)
    }

    return () => {
      isClosed = true
      setWsConnected(false)
      if (websocket && websocket.readyState === WebSocket.OPEN) {
        console.log('🧹 Cleaning up transcription WebSocket')
        websocket.close()
      }
    }
  }, [lectureId])

  useEffect(() => {
    // Auto-scroll to bottom when new transcription arrives
    if (shouldAutoScroll.current && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [transcriptions])

  const loadTranscriptions = async () => {
    try {
      const data = await getTranscriptions(lectureId)
      setTranscriptions(data)
      console.log(`📥 Loaded ${data.length} transcriptions from API`)
    } catch (error) {
      console.error('Error loading transcriptions:', error)
    }
  }

  const formatTime = (seconds) => {
    if (seconds === null || seconds === undefined || isNaN(seconds)) {
      return '0:00'
    }
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="bg-white rounded-lg shadow-sm h-[600px] flex flex-col">
      <div className="p-4 border-b">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 flex items-center">
              <FileText className="w-5 h-5 mr-2" />
              Live Transcription
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-sm text-gray-600">
                {isRecording ? 'Recording audio and transcribing...' : 'Transcription paused'}
              </p>
              <span className={`px-2 py-0.5 rounded-full text-xs flex items-center ${
                wsConnected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full mr-1 ${
                  wsConnected ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
                }`}></span>
                {wsConnected ? 'Live' : 'Offline'}
              </span>
            </div>
          </div>
          <button
            onClick={loadTranscriptions}
            className="px-3 py-1 text-sm bg-primary-50 hover:bg-primary-100 text-primary-600 rounded-lg transition-colors"
          >
            Refresh
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide"
        onScroll={(e) => {
          const { scrollTop, scrollHeight, clientHeight } = e.target
          shouldAutoScroll.current = scrollHeight - scrollTop - clientHeight < 50
        }}
      >
        {transcriptions.length === 0 ? (
          <div className="text-center text-gray-500 py-12">
            <FileText className="w-12 h-12 mx-auto mb-3 text-gray-400" />
            <p>No transcription yet</p>
            <p className="text-sm mt-1">
              Start speaking to see transcription appear here
            </p>
          </div>
        ) : (
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-gray-800 text-base leading-relaxed whitespace-pre-wrap">
              {transcriptions.map((trans, index) => (
                <span key={`${trans.id}-${index}`}>
                  {trans.text}{index < transcriptions.length - 1 ? ' ' : ''}
                </span>
              ))}
            </p>
          </div>
        )}
      </div>

      {isRecording && (
        <div className="p-3 bg-red-50 border-t border-red-200">
          <div className="flex items-center text-sm text-red-700">
            <div className="w-2 h-2 bg-red-500 rounded-full mr-2 animate-pulse" />
            Live recording in progress
          </div>
        </div>
      )}
    </div>
  )
}

