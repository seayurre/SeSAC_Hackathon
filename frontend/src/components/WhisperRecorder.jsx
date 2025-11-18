import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'

export default function WhisperRecorder({ lectureId, isRecording, onRecordingChange, hideUI = false }) {
  const [status, setStatus] = useState('initializing')
  const wsRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioContextRef = useRef(null)
  const processorRef = useRef(null)
  const audioChunksRef = useRef([])

  useEffect(() => {
    if (!isRecording || !lectureId) {
      // Cleanup
      if (wsRef.current) {
        wsRef.current.close()
        wsRef.current = null
      }
      if (processorRef.current) {
        processorRef.current.disconnect()
        processorRef.current = null
      }
      if (audioContextRef.current) {
        audioContextRef.current.close()
        audioContextRef.current = null
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop())
        mediaStreamRef.current = null
      }
      setStatus('stopped')
      return
    }

    const startTranscription = async () => {
      try {
        setStatus('connecting')
        
        // Get OpenAI API key
        const apiKey = import.meta.env.VITE_OPENAI_API_KEY
        if (!apiKey || apiKey === 'your-api-key-here') {
          throw new Error('OpenAI API key not configured')
        }

        console.log('🎤 Requesting microphone access...')
        
        // Get microphone stream
        const stream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            sampleRate: 24000,
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true
          }
        })
        mediaStreamRef.current = stream
        
        // Create audio context at 24kHz (required by Realtime API)
        const audioContext = new (window.AudioContext || window.webkitAudioContext)({
          sampleRate: 24000
        })
        audioContextRef.current = audioContext
        
        const source = audioContext.createMediaStreamSource(stream)
        const processor = audioContext.createScriptProcessor(4096, 1, 1)
        processorRef.current = processor
        
        // Collect audio chunks for 3 seconds before sending
        const CHUNK_DURATION = 3000 // 3 seconds
        let lastSendTime = Date.now()
        
        processor.onaudioprocess = (e) => {
          const inputData = e.inputBuffer.getChannelData(0)
          
          // Convert Float32Array to Int16Array (PCM 16-bit)
          const pcmData = new Int16Array(inputData.length)
          for (let i = 0; i < inputData.length; i++) {
            const s = Math.max(-1, Math.min(1, inputData[i]))
            pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
          }
          
          // Accumulate chunks
          audioChunksRef.current.push(pcmData)
          
          // Send every 3 seconds
          const now = Date.now()
          if (now - lastSendTime >= CHUNK_DURATION) {
            sendAudioToWhisper(apiKey)
            lastSendTime = now
          }
        }
        
        source.connect(processor)
        processor.connect(audioContext.destination)
        
        setStatus('recording')
        console.log('✅ Recording started with PCM16 @ 24kHz')
      } catch (error) {
        console.error('❌ Failed to start recording:', error)
        setStatus('error')
        alert(`Failed to start recording: ${error.message}`)
      }
    }

    const sendAudioToWhisper = async (apiKey) => {
      if (audioChunksRef.current.length === 0) return
      
      try {
        // Combine all chunks
        const totalLength = audioChunksRef.current.reduce((acc, chunk) => acc + chunk.length, 0)
        const combinedAudio = new Int16Array(totalLength)
        let offset = 0
        for (const chunk of audioChunksRef.current) {
          combinedAudio.set(chunk, offset)
          offset += chunk.length
        }
        audioChunksRef.current = []
        
        // Convert to WAV format
        const wavBlob = createWavBlob(combinedAudio, 24000)
        
        console.log('📤 Sending audio to Whisper API...', wavBlob.size, 'bytes')
        
        // Send to OpenAI Whisper API
        const formData = new FormData()
        formData.append('file', wavBlob, 'audio.wav')
        formData.append('model', 'gpt-4o-mini-transcribe')
        formData.append('language', 'en')
        formData.append('response_format', 'json')
        
        const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`
          },
          body: formData
        })
        
        if (response.ok) {
          const result = await response.json()
          const text = result.text?.trim()
          
          if (text) {
            console.log('✅ Transcription:', text)
            
            // Send to backend
            const backendResponse = await fetch(`/api/lectures/${lectureId}/transcription`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                text: text,
                segments: []
              }),
            })
            
            if (backendResponse.ok) {
              console.log('📤 Transcription sent to backend')
            }
          }
        } else {
          const errorText = await response.text()
          console.error('❌ Whisper API error:', response.status, response.statusText)
          console.error('Error details:', errorText)
        }
      } catch (error) {
        console.error('❌ Transcription error:', error)
      }
    }

    startTranscription()

    // Cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close()
      }
      if (processorRef.current) {
        processorRef.current.disconnect()
      }
      if (audioContextRef.current) {
        audioContextRef.current.close()
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop())
      }
    }
  }, [isRecording, lectureId])

  // Don't render UI if not recording or if hideUI is true
  if (!isRecording || hideUI) {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 bg-white rounded-lg shadow-lg p-4 border-2 border-red-500 z-50">
      <div className="flex items-center gap-3">
        {status === 'recording' ? (
          <>
            <Mic className="w-5 h-5 text-red-500 animate-pulse" />
            <div>
              <div className="text-sm font-medium text-gray-900">Recording</div>
              <div className="text-xs text-gray-600">PCM16 @ 24kHz → Whisper API</div>
            </div>
          </>
        ) : status === 'error' ? (
          <>
            <MicOff className="w-5 h-5 text-red-500" />
            <div>
              <div className="text-sm font-medium text-red-900">Error</div>
              <div className="text-xs text-red-600">Check console</div>
            </div>
          </>
        ) : (
          <>
            <MicOff className="w-5 h-5 text-gray-400" />
            <div>
              <div className="text-sm font-medium text-gray-900">
                {status === 'connecting' ? 'Connecting...' : 'Initializing...'}
              </div>
              <div className="text-xs text-gray-500">Setting up audio...</div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// Helper function to create WAV file from PCM data
function createWavBlob(pcmData, sampleRate) {
  const numChannels = 1
  const bitsPerSample = 16
  const bytesPerSample = bitsPerSample / 8
  const blockAlign = numChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataSize = pcmData.length * bytesPerSample
  const bufferSize = 44 + dataSize
  
  const buffer = new ArrayBuffer(bufferSize)
  const view = new DataView(buffer)
  
  // WAV header
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // fmt chunk size
  view.setUint16(20, 1, true) // audio format (1 = PCM)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)
  writeString(view, 36, 'data')
  view.setUint32(40, dataSize, true)
  
  // Write PCM data
  const offset = 44
  for (let i = 0; i < pcmData.length; i++) {
    view.setInt16(offset + i * 2, pcmData[i], true)
  }
  
  return new Blob([buffer], { type: 'audio/wav' })
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i))
  }
}
