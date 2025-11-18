"""
Real-time Whisper transcription using OpenAI Streaming Transcriptions API
WebSocket-based streaming for ultra-low latency
"""
import logging
from datetime import datetime
from typing import Optional
import asyncio
from app.database import SessionLocal
from app.models.transcription import Transcription
from app.api.lectures import manager

logger = logging.getLogger(__name__)


class WhisperService:
    """Service for handling streaming audio transcription using OpenAI Whisper API"""
    
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key
        self.active_lectures = {}
        
    def start_lecture(self, lecture_id: int):
        """Register a lecture for transcription"""
        self.active_lectures[lecture_id] = {
            'start_time': datetime.utcnow(),
            'total_audio_time': 0.0,
            'chunk_count': 0,
            'buffer': bytearray()  # Buffer for accumulating audio
        }
        logger.info(f"Started lecture {lecture_id}")
        print(f"✅ Lecture {lecture_id} ready to receive audio")
        print(f"✅ Using OpenAI Streaming Transcriptions ($0.001/min)")
    
    def stop_lecture(self, lecture_id: int):
        """Stop transcription for a lecture"""
        if lecture_id in self.active_lectures:
            del self.active_lectures[lecture_id]
            logger.info(f"Stopped lecture {lecture_id}")
            print(f"✅ Stopped transcription for lecture {lecture_id}")
    
    async def process_audio_chunk(self, lecture_id: int, audio_blob: bytes):
        """
        Process audio chunk using OpenAI Streaming Transcriptions API
        Args:
            lecture_id: ID of the lecture
            audio_blob: Raw audio data from browser (webm format)
        """
        try:
            if lecture_id not in self.active_lectures:
                logger.warning(f"Received audio for inactive lecture {lecture_id}")
                print(f"⚠️  Received audio for inactive lecture {lecture_id}")
                return
            
            lecture_info = self.active_lectures[lecture_id]
            lecture_info['chunk_count'] += 1
            chunk_num = lecture_info['chunk_count']
            
            elapsed_seconds = (datetime.utcnow() - lecture_info['start_time']).total_seconds()
            
            print(f"\n🎯 Processing audio chunk #{chunk_num} for lecture {lecture_id} at {elapsed_seconds:.1f}s...")
            print(f"   Audio size: {len(audio_blob)} bytes")
            
            # Skip very small audio files (likely incomplete/corrupted)
            if len(audio_blob) < 1000:  # Less than 1KB
                print(f"⏭️  Skipping tiny audio chunk ({len(audio_blob)} bytes)")
                return
            
            try:
                # Send to OpenAI Streaming Transcriptions API
                from openai import OpenAI
                
                if not self.api_key or self.api_key == "your-api-key-here":
                    print("⚠️  OpenAI API key not configured, skipping transcription")
                    print("   Set OPENAI_API_KEY environment variable to enable transcription")
                    return
                
                client = OpenAI(api_key=self.api_key)
                
                print(f"   📤 Streaming to OpenAI API...")
                
                # Create in-memory file-like object from audio blob
                import io
                audio_file = io.BytesIO(audio_blob)
                audio_file.name = f"chunk_{chunk_num}.webm"
                
                # Use streaming transcription
                stream = client.audio.transcriptions.create(
                    model="gpt-4o-mini-transcribe",
                    file=audio_file,
                    language="ko",  # Korean
                    response_format="verbose_json",  # Get detailed response with timestamps
                )
                
                # Process the response
                if hasattr(stream, 'text'):
                    text = stream.text.strip()
                    
                    if text:
                        # Get timing info if available
                        start_time = elapsed_seconds - 2.0
                        end_time = elapsed_seconds
                        
                        # Check if we have segment-level timing
                        if hasattr(stream, 'segments') and stream.segments:
                            for segment in stream.segments:
                                segment_text = segment.get('text', '').strip()
                                if segment_text:
                                    seg_start = start_time + segment.get('start', 0)
                                    seg_end = start_time + segment.get('end', 2.0)
                                    await self._save_transcription(lecture_id, segment_text, seg_start, seg_end)
                                    print(f"✅ [{seg_start:.1f}s-{seg_end:.1f}s]: {segment_text}")
                        else:
                            # No segment timing, save as single block
                            await self._save_transcription(lecture_id, text, start_time, end_time)
                            print(f"✅ [{start_time:.1f}s-{end_time:.1f}s]: {text}")
                    else:
                        print(f"⏳ No speech detected in chunk #{chunk_num}")
                else:
                    print(f"⚠️  Unexpected response format from OpenAI API")
                    
            except ImportError:
                logger.error("openai package not installed")
                print("❌ openai package not installed")
                print("   Install with: pip install openai")
            except Exception as e:
                # Handle errors gracefully
                error_msg = str(e).lower()
                if "corrupted" in error_msg or "unsupported" in error_msg:
                    logger.warning(f"Skipping corrupted audio chunk #{chunk_num}")
                    print(f"⏭️  Skipping corrupted audio chunk #{chunk_num}")
                else:
                    logger.error(f"Whisper API error: {str(e)}")
                    print(f"❌ Whisper API error: {str(e)}")
                    
        except Exception as e:
            logger.error(f"Error processing audio: {str(e)}")
            print(f"❌ Error: {str(e)}")
    
    def get_recent_context(self, lecture_id: int, minutes: int = 10) -> str:
        """
        Get recent transcription context for a lecture with temporal formatting
        Args:
            lecture_id: ID of the lecture
            minutes: How many minutes of recent transcriptions to fetch
        Returns:
            String containing recent transcriptions organized by timestamp
        """
        db = SessionLocal()
        try:
            # Get all transcriptions for this lecture, ordered by time
            transcriptions = db.query(Transcription).filter(
                Transcription.lecture_id == lecture_id
            ).order_by(Transcription.start_time).all()
            
            if not transcriptions:
                return "(No transcription available yet)"
            
            # Get the current time of the lecture
            from app.models.lecture import Lecture
            lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
            if lecture:
                current_elapsed = (datetime.utcnow() - lecture.start_time).total_seconds()
            else:
                # Fallback to the last transcription's end time
                current_elapsed = transcriptions[-1].end_time if transcriptions else 0
            
            # Format context with temporal information
            context_lines = []
            context_lines.append(f"Current timestamp: {self._format_timestamp(current_elapsed)}")
            context_lines.append("")
            
            # Group transcriptions by minute
            transcriptions_by_minute = {}
            for trans in transcriptions:
                minute = int(trans.start_time // 60)
                if minute not in transcriptions_by_minute:
                    transcriptions_by_minute[minute] = []
                transcriptions_by_minute[minute].append(trans)
            
            # Build the formatted context
            # Separate PDF text (start_time=0) from regular transcriptions
            pdf_text_lines = []
            regular_transcription_lines = []
            
            for minute in sorted(transcriptions_by_minute.keys()):
                texts = [t.text.strip() for t in transcriptions_by_minute[minute] if t.text]
                if texts:
                    minute_text = " ".join(texts)
                    if minute == 0:
                        # PDF text at start_time=0 - mark it specially
                        pdf_text_lines.append("📄 Lecture Materials (PDF):")
                        pdf_text_lines.append(minute_text)
                        pdf_text_lines.append("")
                    else:
                        regular_transcription_lines.append(f"{minute} minute")
                        regular_transcription_lines.append(minute_text)
                        regular_transcription_lines.append("")
            
            # Combine: PDF text first, then regular transcriptions
            context_lines = [f"Current timestamp: {self._format_timestamp(current_elapsed)}", ""]
            context_lines.extend(pdf_text_lines)
            context_lines.extend(regular_transcription_lines)
            
            context = "\n".join(context_lines)
            
            # Limit length to avoid very long contexts (keep more recent content)
            # But always keep PDF text (start_time=0) if it exists
            max_chars = 4000
            if len(context) > max_chars:
                lines = context.split('\n')
                header = lines[:2]  # "Current timestamp: xx:xx" and empty line
                
                # Find where PDF text section ends (look for first "X minute" after PDF section)
                pdf_section_end = 2
                for i, line in enumerate(lines[2:], start=2):
                    if "minute" in line and not line.startswith("📄"):
                        # Found first regular transcription minute marker
                        pdf_section_end = i
                        break
                    pdf_section_end = i + 1
                
                # Always keep PDF section if it exists
                pdf_section = lines[2:pdf_section_end] if pdf_section_end > 2 else []
                remaining_lines = lines[pdf_section_end:]
                
                # Calculate space for PDF section
                pdf_chars = len('\n'.join(header + pdf_section))
                remaining_chars = max_chars - pdf_chars
                
                # Work backwards from the end to keep most recent content
                truncated_lines = []
                char_count = 0
                for line in reversed(remaining_lines):
                    if char_count + len(line) + 1 <= remaining_chars:
                        truncated_lines.insert(0, line)
                        char_count += len(line) + 1
                    else:
                        break
                
                context = '\n'.join(header + pdf_section + truncated_lines)
            
            return context if context.strip() else "(No transcription available yet)"
            
        except Exception as e:
            logger.error(f"Error getting recent context: {str(e)}")
            return "(Error retrieving transcription context)"
        finally:
            db.close()
    
    def _format_timestamp(self, seconds: float) -> str:
        """Format seconds into MM:SS format"""
        minutes = int(seconds // 60)
        secs = int(seconds % 60)
        return f"{minutes:02d}:{secs:02d}"
    
    async def _save_transcription(self, lecture_id: int, text: str, start_time: float, end_time: float):
        """Save transcription to database and broadcast via WebSocket"""
        db = SessionLocal()
        try:
            transcription = Transcription(
                lecture_id=lecture_id,
                text=text,
                start_time=start_time,
                end_time=end_time
            )
            db.add(transcription)
            db.commit()
            db.refresh(transcription)
            
            # Broadcast to WebSocket clients
            await manager.broadcast(
                {
                    "type": "transcription",
                    "data": {
                        "id": transcription.id,
                        "lecture_id": lecture_id,
                        "text": text,
                        "start_time": start_time,
                        "end_time": end_time
                    }
                },
                lecture_id
            )
            
            logger.info(f"Saved transcription for lecture {lecture_id}")
        except Exception as e:
            logger.error(f"Error saving transcription: {str(e)}")
            db.rollback()
            raise
        finally:
            db.close()


# Global instance
from app.config import settings
whisper_service = WhisperService(api_key=settings.openai_api_key)
