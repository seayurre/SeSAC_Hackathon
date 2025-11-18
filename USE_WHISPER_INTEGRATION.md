# 🎉 Using use-whisper Library!

## ✅ **New Architecture - Frontend Transcription**

We now use the [use-whisper](https://github.com/chengsokdara/use-whisper) React library for transcription!

### 🎯 **How It Works:**

```
Frontend (use-whisper library)
   ↓ Records audio
   ↓ Calls OpenAI API directly
   ↓ Gets transcription text
   ↓ Sends to backend
Backend
   ↓ Saves to database
   ↓ Broadcasts via WebSocket
All Clients
   ✓ See transcriptions in real-time
```

### 📦 **Benefits:**

✅ **Simpler Backend** - No audio processing needed  
✅ **Faster** - Direct OpenAI API calls from browser  
✅ **Real-time** - Streaming transcription every 2 seconds  
✅ **Speaking Detection** - Shows when user is speaking  
✅ **Built-in Features** - Silence removal, voice detection  
✅ **Live Preview** - See transcriptions before they're saved

---

## 📝 **Setup Instructions**

### 1. Install Dependencies

Already done! ✅

```bash
cd frontend
npm install @chengsokdara/use-whisper  # ✅ Installed
```

### 2. Configure API Key

Create `frontend/.env`:

```bash
VITE_OPENAI_API_KEY=sk-your-actual-api-key-here
```

**⚠️ Important:** This exposes your API key in the browser! For production, use the backend approach or implement proper security.

### 3. Start the Application

```bash
# Terminal 1 - Backend
cd backend
python -m uvicorn app.main:app --reload

# Terminal 2 - Frontend
cd frontend
npm run dev
```

---

## 🎤 **How to Use**

1. **Open** http://localhost:3000
2. **Enter lecture title** (e.g., "Korean Language Class")
3. **Click "Start Lecture"**
4. **Allow microphone access**
5. **Start speaking in Korean** 🇰🇷
6. **Watch real-time transcription!**

### 📊 **UI Features:**

- 🎤 **Recording indicator** - Pulsing red microphone icon
- 🗣️ **Speaking detection** - Shows "Speaking detected" when you talk
- ⏳ **Transcribing status** - Shows when processing
- 💬 **Live preview** - See partial transcriptions
- ✅ **Saved to database** - All transcriptions persist

---

## 🔧 **Component Overview**

### **WhisperRecorder.jsx** (New!)

Uses the [use-whisper](https://github.com/chengsokdara/use-whisper) hook:

```jsx
const {
  recording,       // Is currently recording
  speaking,        // Is user speaking
  transcribing,    // Is transcribing
  transcript,      // Current transcription
  startRecording,  // Start function
  stopRecording,   // Stop function
} = useWhisper({
  apiKey: import.meta.env.VITE_OPENAI_API_KEY,
  streaming: true,
  timeSlice: 2000, // 2-second chunks
  whisperConfig: {
    language: 'ko',
    response_format: 'verbose_json',
  },
  onTranscribe: async (blob) => {
    // Custom handler that:
    // 1. Calls OpenAI API
    // 2. Sends result to backend
    // 3. Returns transcript
  },
})
```

### **Backend Endpoint** (New!)

```python
@router.post("/{lecture_id}/transcription")
async def receive_transcription(
    lecture_id: int,
    transcription_data: dict,
    db: Session = Depends(get_db)
):
    """Receive transcription from frontend"""
    # 1. Extract text and segments
    # 2. Save to database
    # 3. Broadcast via WebSocket
```

---

## 💰 **Cost Information**

**Model:** `gpt-4o-mini-transcribe`  
**Cost:** $0.001 per minute  
**1-hour lecture:** ~$0.06

**⚠️ Note:** API calls come directly from the browser, so users can see your API key in DevTools. For production:
- Use backend proxy (previous implementation)
- Or implement proper API key management
- Or use per-user API keys

---

## 🎯 **Features from use-whisper**

### **Included:**
✅ **Streaming transcription** - Real-time results  
✅ **Speaking detection** - Via `hark` library  
✅ **Silence removal** - Optional (set `removeSilence: true`)  
✅ **Auto transcription** - Automatic after recording  
✅ **Korean language** - Configured for Korean (ko)  
✅ **Verbose JSON** - Get word-level timestamps  

### **Optional Features:**
- `nonStop: true` - Keep recording while speaking
- `removeSilence: true` - Remove silence to save costs
- `autoStart: true` - Start recording on mount
- Custom `onTranscribe` - Use your own backend

---

## 🔄 **Comparison**

| Aspect | Old (Backend Processing) | New (use-whisper Frontend) |
|--------|-------------------------|----------------------------|
| **Audio Capture** | Frontend → Backend | Frontend only |
| **Transcription** | Backend → OpenAI | Frontend → OpenAI |
| **API Key** | Secure in backend | Exposed in browser |
| **Latency** | Higher (upload + process) | Lower (direct API) |
| **Speaking Detection** | No | Yes ✅ |
| **Live Preview** | No | Yes ✅ |
| **Complexity** | Higher | Lower |
| **Production Ready** | Yes ✅ | Needs API key security |

---

## 🚀 **Next Steps**

### **For Development:**
1. Add your API key to `frontend/.env`
2. Test transcription
3. Verify database saves
4. Check WebSocket broadcasting

### **For Production:**
Choose one approach:

**Option A:** Keep use-whisper (simpler)
- Implement API key proxy
- Or use Vercel Edge Functions
- Or AWS Lambda for API calls

**Option B:** Revert to backend processing (more secure)
- Move OpenAI calls back to backend
- Keep use-whisper for audio capture only
- Use `onTranscribe` to send audio to backend

---

## 📚 **Resources**

- [use-whisper Documentation](https://github.com/chengsokdara/use-whisper)
- [OpenAI Whisper API](https://platform.openai.com/docs/guides/speech-to-text)
- [OpenAI Pricing](https://openai.com/pricing)

---

**Happy Transcribing!** 🎤✨

