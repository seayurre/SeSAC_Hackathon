from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, Request, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel
from app.database import get_db
from app.models.lecture import Lecture, LectureStatus
from app.models.transcription import Transcription
from app.models.question import Question
import asyncio
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter()

# WebSocket connections manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[int, List[WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, lecture_id: int):
        await websocket.accept()
        if lecture_id not in self.active_connections:
            self.active_connections[lecture_id] = []
        self.active_connections[lecture_id].append(websocket)
        logger.info(f"🔌 WebSocket connected for lecture {lecture_id}. Total connections: {len(self.active_connections[lecture_id])}")
    
    def disconnect(self, websocket: WebSocket, lecture_id: int):
        if lecture_id in self.active_connections:
            self.active_connections[lecture_id].remove(websocket)
            logger.info(f"🔌 WebSocket disconnected for lecture {lecture_id}. Remaining connections: {len(self.active_connections[lecture_id])}")
    
    async def broadcast(self, message: dict, lecture_id: int):
        if lecture_id in self.active_connections:
            connection_count = len(self.active_connections[lecture_id])
            logger.info(f"📡 Broadcasting to {connection_count} connections for lecture {lecture_id}: {message.get('type')}")
            for connection in self.active_connections[lecture_id]:
                try:
                    await connection.send_json(message)
                    logger.info(f"✅ Sent to connection")
                except Exception as e:
                    logger.warning(f"⚠️ Failed to send to connection: {e}")
        else:
            logger.warning(f"⚠️ No active connections for lecture {lecture_id}")

manager = ConnectionManager()


# Pydantic models
class LectureCreate(BaseModel):
    professor_id: str
    title: str
    description: Optional[str] = None
    materials: Optional[str] = None


class LectureResponse(BaseModel):
    id: int
    professor_id: str
    title: str
    description: Optional[str]
    start_time: datetime
    end_time: Optional[datetime]
    status: str
    materials: Optional[str]
    
    class Config:
        from_attributes = True


class TranscriptionResponse(BaseModel):
    id: int
    lecture_id: int
    text: str
    timestamp: datetime
    start_time: float
    end_time: float
    
    class Config:
        from_attributes = True


async def create_pdf_transcription(lecture_id: int, pdf_text: str, db: Session):
    """
    Helper function to create a transcription at start_time=0 with PDF text
    
    Args:
        lecture_id: ID of the lecture
        pdf_text: Extracted text from PDF
        db: Database session
    """
    try:
        # Check if a transcription at start_time=0 already exists
        existing = db.query(Transcription).filter(
            Transcription.lecture_id == lecture_id,
            Transcription.start_time == 0.0
        ).first()
        
        if existing:
            # Update existing transcription
            existing.text = pdf_text
            existing.end_time = 0.0
            db.commit()
            db.refresh(existing)
            transcription_id = existing.id
            logger.info(f"📝 Updated existing PDF transcription at start_time=0 for lecture {lecture_id}")
        else:
            # Create new transcription at start_time=0
            pdf_transcription = Transcription(
                lecture_id=lecture_id,
                text=pdf_text,
                start_time=0.0,
                end_time=0.0
            )
            db.add(pdf_transcription)
            db.commit()
            db.refresh(pdf_transcription)
            transcription_id = pdf_transcription.id
            logger.info(f"📝 Created PDF transcription at start_time=0 for lecture {lecture_id}")
        
        # Broadcast via WebSocket
        await manager.broadcast({
            "type": "transcription",
            "data": {
                "id": transcription_id,
                "lecture_id": lecture_id,
                "text": pdf_text[:100] + "..." if len(pdf_text) > 100 else pdf_text,
                "start_time": 0.0,
                "end_time": 0.0
            }
        }, lecture_id)
        
        logger.info(f"✅ PDF text added as transcription at start_time=0 for lecture {lecture_id}")
        
    except Exception as e:
        logger.error(f"Error creating PDF transcription: {e}")
        db.rollback()
        raise


