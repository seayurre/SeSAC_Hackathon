# WebSocket Debugging Guide

## 🔍 WebSocket Real-Time Updates

This guide covers WebSocket functionality for:
- 📝 **Live Transcriptions** - Real-time speech-to-text updates
- 💬 **Student Questions** - Instant question notifications

WebSocket replaces polling for better performance and true real-time updates!

---

## ✅ What We've Added

### Backend Logging (`backend/app/api/lectures.py`):
- 🔌 **Connection logging** - See when WebSockets connect/disconnect
- 📡 **Broadcast logging** - See when messages are sent and to how many connections
- ⚠️ **Error logging** - See any WebSocket errors

### Frontend Visual Indicators:
- 🟢 **Green "Live" indicator** - WebSocket connected and working (in both panels)
- 🔴 **Red "Disconnected" indicator** - WebSocket not connected
- 📊 **Enhanced console logging** - Detailed WebSocket lifecycle events
- **No more polling!** - Removed 2-second refresh intervals

---

## 🧪 How to Debug

### Step 1: Check Frontend Connection

1. Open the **Professor Dashboard**
2. Start a lecture
3. Open **Browser Console** (F12)
4. Look for these messages:

```
✅ WebSocket CONNECTED for lecture 1
   WebSocket ready state: 1
```

**If you see this**: WebSocket connected successfully ✅  
**If you don't**: Check if backend is running on correct port

### Step 2: Check the Visual Indicator

Look at the Question Feed panel - you should see:
- 🟢 **Green "Live" badge** with pulsing dot = Connected
- 🔴 **Red "Disconnected" badge** = Not connected

### Step 3: Check Backend Logs

In your backend terminal, you should see:

```
INFO: 🔌 WebSocket connected for lecture 1. Total connections: 1
```

**If you see this**: Backend received the connection ✅  
**If you don't**: Frontend might not be reaching backend

### Step 4: Test Transcriptions (Live Speech-to-Text)

1. Start recording audio in the Professor Dashboard
2. Speak into your microphone

**Watch the Backend Logs:**

```
INFO: 📝 Transcription saved: ID=1, text='Hello, welcome to today's...'
INFO: 📡 Broadcasted transcription 1
INFO: 📡 Broadcasting to 1 connections for lecture 1: transcription
INFO: ✅ Sent to connection
```

**Watch the Frontend Console:**

```
📨 WebSocket transcription message: transcription
📝 New transcription received: Hello, welcome to today's...
✅ Added transcription to list
```

### Step 5: Test Questions

1. Click "Send Test Question" in the Professor Dashboard
2. Enter a question and submit

**Watch the Backend Logs:**

```
INFO: ✅ Question 1 saved to database
INFO: 📢 Broadcast important_question for 1
INFO: 📡 Broadcasting to 1 connections for lecture 1: important_question
INFO: ✅ Sent to connection
```

**Watch the Frontend Console:**

```
📨 WebSocket message received: {type: "important_question", ...}
   Message type: important_question
🔔 QUESTION NOTIFICATION RECEIVED!
🔄 Reloading questions due to: important_question
📊 Loaded 2 questions
```

---

## 🚨 Common Issues & Solutions

### Issue 1: "No active connections for lecture X"

**Problem**: Backend tries to broadcast but no WebSocket is connected

**Solutions:**
- Make sure the Question Feed component is visible on screen
- Check if WebSocket URL is correct (check browser console)
- Verify CORS settings allow WebSocket connections

### Issue 2: WebSocket connects then immediately disconnects

**Problem**: React Strict Mode in development causes double mounting

**This is NORMAL in development!** The second connection should stay open.

**Watch for:**
```
🔌 WebSocket CONNECTED for lecture 1. Total connections: 1
🧹 Cleaning up WebSocket connection
🔌 WebSocket CONNECTED for lecture 1. Total connections: 1  ← Final connection
```

### Issue 3: "WebSocket connection to 'ws://...' failed"

**Problem**: Backend not reachable or wrong URL

**Solutions:**
- Verify backend is running: `http://localhost:8000/docs`
- Check the WebSocket URL in browser dev tools Network tab
- Ensure no firewall blocking WebSocket connections

### Issue 4: Message sent but frontend doesn't react

**Problem**: Frontend receives message but doesn't trigger reload

**Debug:**
1. Check console for: `📨 WebSocket message received`
2. Verify message type is `important_question` or `new_question`
3. Check if `loadQuestions()` is called

---

## 📋 Complete Debug Checklist

Run through this checklist:

**Initial Setup:**
- [ ] Backend server is running
- [ ] Frontend dev server is running
- [ ] Lecture has been started (get the lecture ID)
- [ ] Both TranscriptionView and QuestionFeed components are visible

**Transcriptions:**
- [ ] Browser console shows "✅ WebSocket CONNECTED for transcription"
- [ ] Visual indicator shows green "Live" badge (Transcription panel)
- [ ] Backend logs show "🔌 WebSocket connected"
- [ ] Start recording and speak
- [ ] Backend logs show "📝 Transcription saved" and "📡 Broadcasted transcription"
- [ ] Frontend console shows "📝 New transcription received"
- [ ] Transcriptions appear in real-time without clicking refresh

**Questions:**
- [ ] Browser console shows "✅ WebSocket CONNECTED for lecture"
- [ ] Visual indicator shows green "Live" badge (Questions panel)
- [ ] Submit test question
- [ ] Backend logs show "📡 Broadcasting to X connections"
- [ ] Frontend console shows "🔔 QUESTION NOTIFICATION RECEIVED!"
- [ ] Questions appear automatically

---

## 🔧 Quick Test Script

Use this to test the API directly:

```bash
# Test with auto-find active lecture
python test_question_api.py

# Test with specific lecture ID
python test_question_api.py 1
```

Watch both backend logs and frontend console while running this!

---

## 📞 Still Not Working?

If you've gone through all the steps and it's still not working:

1. **Capture logs**: Save both backend and frontend console logs
2. **Check network**: Open DevTools → Network → WS (WebSocket tab)
3. **Verify message flow**: Question created → DB saved → Broadcast sent → Frontend received
4. **Test with curl**:
   ```bash
   curl -X POST "http://localhost:8000/api/webhooks/test-question?question_text=Test&student_name=Test"
   ```

The WebSocket status indicator will help you see at a glance if the connection is working! 🎯

