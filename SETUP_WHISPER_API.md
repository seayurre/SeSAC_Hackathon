# 🚀 Quick Setup Guide - OpenAI Whisper API Integration

## ✅ What Changed

We've simplified the transcription system to use **OpenAI's Whisper API** instead of complex local processing!

### Benefits:
- ✅ **Much simpler** - No ffmpeg, pydub, torch, etc.
- ✅ **More reliable** - No audio format conversion issues
- ✅ **Better quality** - Production-grade OpenAI model
- ✅ **No GPU needed** - Works anywhere
- ✅ **Super affordable** - Only $0.001/min with gpt-4o-mini-transcribe
- ✅ **Fast & accurate** - Same quality as whisper-1, but 6x cheaper!

---

## 📝 Setup Steps

### 1. Get Your OpenAI API Key

1. Go to https://platform.openai.com/api-keys
2. Sign in or create an account
3. Click "Create new secret key"
4. Copy the key (starts with `sk-...`)

### 2. Configure Backend

Create a `.env` file in the `backend` directory:

```bash
cd backend
echo "OPENAI_API_KEY=sk-your-actual-key-here" > .env
echo "DATABASE_URL=sqlite:///./education_system.db" >> .env
```

Or manually create `backend/.env`:

```env
# OpenAI API Key (required for transcription)
OPENAI_API_KEY=sk-your-actual-key-here

# Database
DATABASE_URL=sqlite:///./education_system.db

# App Settings
DEBUG=True
CORS_ORIGINS=["http://localhost:3000", "http://localhost:5173"]
```

### 3. Install Dependencies

```bash
# Backend - simple now!
cd backend
pip install -r requirements.txt

# Frontend - no changes needed
cd ../frontend
npm install
```

---

## 🎯 How to Use

### Start the Servers

**Terminal 1 - Backend:**
```bash
cd backend
python -m uvicorn app.main:app --reload
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

### Test Transcription

1. Open http://localhost:3000
2. Enter lecture title (e.g., "Korean Language Test")
3. Click **"Start Lecture"**
4. Allow microphone access when prompted
5. **Speak in Korean** 🇰🇷
6. Watch transcriptions appear in real-time!

---

## 🎤 How It Works

```
Frontend (Browser)
   ↓ Records audio (webm, 1-second chunks)
   ↓ HTTP POST to /api/lectures/{id}/audio-raw
Backend
   ↓ Saves to temporary .webm file
   ↓ Sends to OpenAI Whisper API
   ↓ Gets Korean transcription
   ↓ Saves to SQLite database
   ↓ Broadcasts via WebSocket
Frontend
   ✓ Displays real-time transcriptions
```

---

## 💰 Cost Information

**OpenAI gpt-4o-mini-transcribe Pricing:**
- **$0.001 per minute** of audio (6x cheaper than whisper-1!)
- For a 1-hour lecture: **~$0.06** 🎉
- For a 90-minute class: **~$0.09**

**Extremely affordable for educational use!** 🎓

### Price Comparison:
| Model | Cost per Minute | 1-Hour Lecture |
|-------|----------------|----------------|
| **gpt-4o-mini-transcribe** | $0.001 | **$0.06** ✅ |
| whisper-1 | $0.006 | $0.36 |

**Savings: 83%!** 💰

---

## 🔧 Troubleshooting

### "OpenAI API key not configured"
- Check that `.env` file exists in `backend/` directory
- Verify `OPENAI_API_KEY` is set correctly
- Make sure the key starts with `sk-`
- Restart the backend server after adding the key

### "Microphone access denied"
- Click the microphone icon in your browser's address bar
- Select "Allow" for microphone access
- Refresh the page and try again

### "No transcriptions appearing"
1. Check browser console (F12) for errors
2. Check backend terminal for logs
3. Verify you're speaking clearly in Korean
4. Make sure your microphone is working (test in system settings)

### "Invalid API key"
- Regenerate a new API key from OpenAI dashboard
- Make sure there are no extra spaces in the `.env` file
- Verify your OpenAI account has API credits

---

## 📊 Features

### ✅ Currently Working:
- Real-time Korean speech-to-text
- 1-second audio chunks for low latency
- WebSocket real-time updates
- Transcription history
- Timestamps for each transcription

### 🚧 Coming Soon:
- Question extraction from transcriptions
- AI-generated answers
- Lecture summaries
- Student question system integration

---

## 🎯 Next Steps

1. **Add your OpenAI API key** ✓
2. **Test basic transcription** ✓
3. **Try a longer lecture session**
4. **Check the database** for saved transcriptions
5. **Explore the WebSocket connection** in browser DevTools

---

## 📚 Additional Resources

- [OpenAI Whisper API Docs](https://platform.openai.com/docs/guides/speech-to-text)
- [OpenAI Pricing](https://openai.com/pricing)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [React Documentation](https://react.dev/)

---

**Need help?** Check the logs in:
- Backend: Terminal running uvicorn
- Frontend: Browser console (F12)

**Ready to transcribe!** 🎤✨