@router.post("/start", response_model=LectureResponse)
async def start_lecture(lecture: LectureCreate, db: Session = Depends(get_db)):
    """Start a new lecture session"""
    new_lecture = Lecture(
        professor_id=lecture.professor_id,
        title=lecture.title,
        description=lecture.description,
        materials=lecture.materials,
        status=LectureStatus.ACTIVE
    )
    db.add(new_lecture)
    db.commit()
    db.refresh(new_lecture)
    
    # Register lecture with Whisper service
    from app.services.whisper_service import whisper_service
    whisper_service.start_lecture(new_lecture.id)
    print(f"✅ Lecture {new_lecture.id} ready to receive audio from frontend")
    
    # Extract PDF text if materials contains a PDF URL
    if lecture.materials:
        from app.services.pdf_service import pdf_service
        if pdf_service.is_pdf_url(lecture.materials):
            logger.info(f"📄 Detected PDF URL in materials, extracting text...")
            pdf_text = pdf_service.extract_text_from_url(lecture.materials)
            if pdf_text:
                await create_pdf_transcription(new_lecture.id, pdf_text, db)
                logger.info(f"✅ PDF text extracted and added as transcription at start_time=0")
            else:
                logger.warning(f"⚠️ Failed to extract text from PDF URL: {lecture.materials}")
    
    return new_lecture


@router.post("/{lecture_id}/stop", response_model=LectureResponse)
async def stop_lecture(lecture_id: int, db: Session = Depends(get_db)):
    """Stop an active lecture session"""
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    
    lecture.status = LectureStatus.ENDED
    lecture.end_time = datetime.utcnow()
    db.commit()
    db.refresh(lecture)
    
    # Stop Whisper transcription service
    from app.services.whisper_service import whisper_service
    whisper_service.stop_lecture(lecture_id)
    print(f"✅ Stopped transcription for lecture {lecture_id}")
    
    # Notify connected clients
    await manager.broadcast({
        "type": "lecture_ended",
        "lecture_id": lecture_id
    }, lecture_id)
    
    return lecture


@router.get("/{lecture_id}", response_model=LectureResponse)
async def get_lecture(lecture_id: int, db: Session = Depends(get_db)):
    """Get lecture details"""
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return lecture


@router.get("/{lecture_id}/transcriptions", response_model=List[TranscriptionResponse])
async def get_transcriptions(lecture_id: int, db: Session = Depends(get_db)):
    """Get all transcriptions for a lecture"""
    transcriptions = db.query(Transcription).filter(
        Transcription.lecture_id == lecture_id
    ).order_by(Transcription.start_time).all()
    return transcriptions


@router.post("/{lecture_id}/transcription")
async def receive_transcription(
    lecture_id: int,
    transcription_data: dict,
    db: Session = Depends(get_db)
):
    """
    Receive transcription from frontend (use-whisper library)
    """
    try:
        text = transcription_data.get('text', '')
        segments = transcription_data.get('segments', [])
        
        if not text:
            return {"status": "skipped", "reason": "empty_text"}
        
        # Calculate timing (use segment timing if available)
        lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
        if not lecture:
            raise HTTPException(status_code=404, detail="Lecture not found")
        
        elapsed = (datetime.utcnow() - lecture.start_time).total_seconds()
        
        # If we have segments with timing, use them
        if segments and len(segments) > 0:
            for segment in segments:
                seg_text = segment.get('text', '').strip()
                if seg_text:
                    start_time = segment.get('start', elapsed - 2.0)
                    end_time = segment.get('end', elapsed)
                    
                    # Create transcription
                    transcription = Transcription(
                        lecture_id=lecture_id,
                        text=seg_text,
                        start_time=start_time,
                        end_time=end_time
                    )
                    db.add(transcription)
                    db.commit()
                    db.refresh(transcription)
                    logger.info(f"📝 Transcription saved: ID={transcription.id}, text='{seg_text[:30]}...'")
                    
                    # Broadcast via WebSocket
                    await manager.broadcast({
                        "type": "transcription",
                        "data": {
                            "id": transcription.id,
                            "lecture_id": lecture_id,
                            "text": seg_text,
                            "start_time": start_time,
                            "end_time": end_time
                        }
                    }, lecture_id)
                    logger.info(f"📡 Broadcasted transcription {transcription.id}")
        else:
            # No segments, save as single block
            start_time = max(0, elapsed - 2.0)
            end_time = elapsed
            
            transcription = Transcription(
                lecture_id=lecture_id,
                text=text,
                start_time=start_time,
                end_time=end_time
            )
            db.add(transcription)
            db.commit()
            db.refresh(transcription)
            logger.info(f"📝 Transcription saved: ID={transcription.id}, text='{text[:30]}...'")
            
            # Broadcast via WebSocket
            await manager.broadcast({
                "type": "transcription",
                "data": {
                    "id": transcription.id,
                    "lecture_id": lecture_id,
                    "text": text,
                    "start_time": start_time,
                    "end_time": end_time
                }
            }, lecture_id)
            logger.info(f"📡 Broadcasted transcription {transcription.id}")
        
        return {"status": "success", "lecture_id": lecture_id}
        
    except Exception as e:
        logger.error(f"Error receiving transcription: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{lecture_id}/audio-raw")
