from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.database import get_db
from app.models.question import Question
from app.models.lecture import Lecture, LectureStatus
from app.services.openai_service import process_question
from datetime import datetime
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

# Import WebSocket manager from lectures module
def get_ws_manager():
    from app.api.lectures import manager
    return manager


@router.post("/test-websocket/{lecture_id}")
async def test_websocket_broadcast(lecture_id: int):
    """
    Test endpoint to manually trigger a WebSocket broadcast
    Use this to verify WebSocket connections are working
    """
    manager = get_ws_manager()
    
    logger.info(f"🧪 Testing WebSocket broadcast for lecture {lecture_id}")
    
    # Check active connections
    if lecture_id in manager.active_connections:
        count = len(manager.active_connections[lecture_id])
        logger.info(f"   Found {count} active connections")
    else:
        logger.warning(f"   No active connections for lecture {lecture_id}")
        return {
            "status": "no_connections",
            "message": f"No active WebSocket connections for lecture {lecture_id}"
        }
    
    # Send test broadcast
    await manager.broadcast({
        "type": "new_question",
        "question_id": 9999,
        "lecture_id": lecture_id,
        "test": True,
        "message": "This is a test broadcast"
    }, lecture_id)
    
    logger.info(f"✅ Test broadcast sent")
    
    return {
        "status": "success",
        "connections": len(manager.active_connections.get(lecture_id, [])),
        "message": "Test broadcast sent to all connections"
    }


@router.post("/test-question")
async def test_question(
    question_text: str,
    student_name: str = "Test Student",
    db: Session = Depends(get_db)
):
    """
    Test endpoint to simulate a student question
    """
    # Find active lecture
    lecture = db.query(Lecture).filter(
        Lecture.status == LectureStatus.ACTIVE
    ).order_by(Lecture.start_time.desc()).first()
    
    if not lecture:
        raise HTTPException(status_code=404, detail="No active lecture found")
    
    # Calculate lecture time
    lecture_time = (datetime.utcnow() - lecture.start_time).total_seconds()
    
    # Create question record
    question = Question(
        lecture_id=lecture.id,
        student_id="test_user",
        student_name=student_name,
        question_text=question_text,
        lecture_time=lecture_time
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    
    # Process question with LLM (this will also broadcast WebSocket notification)
    result = await process_question(question.id, db)
    
    return {
        "status": "success",
        "question_id": question.id,
        "result": result
    }


class StudentQuestionRequest(BaseModel):
    """Request body for student question submission"""
    lecture_id: int
    student_name: str
    question_text: str


@router.post("/student-question")
async def submit_student_question(
    request: StudentQuestionRequest,
    db: Session = Depends(get_db)
):
    """
    Endpoint for students to submit questions via HTTP POST with JSON body
    """
    # Verify lecture exists and is active
    lecture = db.query(Lecture).filter(
        Lecture.id == request.lecture_id,
        Lecture.status == LectureStatus.ACTIVE
    ).first()
    
    if not lecture:
        raise HTTPException(status_code=404, detail="No active lecture found with this ID")
    
    # Calculate lecture time
    lecture_time = (datetime.utcnow() - lecture.start_time).total_seconds()
    
    # Create question record
    question = Question(
        lecture_id=lecture.id,
        student_id=f"student_{request.student_name.lower().replace(' ', '_')}",
        student_name=request.student_name,
        question_text=request.question_text,
        lecture_time=lecture_time
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    
    # Process question with LLM (this will also broadcast WebSocket notification)
    result = await process_question(question.id, db)
    
    logger.info(f"✅ Question submitted: {question.id} from {request.student_name}")
    
    return {
        "status": "success",
        "question_id": question.id,
        "result": result
    }

