from sqlalchemy import Column, Integer, String, DateTime, Enum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum
from app.database import Base


class LectureStatus(enum.Enum):
    ACTIVE = "active"
    ENDED = "ended"
    PAUSED = "paused"


class Lecture(Base):
    __tablename__ = "lectures"
    
    id = Column(Integer, primary_key=True, index=True)
    professor_id = Column(String, nullable=False)
    title = Column(String, nullable=False)
    description = Column(String, nullable=True)
    start_time = Column(DateTime, default=datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    status = Column(Enum(LectureStatus, native_enum=False, length=10, values_callable=lambda obj: [e.name for e in obj]), default=LectureStatus.ACTIVE)
    materials = Column(String, nullable=True)  # JSON string or file path
    
    # Relationships
    transcriptions = relationship("Transcription", back_populates="lecture", cascade="all, delete-orphan")
    questions = relationship("Question", back_populates="lecture", cascade="all, delete-orphan")
    quizzes = relationship("Quiz", back_populates="lecture", cascade="all, delete-orphan")