async def upload_audio_raw(lecture_id: int, request: Request, db: Session = Depends(get_db)):
    """Receive raw audio data from frontend"""
    try:
        audio_data = await request.body()
        
        if not audio_data:
            raise HTTPException(status_code=400, detail="No audio data received")
        
        from app.services.whisper_service import whisper_service
        await whisper_service.process_audio_chunk(lecture_id, audio_data)
        
        return {"status": "success", "size": len(audio_data)}
    except Exception as e:
        logger.error(f"Error receiving audio: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{lecture_id}/upload-pdf")
async def upload_pdf(
    lecture_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Upload a PDF file and extract text as transcription at start_time=0
    
    This allows professors to upload PDF lecture materials that will be used
    as context for the LLM when answering student questions.
    """
    try:
        # Verify lecture exists
        lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
        if not lecture:
            raise HTTPException(status_code=404, detail="Lecture not found")
        
        # Check if file is PDF
        if not file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="File must be a PDF")
        
        # Read PDF file content
        pdf_content = await file.read()
        if len(pdf_content) == 0:
            raise HTTPException(status_code=400, detail="PDF file is empty")
        
        # Extract text from PDF
        from app.services.pdf_service import pdf_service
        pdf_text = pdf_service.extract_text_from_file(pdf_content)
        
        if not pdf_text:
            raise HTTPException(status_code=500, detail="Failed to extract text from PDF")
        
        # Create transcription at start_time=0
        await create_pdf_transcription(lecture_id, pdf_text, db)
        
        # Update lecture materials field with filename
        if lecture.materials:
            lecture.materials = f"{lecture.materials}; PDF: {file.filename}"
        else:
            lecture.materials = f"PDF: {file.filename}"
        db.commit()
        
        logger.info(f"✅ PDF uploaded and text extracted for lecture {lecture_id}: {file.filename}")
        
        return {
            "status": "success",
            "lecture_id": lecture_id,
            "filename": file.filename,
            "text_length": len(pdf_text),
            "message": f"PDF text extracted and added as transcription at start_time=0"
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error uploading PDF: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to upload PDF: {str(e)}")


@router.websocket("/{lecture_id}/ws")
async def websocket_endpoint(websocket: WebSocket, lecture_id: int):
    """WebSocket endpoint for real-time updates"""
    await manager.connect(websocket, lecture_id)
    try:
        while True:
            # Keep connection alive and receive any client messages
            data = await websocket.receive_text()
            logger.debug(f"📨 WebSocket received from client: {data}")
            # Echo back for heartbeat
            await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        logger.info(f"🔌 WebSocket disconnect event for lecture {lecture_id}")
        manager.disconnect(websocket, lecture_id)
    except Exception as e:
        logger.error(f"❌ WebSocket error for lecture {lecture_id}: {e}")
        manager.disconnect(websocket, lecture_id)


@router.get("/", response_model=List[LectureResponse])
async def list_lectures(db: Session = Depends(get_db)):
    """List all lectures"""
    lectures = db.query(Lecture).order_by(Lecture.start_time.desc()).all()
    return lectures


@router.post("/demo/create")
async def create_demo_lecture(db: Session = Depends(get_db)):
    """
    Create a demo lecture (ID 999) using dummy_lec.txt
    Each line corresponds to 10 seconds of lecture time
    """
    import os
    
    try:
        # Read dummy lecture text
        dummy_file = os.path.join(os.path.dirname(__file__), "..", "..", "..", "dummy_lec.txt")
        
        if not os.path.exists(dummy_file):
            raise HTTPException(status_code=404, detail="dummy_lec.txt not found")
        
        with open(dummy_file, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        # Check if lecture 999 already exists
        demo_lecture = db.query(Lecture).filter(Lecture.id == 999).first()
        
        if demo_lecture:
            # Delete existing transcriptions and questions (will cascade)
            db.query(Transcription).filter(Transcription.lecture_id == 999).delete()
            db.query(Question).filter(Question.lecture_id == 999).delete()
            db.commit()
            logger.info(f"🗑️ Cleared existing data for demo lecture 999")
        else:
            # Delete any lectures with id >= 999 or professor_id="demo_professor" (cleanup)
            demo_lectures_to_delete = db.query(Lecture).filter(
                (Lecture.professor_id == "demo_professor") | (Lecture.id >= 999)
            ).all()
            
            for lecture in demo_lectures_to_delete:
                db.delete(lecture)
                logger.info(f"🗑️ Deleted lecture {lecture.id}")
            
            db.commit()
            
            # Create new demo lecture with ID 999 using ORM to avoid enum issues
            demo_lecture = Lecture(
                id=999,
                professor_id='demo_professor',
                title='Demo Lecture: Brain-Inspired AI (뇌 기반 인공지능)',
                description='Demo lecture about brain-inspired artificial intelligence and neuroscience. This lecture discusses how biological neural networks differ from artificial ones and explores future directions in AI research.',
                start_time=datetime(2024, 1, 15, 14, 0, 0),
                end_time=datetime(2024, 1, 15, 15, 56, 40),
                status=LectureStatus.ENDED,
                materials='Brain-Inspired AI, Neural Networks, Reinforcement Learning, Neuroscience'
            )
            db.add(demo_lecture)
            db.commit()
            db.refresh(demo_lecture)
            
            if not demo_lecture:
                raise HTTPException(status_code=500, detail="Failed to create demo lecture with ID 999")
            
            logger.info(f"✅ Created new demo lecture 999")
        
        # Create transcriptions - each line = 10 seconds
        transcription_count = 0
        logger.info(f"📝 Creating transcriptions from {len(lines)} lines...")
        
        for i, line in enumerate(lines):
            line_text = line.strip()
            if not line_text:  # Skip empty lines
                continue
            
            start_time = i * 10.0  # Each line is 10 seconds
            end_time = (i + 1) * 10.0
            
            transcription = Transcription(
                lecture_id=999,
                text=line_text,
                start_time=start_time,
                end_time=end_time,
                timestamp=demo_lecture.start_time
            )
            db.add(transcription)
            transcription_count += 1
        
        db.commit()
        
        # Verify transcriptions were created
        actual_count = db.query(Transcription).filter(Transcription.lecture_id == 999).count()
        logger.info(f"✅ Created demo lecture 999 with {transcription_count} transcriptions")
        logger.info(f"✅ Verified {actual_count} transcriptions in database")
        
        return {
            "status": "success",
            "lecture_id": 999,
            "title": demo_lecture.title,
            "transcriptions_created": actual_count,
            "total_lines_processed": len(lines),
            "duration_seconds": actual_count * 10,
            "duration_minutes": (actual_count * 10) / 60,
            "message": f"Demo lecture created successfully with {actual_count} transcriptions"
        }
        
    except Exception as e:
        db.rollback()
        logger.error(f"❌ Error creating demo lecture: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to create demo lecture: {str(e)}")


@router.delete("/demo/delete")
async def delete_demo_lecture(db: Session = Depends(get_db)):
    """
    Completely delete demo lecture (ID 999) and all related data
    Uses raw SQL to avoid enum validation issues
    """
    try:
        # Count related data before deletion
        transcription_count = db.query(Transcription).filter(Transcription.lecture_id == 999).count()
        question_count = db.query(Question).filter(Question.lecture_id == 999).count()
        
        # Delete using raw SQL to avoid enum validation
        # First delete related data (foreign key constraints)
        db.execute(text("DELETE FROM answers WHERE question_id IN (SELECT id FROM questions WHERE lecture_id = 999)"))
        db.execute(text("DELETE FROM questions WHERE lecture_id = 999"))
        db.execute(text("DELETE FROM transcriptions WHERE lecture_id = 999"))
        db.execute(text("DELETE FROM quizzes WHERE lecture_id = 999"))
        
        # Finally delete the lecture itself
        result = db.execute(text("DELETE FROM lectures WHERE id = 999"))
        db.commit()
        
        deleted = result.rowcount > 0
        
        logger.info(f"🗑️ Deleted demo lecture 999 with {transcription_count} transcriptions and {question_count} questions")
        
        return {
            "status": "success",
            "lecture_id": 999,
            "deleted": deleted,
            "transcriptions_deleted": transcription_count,
            "questions_deleted": question_count,
            "message": "Demo lecture completely deleted" if deleted else "Demo lecture did not exist"
        }
        
    except Exception as e:
        db.rollback()
        logger.error(f"❌ Error deleting demo lecture: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to delete demo lecture: {str(e)}")


@router.delete("/demo/reset-questions")
async def reset_demo_questions(db: Session = Depends(get_db)):
    """
    Reset all questions for demo lecture (ID 999)
    This deletes all questions and their answers
    """
    try:
        # Check if demo lecture exists
        demo_lecture = db.query(Lecture).filter(Lecture.id == 999).first()
        if not demo_lecture:
            raise HTTPException(status_code=404, detail="Demo lecture not found. Create it first using POST /demo/create")
        
        # Count existing questions
        question_count = db.query(Question).filter(Question.lecture_id == 999).count()
        
        # Delete all questions for lecture 999 (answers will cascade delete)
        db.query(Question).filter(Question.lecture_id == 999).delete()
        db.commit()
        
        logger.info(f"🗑️ Reset demo lecture: deleted {question_count} questions")
        
        return {
            "status": "success",
            "lecture_id": 999,
            "questions_deleted": question_count,
            "message": f"Successfully deleted {question_count} questions from demo lecture"
        }
        
    except Exception as e:
        db.rollback()
        logger.error(f"❌ Error resetting demo questions: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to reset questions: {str(e)}")


@router.post("/demo/activate")
async def activate_demo_lecture(db: Session = Depends(get_db)):
    """
    Activate demo lecture (ID 999) - change status to ACTIVE
    If lecture doesn't exist, returns 404 with clear message
    """
    try:
        # First check if lecture 999 exists
        demo_lecture = db.query(Lecture).filter(Lecture.id == 999).first()
        
        if not demo_lecture:
            logger.warning("⚠️ Demo lecture 999 not found")
            raise HTTPException(
                status_code=404, 
                detail="Demo lecture not found. Please create it first using POST /api/lectures/demo/create"
            )
        
        # Now activate the lecture using raw SQL to avoid enum issues
        # Note: LectureStatus.ACTIVE.value is "active" (lowercase)
        try:
            result = db.execute(text("UPDATE lectures SET status = 'active' WHERE id = 999"))
            db.commit()
            
            if result.rowcount > 0:
                logger.info("✅ Demo lecture 999 activated (status -> ACTIVE)")
                return {
                    "status": "success",
                    "lecture_id": 999,
                    "new_status": "ACTIVE",
                    "message": "Demo lecture activated successfully"
                }
            else:
                # This shouldn't happen if we checked above, but just in case
                logger.error("⚠️ UPDATE query returned 0 rows even though lecture exists")
                raise HTTPException(
                    status_code=500, 
                    detail="Failed to update lecture status: UPDATE returned 0 rows"
                )
                
        except HTTPException:
            raise
        except Exception as update_error:
            db.rollback()
            logger.error(f"❌ Error updating lecture status: {str(update_error)}", exc_info=True)
            raise HTTPException(
                status_code=500, 
                detail=f"Failed to update lecture status: {str(update_error)}"
            )
        
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        db.rollback()
        logger.error(f"❌ Error activating demo lecture: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to activate demo lecture: {str(e)}")


@router.get("/demo/status")
async def get_demo_status(db: Session = Depends(get_db)):
    """
    Get status of demo lecture (ID 999)
    Shows if it exists, transcription count, question count
    """
    try:
        demo_lecture = db.query(Lecture).filter(Lecture.id == 999).first()
        
        if not demo_lecture:
            return {
                "exists": False,
                "message": "Demo lecture not found. Create it using POST /lectures/demo/create"
            }
        
        transcription_count = db.query(Transcription).filter(Transcription.lecture_id == 999).count()
        question_count = db.query(Question).filter(Question.lecture_id == 999).count()
        
        return {
            "exists": True,
            "lecture_id": 999,
            "title": demo_lecture.title,
            "status": demo_lecture.status.value,
            "start_time": demo_lecture.start_time.isoformat(),
            "end_time": demo_lecture.end_time.isoformat() if demo_lecture.end_time else None,
            "transcriptions": transcription_count,
            "questions": question_count,
            "professor_id": demo_lecture.professor_id
        }
        
    except Exception as e:
        logger.error(f"❌ Error getting demo status: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to get demo status: {str(e)}")

