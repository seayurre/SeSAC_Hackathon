from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime
from app.database import get_db
from app.models.question import Question
from app.models.answer import Answer, AnswerType

router = APIRouter()


class QuestionResponse(BaseModel):
    id: int
    lecture_id: int
    student_id: str
    student_name: str
    question_text: str
    timestamp: datetime
    lecture_time: float
    context: Optional[str] = None
    is_filtered: bool
    filter_reason: Optional[str] = None
    notified_professor: bool
    
    class Config:
        from_attributes = True


class AnswerResponse(BaseModel):
    id: int
    question_id: int
    answer_text: str
    answer_type: str
    timestamp: datetime
    sent_to_student: bool
    
    class Config:
        from_attributes = True


class QuestionWithAnswers(BaseModel):
    question: QuestionResponse
    answers: List[AnswerResponse]


class ProfessorAnswerRequest(BaseModel):
    answer_text: str


@router.get("/lecture/{lecture_id}", response_model=List[QuestionWithAnswers])
async def get_lecture_questions(lecture_id: int, db: Session = Depends(get_db)):
    """Get all questions for a specific lecture with their answers"""
    questions = db.query(Question).filter(
        Question.lecture_id == lecture_id
    ).order_by(Question.timestamp.desc()).all()
    
    result = []
    for question in questions:
        answers = db.query(Answer).filter(
            Answer.question_id == question.id
        ).order_by(Answer.timestamp).all()
        
        result.append({
            "question": question,
            "answers": answers
        })
    
    return result


@router.get("/{question_id}", response_model=QuestionWithAnswers)
async def get_question(question_id: int, db: Session = Depends(get_db)):
    """Get a specific question with its answers"""
    question = db.query(Question).filter(Question.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    
    answers = db.query(Answer).filter(
        Answer.question_id == question_id
    ).order_by(Answer.timestamp).all()
    
    return {
        "question": question,
        "answers": answers
    }


@router.post("/{question_id}/answer")
async def professor_answer(
    question_id: int,
    answer_request: ProfessorAnswerRequest,
    db: Session = Depends(get_db)
):
    """Professor manually answers a question"""
    question = db.query(Question).filter(Question.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    
    # Create professor answer
    answer = Answer(
        question_id=question_id,
        answer_text=answer_request.answer_text,
        answer_type=AnswerType.PROFESSOR
    )
    db.add(answer)
    db.commit()
    db.refresh(answer)
    
    # Mark as sent (student will fetch via API)
    answer.sent_to_student = True
    db.commit()
    
    return {
        "status": "success",
        "answer_id": answer.id,
        "message": "Answer sent to student"
    }


@router.get("/lecture/{lecture_id}/filtered")
async def get_filtered_questions(lecture_id: int, db: Session = Depends(get_db)):
    """Get only the filtered (important) questions for professor review"""
    questions = db.query(Question).filter(
        Question.lecture_id == lecture_id,
        Question.is_filtered == True
    ).order_by(Question.timestamp.desc()).all()
    
    return questions


@router.get("/student/{student_name}/lecture/{lecture_id}")
async def get_student_questions(
    student_name: str,
    lecture_id: int,
    db: Session = Depends(get_db)
):
    """Get all questions and answers for a specific student in a lecture"""
    # Find questions by student name (normalized)
    student_id_pattern = f"student_{student_name.lower().replace(' ', '_')}"
    
    questions = db.query(Question).filter(
        Question.lecture_id == lecture_id,
        Question.student_id == student_id_pattern
    ).order_by(Question.timestamp.desc()).all()
    
    result = []
    for question in questions:
        answers = db.query(Answer).filter(
            Answer.question_id == question.id
        ).order_by(Answer.timestamp).all()
        
        result.append({
            "question": question,
            "answers": answers
        })
    
    return result

