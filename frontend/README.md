# Interactive Education System - Frontend

React frontend for the professor dashboard with real-time transcription and question management.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start development server:
```bash
npm run dev
```

The app will be available at http://localhost:3000

## Features

### Lecture Control
- Start and stop lectures
- Set lecture title and description
- View lecture status and recording state

### Live Transcription
- Real-time display of lecture transcription via WebSocket
- Auto-scrolling view
- Timestamped segments

### Question Feed
- View all student questions in real-time
- Highlighted important questions (filtered by AI)
- See AI-generated answers
- Manually answer questions as professor
- Test question functionality for development

## Build for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

## Technologies

- React 18
- Vite
- TailwindCSS
- Axios
- React Query
- Lucide Icons
- WebSocket for real-time updates

