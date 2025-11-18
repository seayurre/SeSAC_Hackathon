# WebSocket Questions Not Working - Debug Guide

## 🐛 Problem: WebSocket live question updates not working

This guide will help you debug why questions aren't appearing in real-time.

---

## 🧪 New Debug Feature: Test WebSocket Button

I've added a **"🧪 Test WebSocket"** button to the Questions panel!

### How to Use It:

1. **Open Professor Dashboard**
2. **Start a lecture**
3. **Look at the Questions panel**
4. **Click "🧪 Test WebSocket"** button

### What It Does:

The button will:
- ✅ Check if WebSocket connections are active
- ✅ Send a test broadcast message
- ✅ Show you how many connections are listening
- ✅ Trigger the frontend WebSocket message handler

### Expected Results:

**If Working:**
```
✅ Test broadcast sent!
Connections: 2
Check console for WebSocket message.
```

Then in **browser console** you should see:
```
📨 WebSocket message received: {type: "new_question", test: true, ...}
   Message type: new_question
🔔 QUESTION NOTIFICATION RECEIVED!
🔄 Reloading questions due to: new_question
```

**If NOT Working:**
```
⚠️ No WebSocket connections found!
No active WebSocket connections for lecture 1
```

This means the WebSocket didn't connect properly.

---

## 🔍 Step-by-Step Debugging

### Step 1: Check Connection Status

Look at the Questions panel. You should see:
- 🟢 **Green "Live" badge** = Connected ✅
- 🔴 **Red "Disconnected" badge** = Problem ❌

### Step 2: Check Browser Console

Open DevTools (F12) and look for:

```javascript
✅ WebSocket CONNECTED for lecture 1
   WebSocket ready state: 1
```

**If you see this**: WebSocket connected successfully!
**If you don't**: WebSocket failed to connect

### Step 3: Use the Test Button

Click **"🧪 Test WebSocket"** and watch:

**Browser Console:**
```
🧪 Testing WebSocket broadcast...
📡 Test result: {status: "success", connections: 2}
📨 WebSocket message received: {...}
🔔 QUESTION NOTIFICATION RECEIVED!
```

**Backend Logs:**
```
🧪 Testing WebSocket broadcast for lecture 1
   Found 2 active connections
📡 Broadcasting to 2 connections for lecture 1: new_question
✅ Sent to connection
✅ Sent to connection
```

### Step 4: Submit Real Question

If test works, try a real question:
1. Click "Send Test Question"
2. Enter: "Test question about WebSocket"
3. Submit

**Watch Backend Logs:**
```
✅ Question 1 saved to database
📢 Broadcast important_question for 1
📡 Broadcasting to 2 connections for lecture 1: important_question
✅ Sent to connection
```

**Watch Frontend Console:**
```
📨 WebSocket message received: {type: "important_question", ...}
🔔 QUESTION NOTIFICATION RECEIVED!
🔄 Reloading questions due to: important_question
📊 Loaded 1 questions
```

---

## 🚨 Common Problems & Solutions

### Problem 1: "No WebSocket connections found"

**Cause**: WebSocket never connected or disconnected

**Solutions:**
1. **Check if components are mounted**: Are both TranscriptionView and QuestionFeed visible?
2. **Check React StrictMode**: In development, connections might be double-mounted
3. **Check WebSocket URL**: Open DevTools → Network → WS tab
   - Should see: `ws://localhost:8000/api/lectures/1/ws`
   - Status should be: `101 Switching Protocols`
4. **Check backend is running**: Visit `http://localhost:8000/docs`

### Problem 2: Test works but real questions don't

**Cause**: Question processing is failing before broadcast

**Solutions:**
1. **Check backend logs** for errors in `process_question()`
2. **Look for**: `Error processing question: ...`
3. **Check database**: Is question being saved?
4. **Check commit order**: Broadcast should happen AFTER `db.commit()`

### Problem 3: Multiple connections shown but messages not received

**Cause**: React StrictMode or cleanup issues

**Solutions:**
1. **This is normal in development!** React mounts twice
2. **Check cleanup**: Look for `🧹 Cleaning up WebSocket connection`
3. **The final connection should work** - ignore the first one

### Problem 4: Connection shows "Live" but no messages

**Cause**: Message handler not properly set up

**Solutions:**
1. **Check message type**: Should be `important_question` or `new_question`
2. **Check console**: Look for `📨 WebSocket message received`
3. **If you see `pong` messages**: WebSocket is alive but not getting question events
4. **Check backend broadcasts**: Search logs for `📡 Broadcasting`

---

## 📊 Connection Count Explained

When you click Test WebSocket, you'll see a connection count.

**Expected counts:**
- **2 connections** = Normal! (TranscriptionView + QuestionFeed)
- **4 connections** = React StrictMode double mounting (dev only)
- **1 connection** = One component not mounted
- **0 connections** = Nothing connected (problem!)

---

## 🔧 Quick Fixes

### Fix 1: Refresh the Page

Sometimes the WebSocket gets stuck. Just refresh!

### Fix 2: Restart Backend

```bash
# Stop backend (Ctrl+C)
# Start again
cd backend
python -m uvicorn app.main:app --reload
```

### Fix 3: Clear Browser Cache

Sometimes old WebSocket connections linger.

### Fix 4: Check Firewall

Make sure nothing is blocking WebSocket connections to port 8000.

---

## 📝 Test Checklist

Run through this:

- [ ] Backend is running on port 8000
- [ ] Frontend is running on port 3000
- [ ] Lecture has been started
- [ ] Questions panel shows green "Live" badge
- [ ] Click "🧪 Test WebSocket" button
- [ ] Alert shows "Test broadcast sent" with connection count > 0
- [ ] Console shows "🔔 QUESTION NOTIFICATION RECEIVED!"
- [ ] Submit actual test question
- [ ] Question appears automatically (no manual refresh needed)

---

## 🎯 Expected Full Flow

When everything works:

```
1. Start lecture
   → Backend: "🔌 WebSocket connected for lecture 1. Total connections: 2"
   → Frontend: "✅ WebSocket CONNECTED for lecture 1"

2. Click Test WebSocket
   → Frontend: "🧪 Testing WebSocket broadcast..."
   → Backend: "🧪 Testing WebSocket broadcast for lecture 1"
   → Backend: "   Found 2 active connections"
   → Backend: "📡 Broadcasting to 2 connections"
   → Frontend: "📨 WebSocket message received"
   → Frontend: "🔔 QUESTION NOTIFICATION RECEIVED!"
   → Alert: "✅ Test broadcast sent! Connections: 2"

3. Submit question
   → Backend: "✅ Question 1 saved to database"
   → Backend: "📢 Broadcast important_question for 1"
   → Frontend: "📨 WebSocket message received"
   → Frontend: "🔔 QUESTION NOTIFICATION RECEIVED!"
   → Question appears automatically!
```

---

## 💡 Pro Tips

1. **Keep DevTools open** during testing - watch console in real-time
2. **Keep backend logs visible** - match frontend events to backend broadcasts
3. **Use the Test button first** - isolates WebSocket from question processing
4. **Check both connection count AND console messages**
5. **If test works but questions don't** - problem is in question processing, not WebSocket

---

## 🆘 Still Not Working?

If you've tried everything:

1. **Capture logs**: Save both backend and frontend console
2. **Note symptoms**:
   - Does test button work?
   - How many connections shown?
   - Any error messages?
   - When did it stop working?

3. **Try the minimal test**:
   ```bash
   # Terminal 1 - Backend
   cd backend
   python -m uvicorn app.main:app --reload

   # Terminal 2 - Test with curl
   curl -X POST http://localhost:8000/api/webhooks/test-websocket/1
   ```

The new test button makes it easy to verify WebSocket is working! 🎉

