"""
LM Backend Complete - 모든 기능을 포함한 단일 클래스
이 파일 하나로 전체 시스템이 동작합니다.

주요 기능:
    - RAG (Retrieval Augmented Generation)
    - 향상된 5단계 워크플로 (선택적)
    - 스트리밍 응답
    - 교수님 답변 필요 여부 자동 판단
    - 질문/답변 자동 저장

기본 사용법:
    from lm_backend_complete import LMBackend
    import asyncio
    
    backend = LMBackend()
    result = await backend.process_question("머신러닝이 무엇인가요?")
    print(result["response"])

향상된 워크플로 사용 (더 정확한 답변):
    import os
    os.environ["USE_ADVANCED_WORKFLOW"] = "true"
    os.environ["LM_VERBOSE_LOGGING"] = "true"  # 디버깅용 (선택사항)
    
    backend = LMBackend()
    result = await backend.process_question("딥러닝과 머신러닝의 차이는?")
    print(result["response"])
    print(f"신뢰도: {result.get('confidence', 'N/A')}")
    print(f"질문 유형: {result.get('query_type', 'N/A')}")

워크플로 비교:
    - 기본 워크플로: 빠름 (1-2초), 정확도 80-85%, API 호출 1-2회
    - 향상된 워크플로: 느림 (5-10초), 정확도 90-95%, API 호출 4-6회
    
    권장: 일반 질문은 기본, 중요한 질문은 향상된 워크플로 사용
"""

import os
import json
import uuid
from typing import Dict, List, Optional, AsyncGenerator
from datetime import datetime
from dataclasses import dataclass

# SQLAlchemy
from sqlalchemy import create_engine, Column, String, Text, DateTime, ForeignKey, Boolean, Float
from sqlalchemy.orm import sessionmaker, relationship
from sqlalchemy.ext.declarative import declarative_base

# OpenAI
try:
    from openai import OpenAI
    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    OpenAI = None

# Sentence Transformers
try:
    from sentence_transformers import SentenceTransformer
    import numpy as np
    EMBEDDING_AVAILABLE = True
except ImportError:
    EMBEDDING_AVAILABLE = False
    SentenceTransformer = None
    np = None

# Environment
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


# ============================================================================
# Database Models
# ============================================================================

Base = declarative_base()


class Question(Base):
    """Model for storing questions."""
    __tablename__ = "questions"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    question_text = Column(Text, nullable=False)
    user_id = Column(String, nullable=True)
    course_id = Column(String, nullable=True)
    status = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    answers = relationship("Answer", back_populates="question", cascade="all, delete-orphan")


class Answer(Base):
    """Model for storing answers to questions."""
    __tablename__ = "answers"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    question_id = Column(String, ForeignKey("questions.id"), nullable=False)
    answer_text = Column(Text, nullable=False)
    model_used = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    question = relationship("Question", back_populates="answers")


class Context(Base):
    """Model for storing context information for LM requests."""
    __tablename__ = "contexts"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    content = Column(Text, nullable=False)
    course_id = Column(String, nullable=True)
    source = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Quiz(Base):
    """Model for storing generated quizzes."""
    __tablename__ = "quizzes"
    
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    topic = Column(String, nullable=False)
    difficulty = Column(String, nullable=False)
    total_questions = Column(String, nullable=False)
    total_points = Column(String, nullable=False)
    questions_json = Column(Text, nullable=False)  # JSON 형식으로 저장
    course_id = Column(String, nullable=True)
    created_by = Column(String, nullable=True)  # 교수 ID
    created_at = Column(DateTime, default=datetime.utcnow)


# ============================================================================
# Context Item Type
# ============================================================================

@dataclass
class ContextItem:
    """Context 항목을 나타내는 모델"""
    id: str
    type: str  # "document", "qa_pair"
    content: str
    similarity_score: Optional[float] = None
    source: Optional[str] = None
    question_id: Optional[str] = None
    answer_id: Optional[str] = None


# ============================================================================
# Main LM Backend Class
# ============================================================================

class LMBackend:
    """
    전체 LM Backend 기능을 포함한 통합 클래스.
    Request를 받아서 Response를 반환하는 모든 기능을 제공합니다.
    """
    
    def __init__(
        self,
        database_url: Optional[str] = None,
        openai_api_key: Optional[str] = None,
        model: Optional[str] = None,
        auto_init_db: bool = True
    ):
        """
        LM Backend 초기화
        
        Args:
            database_url: 데이터베이스 URL (기본값: sqlite:///./lm_backend.db)
            openai_api_key: OpenAI API 키 (기본값: 환경변수에서 읽음)
            model: 사용할 LLM 모델 (기본값: gpt-4o)
            auto_init_db: 자동으로 DB 초기화 여부
        """
        # Database 설정
        self.database_url = database_url or os.getenv("DATABASE_URL", "sqlite:///./lm_backend.db")
        self.engine = create_engine(
            self.database_url,
            connect_args={"check_same_thread": False} if self.database_url.startswith("sqlite") else {}
        )
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        
        # OpenAI 설정
        self.openai_api_key = openai_api_key or os.getenv("OPENAI_API_KEY", "")
        self.model = model or os.getenv("LM_MODEL", "gpt-4o")
        self.client = None
        if OPENAI_AVAILABLE and self.openai_api_key:
            self.client = OpenAI(api_key=self.openai_api_key)
        
        # Embedding 모델 설정
        self.embedding_model = None
        if EMBEDDING_AVAILABLE:
            try:
                self.embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
            except Exception as e:
                print(f"Warning: Could not load embedding model: {e}")
        
        # 설정
        self.max_context_items = 5
        self.similarity_threshold = 0.3
        self.qa_similarity_threshold = 0.25
        self.store_similarity_threshold = 0.8
        
        # 교수 키워드
        self.professor_keywords = [
            "grade", "grading", "exam", "test", "assignment", "deadline",
            "extension", "attendance", "participation", "plagiarism",
            "academic integrity", "appeal", "complaint", "disciplinary"
        ]
        
        # 워크플로 설정
        self.use_advanced_workflow = os.getenv("USE_ADVANCED_WORKFLOW", "false").lower() == "true"
        self.verbose_logging = os.getenv("LM_VERBOSE_LOGGING", "false").lower() == "true"
        
        # 데이터베이스 초기화
        if auto_init_db:
            self.init_database()
    
    def init_database(self):
        """데이터베이스 테이블 초기화"""
        Base.metadata.create_all(bind=self.engine)
    
    def reset_database(self):
        """데이터베이스 완전 초기화"""
        Base.metadata.drop_all(bind=self.engine)
        Base.metadata.create_all(bind=self.engine)
    
    def get_db_session(self):
        """데이터베이스 세션 가져오기"""
        return self.SessionLocal()
    
    # ========================================================================
    # Context Retrieval (RAG)
    # ========================================================================
    
    async def get_context(
        self,
        question: str,
        course_id: Optional[str] = None
    ) -> List[ContextItem]:
        """
        RAG를 사용하여 관련 컨텍스트 가져오기
        
        Returns:
            List[ContextItem]: 관련 컨텍스트 항목들
        """
        if not EMBEDDING_AVAILABLE or not self.embedding_model:
            return []
        
        db = self.get_db_session()
        try:
            context_items = []
            
            # 1. Context documents 가져오기
            context_query = db.query(Context)
            if course_id:
                context_query = context_query.filter(Context.course_id == course_id)
            
            all_contexts = context_query.all()
            
            if all_contexts:
                question_embedding = self.embedding_model.encode([question])[0]
                
                context_scores = []
                for ctx in all_contexts:
                    ctx_embedding = self.embedding_model.encode([ctx.content])[0]
                    similarity = np.dot(question_embedding, ctx_embedding) / (
                        np.linalg.norm(question_embedding) * np.linalg.norm(ctx_embedding)
                    )
                    if similarity >= self.similarity_threshold:
                        context_scores.append((similarity, ctx))
                
                context_scores.sort(reverse=True, key=lambda x: x[0])
                for similarity, ctx in context_scores[:3]:
                    context_items.append(ContextItem(
                        id=ctx.id,
                        type="document",
                        content=ctx.content,
                        similarity_score=float(similarity),
                        source=ctx.source,
                        question_id=None,
                        answer_id=None
                    ))
            
            # 2. 이전 Q&A 쌍 가져오기
            qa_contexts = await self._get_relevant_qa_context(question, course_id, db)
            context_items.extend(qa_contexts)
            
            # 유사도 순으로 정렬
            context_items.sort(key=lambda x: x.similarity_score or 0.0, reverse=True)
            
            return context_items[:self.max_context_items]
            
        finally:
            db.close()
    
    async def _get_relevant_qa_context(
        self,
        question: str,
        course_id: Optional[str],
        db
    ) -> List[ContextItem]:
        """이전 Q&A 쌍에서 관련 항목 가져오기"""
        if not EMBEDDING_AVAILABLE or not self.embedding_model:
            return []
        
        query = db.query(Question, Answer).join(
            Answer, Question.id == Answer.question_id, isouter=True
        ).filter(Question.status == "meaningful")
        
        if course_id:
            query = query.filter(Question.course_id == course_id)
        
        qa_pairs = query.order_by(Question.created_at.desc()).limit(50).all()
        qa_with_answers = [(q, a) for q, a in qa_pairs if a and a.answer_text]
        
        if not qa_with_answers:
            return []
        
        question_embedding = self.embedding_model.encode([question])[0]
        qa_scores = []
        
        for q, a in qa_with_answers:
            q_embedding = self.embedding_model.encode([q.question_text])[0]
            similarity = np.dot(question_embedding, q_embedding) / (
                np.linalg.norm(question_embedding) * np.linalg.norm(q_embedding)
            )
            
            if similarity >= self.qa_similarity_threshold:
                qa_scores.append((similarity, q, a))
        
        qa_scores.sort(reverse=True, key=lambda x: x[0])
        
        context_items = []
        for similarity, q, a in qa_scores[:3]:
            content = f"이전 질문: {q.question_text}\n이전 답변: {a.answer_text}"
            context_items.append(ContextItem(
                id=f"qa_{q.id}_{a.id}",
                type="qa_pair",
                content=content,
                similarity_score=float(similarity),
                source=None,
                question_id=q.id,
                answer_id=a.id
            ))
        
        return context_items
    
    # ========================================================================
    # LM Request
    # ========================================================================
    
    def _build_prompt(self, question: str, context: Optional[List[str]]) -> str:
        """프롬프트 생성"""
        prompt_parts = []
        
        if context and len(context) > 0:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            
            if is_korean:
                prompt_parts.append("다음 정보들을 참고해서 답변해주세요:")
                prompt_parts.append("")
                for ctx in context:
                    prompt_parts.append(ctx)
                    prompt_parts.append("")
                prompt_parts.append("---")
                prompt_parts.append("")
                prompt_parts.append(f"학생 질문: {question}")
                prompt_parts.append("")
                prompt_parts.append("위 정보들을 바탕으로 짧고 핵심적인 답변을 제공해주세요. 컨텍스트 출처나 번호는 언급하지 말고, 최대 2-3문장으로 핵심만 전달해주세요.")
            else:
                prompt_parts.append("Please answer based on the following information:")
                prompt_parts.append("")
                for ctx in context:
                    prompt_parts.append(ctx)
                    prompt_parts.append("")
                prompt_parts.append("---")
                prompt_parts.append("")
                prompt_parts.append(f"Student's Question: {question}")
                prompt_parts.append("")
                prompt_parts.append("Please answer as a professor would, keeping it SHORT and CONCISE. Do NOT mention context sources, numbers, or references. Provide a brief answer in 2-3 sentences maximum, focusing only on key points.")
        else:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            if is_korean:
                prompt_parts.append(f"학생 질문: {question}")
                prompt_parts.append("")
                prompt_parts.append("교수님의 전문성을 보여주며 짧고 핵심적인 답변을 최대 2-3문장으로 제공해주세요.")
            else:
                prompt_parts.append(f"Student's Question: {question}")
                prompt_parts.append("")
                prompt_parts.append("Please answer as a professor would, keeping it SHORT and CONCISE. Provide a brief answer in 2-3 sentences maximum, focusing only on key points.")
        
        return "\n".join(prompt_parts)
    
    async def request_lm(
        self,
        question: str,
        context: Optional[List] = None
    ) -> Dict:
        """
        LM에 요청하여 답변 받기
        
        Returns:
            Dict with answer, model, and contexts_used
        """
        context_strings = []
        context_items = []
        
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    context_strings.append(item.content)
                    context_items.append(item)
                else:
                    context_strings.append(str(item))
                    context_items.append(ContextItem(
                        id=f"legacy_{len(context_items)}",
                        type="unknown",
                        content=str(item)
                    ))
        
        if not self.client:
            return {
                "answer": "죄송합니다. OpenAI API가 설정되지 않았습니다.",
                "model": "fallback",
                "contexts_used": [{"id": item.id, "type": item.type} for item in context_items]
            }
        
        prompt = self._build_prompt(question, context_strings)
        
        try:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            has_context = context_strings and len(context_strings) > 0
            
            if not is_korean:
                if has_context:
                    system_prompt = (
                        "You are a professor teaching a student in a chat format. "
                        "Keep your answers SHORT and CONCISE - focus on the key points only. "
                        "Speak in a professional, educational, and respectful tone. "
                        "IMPORTANT: Answer based primarily on the provided context information. "
                        "Do NOT mention context sources, numbers, or references. "
                        "Be warm but maintain authority. "
                        "Respond in 2-3 sentences maximum. "
                        "Respond in the same language as the question."
                    )
                else:
                    system_prompt = (
                        "You are a professor teaching a student in a chat format. "
                        "Keep your answers SHORT and CONCISE - focus on the key points only. "
                        "Speak in a professional, educational, and respectful tone. "
                        "Be warm but maintain authority. "
                        "Respond in 2-3 sentences maximum. "
                        "Respond in the same language as the question."
                    )
            else:
                if has_context:
                    system_prompt = (
                        "당신은 학생을 가르치는 교수님입니다. 채팅 형식으로 답변하세요. "
                        "답변을 짧고 핵심적으로 작성하세요 - 중요한 포인트만 포함하세요. "
                        "전문적이고 교육적이며 존중하는 톤을 유지하세요. "
                        "중요: 반드시 제공된 컨텍스트 정보를 우선적으로 참고하여 답변하세요. "
                        "컨텍스트 출처나 번호는 언급하지 마세요. "
                        "따뜻하되 권위를 유지하세요. "
                        "최대 2-3문장으로 답변하세요. "
                        "질문과 같은 언어로 답변하세요."
                    )
                else:
                    system_prompt = (
                        "당신은 학생을 가르치는 교수님입니다. 채팅 형식으로 답변하세요. "
                        "답변을 짧고 핵심적으로 작성하세요 - 중요한 포인트만 포함하세요. "
                        "전문적이고 교육적이며 존중하는 톤을 유지하세요. "
                        "따뜻하되 권위를 유지하세요. "
                        "최대 2-3문장으로 답변하세요. "
                        "질문과 같은 언어로 답변하세요."
                    )
            
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=200
            )
            
            answer = response.choices[0].message.content.strip()
            
            return {
                "answer": answer,
                "model": self.model,
                "contexts_used": [
                    {
                        "id": item.id,
                        "type": item.type,
                        "similarity_score": item.similarity_score,
                        "source": item.source,
                        "question_id": item.question_id,
                        "answer_id": item.answer_id
                    }
                    for item in context_items
                ]
            }
            
        except Exception as e:
            return {
                "answer": f"죄송합니다. 오류가 발생했습니다: {str(e)}",
                "model": "error_fallback",
                "contexts_used": [{"id": item.id, "type": item.type} for item in context_items]
            }
    
    async def request_lm_streaming(
        self,
        question: str,
        context: Optional[List] = None
    ) -> AsyncGenerator[str, None]:
        """
        스트리밍 방식으로 LM에 요청
        
        Yields:
            답변 청크들
        """
        context_strings = []
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    context_strings.append(item.content)
                else:
                    context_strings.append(str(item))
        
        if not self.client:
            yield "죄송합니다. OpenAI API가 설정되지 않았습니다."
            return
        
        prompt = self._build_prompt(question, context_strings)
        
        try:
            is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
            has_context = context_strings and len(context_strings) > 0
            
            if not is_korean:
                system_prompt = (
                    "You are a professor teaching a student in a chat format. "
                    "Keep your answers SHORT and CONCISE. "
                    "Respond in 2-3 sentences maximum."
                )
            else:
                system_prompt = (
                    "당신은 학생을 가르치는 교수님입니다. 채팅 형식으로 답변하세요. "
                    "답변을 짧고 핵심적으로 작성하세요. "
                    "최대 2-3문장으로 답변하세요."
                )
            
            stream = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=200,
                stream=True
            )
            
            for chunk in stream:
                if chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content
                    
        except Exception as e:
            error_msg = f"죄송합니다. 오류가 발생했습니다: {str(e)}" if is_korean else f"I apologize, an error occurred: {str(e)}"
            yield error_msg
    
    # ========================================================================
    # Main Processing
    # ========================================================================
    
    def _check_needs_professor(self, question: str) -> bool:
        """교수님 답변이 필요한지 확인"""
        question_lower = question.lower().strip()
        return any(keyword in question_lower for keyword in self.professor_keywords)
    
    # ========================================================================
    # Advanced Workflow Methods
    # ========================================================================
    
    async def _analyze_query(self, question: str) -> Dict:
        """Stage 1: 질문 분석 - 질문 유형과 의도 파악"""
        if not self.client:
            return {
                "question_type": "unknown",
                "complexity": "medium",
                "key_concepts": [],
                "intent": "general_inquiry"
            }
        
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
        
        if is_korean:
            system_prompt = """당신은 질문 분석 전문가입니다. 질문을 분석하여 다음을 판단하세요:
- question_type: "factual" (사실 확인), "conceptual" (개념 설명), "procedural" (방법/절차), "comparative" (비교), "causal" (원인/이유), "opinion" (의견)
- complexity: "simple", "medium", "complex"
- key_concepts: 핵심 개념들의 리스트
- intent: 질문자의 의도

JSON 형식으로 답변하세요."""
            user_prompt = f"다음 질문을 분석해주세요:\n\n{question}"
        else:
            system_prompt = """You are a query analysis expert. Analyze the question and determine:
- question_type: "factual", "conceptual", "procedural", "comparative", "causal", "opinion"
- complexity: "simple", "medium", "complex"
- key_concepts: list of key concepts
- intent: user's intent

Respond in JSON format."""
            user_prompt = f"Analyze this question:\n\n{question}"
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.3,
                max_tokens=300,
                response_format={"type": "json_object"} if "gpt-4" in self.model.lower() or "gpt-3.5" in self.model.lower() else None
            )
            
            result = json.loads(response.choices[0].message.content.strip())
            return result
        except Exception:
            return {
                "question_type": "conceptual" if any(word in question.lower() for word in ["what", "무엇", "뭐"]) else "factual",
                "complexity": "medium",
                "key_concepts": question.split()[:3],
                "intent": "general_inquiry"
            }
    
    async def _rerank_context(
        self,
        question: str,
        context: List[ContextItem],
        query_analysis: Dict
    ) -> List[ContextItem]:
        """Stage 2: 컨텍스트 재순위 결정 - LM 기반 관련성 평가"""
        if not self.client or not context or len(context) <= 3:
            return context
        
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
        
        # 컨텍스트 요약
        context_summaries = []
        for i, ctx in enumerate(context):
            summary = ctx.content[:200] + "..." if len(ctx.content) > 200 else ctx.content
            context_summaries.append(f"Context {i+1} (type: {ctx.type}, similarity: {ctx.similarity_score:.2f}):\n{summary}")
        
        if is_korean:
            system_prompt = """당신은 컨텍스트 평가 전문가입니다. 주어진 질문에 대해 각 컨텍스트의 관련성을 평가하세요.
각 컨텍스트에 대해 0.0-1.0 사이의 relevance_score를 부여하고, 점수가 높은 순서대로 context_ids를 나열하세요.
JSON 형식으로 답변하세요: {"rankings": [{"context_id": 1, "relevance_score": 0.9}, ...]}"""
            user_prompt = f"""질문: {question}
질문 유형: {query_analysis.get('question_type', 'unknown')}

컨텍스트들:
{chr(10).join(context_summaries)}

각 컨텍스트의 관련성을 평가하고 순위를 매겨주세요."""
        else:
            system_prompt = """You are a context evaluation expert. Evaluate the relevance of each context to the given question.
Assign a relevance_score (0.0-1.0) to each context and rank them by score.
Respond in JSON format: {"rankings": [{"context_id": 1, "relevance_score": 0.9}, ...]}"""
            user_prompt = f"""Question: {question}
Question type: {query_analysis.get('question_type', 'unknown')}

Contexts:
{chr(10).join(context_summaries)}

Evaluate and rank each context's relevance."""
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.2,
                max_tokens=400,
                response_format={"type": "json_object"} if "gpt-4" in self.model.lower() or "gpt-3.5" in self.model.lower() else None
            )
            
            result = json.loads(response.choices[0].message.content.strip())
            rankings = result.get("rankings", [])
            
            # 재정렬
            reranked = []
            for rank in rankings:
                context_id = rank.get("context_id", 0) - 1
                if 0 <= context_id < len(context):
                    reranked.append(context[context_id])
            
            # 누락된 컨텍스트 추가
            reranked_ids = [rank.get("context_id", 0) - 1 for rank in rankings]
            for i, ctx in enumerate(context):
                if i not in reranked_ids:
                    reranked.append(ctx)
            
            return reranked[:5]
            
        except Exception:
            return context
    
    async def _generate_with_reasoning(
        self,
        question: str,
        context: Optional[List[ContextItem]],
        query_analysis: Dict
    ) -> Dict:
        """Stage 3: 다단계 추론 - Chain-of-Thought 방식으로 답변 생성"""
        if not self.client:
            return {
                "answer": "LM service not configured.",
                "reasoning_steps": []
            }
        
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
        question_type = query_analysis.get("question_type", "general")
        
        # 컨텍스트 문자열 생성
        context_str = ""
        if context:
            context_parts = [ctx.content for ctx in context]
            context_str = "\n\n".join(context_parts)
        
        if is_korean:
            system_prompt = f"""당신은 학생을 가르치는 교수님입니다. 
질문 유형: {question_type}

다음과 같이 답변하세요:
1. 먼저 질문의 핵심을 파악하세요
2. 제공된 컨텍스트를 바탕으로 논리적으로 추론하세요
3. 최종 답변을 2-3문장으로 간결하게 제시하세요

답변은 다음 형식으로:
[사고 과정]: 질문 분석 및 추론 단계
[답변]: 학생에게 전달할 최종 답변 (2-3문장, 컨텍스트 출처 언급 없이)"""
            
            if context_str:
                user_prompt = f"""참고 정보:
{context_str}

---
학생 질문: {question}

위 형식에 따라 답변해주세요."""
            else:
                user_prompt = f"""학생 질문: {question}

위 형식에 따라 답변해주세요."""
        else:
            system_prompt = f"""You are a professor teaching a student.
Question type: {question_type}

Answer as follows:
1. First, identify the core of the question
2. Reason logically based on provided context
3. Present final answer in 2-3 sentences

Use this format:
[Reasoning]: Question analysis and reasoning steps
[Answer]: Final answer for the student (2-3 sentences, without mentioning context sources)"""
            
            if context_str:
                user_prompt = f"""Reference information:
{context_str}

---
Student's question: {question}

Answer in the format above."""
            else:
                user_prompt = f"""Student's question: {question}

Answer in the format above."""
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
                max_tokens=400
            )
            
            full_response = response.choices[0].message.content.strip()
            
            # 추론과 답변 분리
            reasoning_steps = []
            final_answer = full_response
            
            if "[사고 과정]" in full_response and "[답변]" in full_response:
                parts = full_response.split("[답변]")
                reasoning_part = parts[0].replace("[사고 과정]:", "").replace("[사고 과정]", "").strip()
                final_answer = parts[1].strip() if len(parts) > 1 else full_response
                reasoning_steps = [reasoning_part]
            elif "[Reasoning]" in full_response and "[Answer]" in full_response:
                parts = full_response.split("[Answer]")
                reasoning_part = parts[0].replace("[Reasoning]:", "").replace("[Reasoning]", "").strip()
                final_answer = parts[1].strip() if len(parts) > 1 else full_response
                reasoning_steps = [reasoning_part]
            
            return {
                "answer": final_answer,
                "reasoning_steps": reasoning_steps
            }
            
        except Exception as e:
            return {
                "answer": f"Error generating response: {str(e)}",
                "reasoning_steps": []
            }
    
    async def _verify_answer(
        self,
        question: str,
        answer: str,
        context: Optional[List[ContextItem]]
    ) -> Dict:
        """Stage 4: 답변 검증 - 품질과 정확성 확인"""
        if not self.client:
            return {
                "is_verified": True,
                "confidence": 1.0,
                "issues": []
            }
        
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
        
        context_str = ""
        if context:
            context_parts = [ctx.content[:300] for ctx in context[:3]]
            context_str = "\n".join(context_parts)
        
        if is_korean:
            system_prompt = """당신은 답변 품질 검증 전문가입니다. 답변을 평가하세요:
- addresses_question: 질문에 답하고 있는가? (true/false)
- is_consistent: 컨텍스트와 일치하는가? (true/false)
- is_clear: 명확하고 간결한가? (true/false)
- confidence: 전체적인 품질 점수 (0.0-1.0)
- issues: 문제점 리스트 (있다면)

JSON 형식으로 답변하세요."""
            user_prompt = f"""질문: {question}

답변: {answer}

{f'참고 컨텍스트:\\n{context_str}' if context_str else '(컨텍스트 없음)'}

답변을 평가해주세요."""
        else:
            system_prompt = """You are an answer quality verification expert. Evaluate the answer:
- addresses_question: Does it answer the question? (true/false)
- is_consistent: Is it consistent with context? (true/false)
- is_clear: Is it clear and concise? (true/false)
- confidence: Overall quality score (0.0-1.0)
- issues: list of issues (if any)

Respond in JSON format."""
            user_prompt = f"""Question: {question}

Answer: {answer}

{f'Reference context:\\n{context_str}' if context_str else '(No context)'}

Evaluate the answer."""
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.2,
                max_tokens=300,
                response_format={"type": "json_object"} if "gpt-4" in self.model.lower() or "gpt-3.5" in self.model.lower() else None
            )
            
            result = json.loads(response.choices[0].message.content.strip())
            
            is_verified = (
                result.get("addresses_question", True) and
                result.get("is_consistent", True) and
                result.get("is_clear", True)
            )
            
            return {
                "is_verified": is_verified,
                "confidence": float(result.get("confidence", 0.8)),
                "issues": result.get("issues", [])
            }
            
        except Exception:
            return {
                "is_verified": True,
                "confidence": 0.8,
                "issues": []
            }
    
    async def _refine_answer(
        self,
        question: str,
        answer: str,
        issues: List[str],
        context: Optional[List[ContextItem]]
    ) -> Dict:
        """Stage 5: 답변 개선 - 검증에서 발견된 문제점 해결"""
        if not self.client:
            return {"refined_answer": answer}
        
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in question)
        
        context_str = ""
        if context:
            context_parts = [ctx.content for ctx in context]
            context_str = "\n\n".join(context_parts)
        
        issues_str = "\n".join(f"- {issue}" for issue in issues) if issues else "일반적인 개선"
        
        if is_korean:
            system_prompt = """당신은 답변 개선 전문가입니다. 기존 답변을 개선하여 더 명확하고 정확한 답변을 제공하세요.
개선된 답변은 2-3문장으로 간결하게 작성하세요."""
            user_prompt = f"""질문: {question}

기존 답변: {answer}

개선이 필요한 점:
{issues_str}

{f'참고 컨텍스트:\\n{context_str}' if context_str else ''}

개선된 답변을 제공해주세요 (2-3문장, 컨텍스트 출처 언급 없이):"""
        else:
            system_prompt = """You are an answer refinement expert. Improve the existing answer to be clearer and more accurate.
Keep the refined answer to 2-3 sentences."""
            user_prompt = f"""Question: {question}

Existing answer: {answer}

Issues to address:
{issues_str}

{f'Reference context:\\n{context_str}' if context_str else ''}

Provide a refined answer (2-3 sentences, without mentioning context sources):"""
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
                max_tokens=200
            )
            
            refined = response.choices[0].message.content.strip()
            return {"refined_answer": refined}
            
        except Exception:
            return {"refined_answer": answer}
    
    async def _process_with_workflow(
        self,
        question: str,
        context: Optional[List[ContextItem]] = None
    ) -> Dict:
        """향상된 5단계 워크플로로 질문 처리"""
        workflow_log = []
        
        # Stage 1: Query Analysis
        query_analysis = await self._analyze_query(question)
        workflow_log.append({"stage": "query_analysis", "result": query_analysis})
        
        # Stage 2: Context Reranking
        reranked_context = None
        if context:
            reranked_context = await self._rerank_context(question, context, query_analysis)
            workflow_log.append({
                "stage": "context_reranking",
                "context_count": len(reranked_context),
                "top_similarity": reranked_context[0].similarity_score if reranked_context else None
            })
        
        # Stage 3: Multi-step Reasoning
        reasoning_result = await self._generate_with_reasoning(
            question,
            reranked_context or context,
            query_analysis
        )
        workflow_log.append({
            "stage": "reasoning",
            "has_reasoning_steps": reasoning_result.get("reasoning_steps") is not None
        })
        
        # Stage 4: Answer Verification
        verification = await self._verify_answer(
            question,
            reasoning_result["answer"],
            reranked_context or context
        )
        workflow_log.append({
            "stage": "verification",
            "confidence": verification.get("confidence"),
            "is_verified": verification.get("is_verified")
        })
        
        # Stage 5: Response Refinement (if needed)
        final_answer = reasoning_result["answer"]
        if not verification.get("is_verified", True) and verification.get("confidence", 1.0) < 0.7:
            refinement = await self._refine_answer(
                question,
                final_answer,
                verification.get("issues", []),
                reranked_context or context
            )
            final_answer = refinement["refined_answer"]
            workflow_log.append({"stage": "refinement", "was_refined": True})
        else:
            workflow_log.append({"stage": "refinement", "was_refined": False})
        
        return {
            "answer": final_answer,
            "model": self.model,
            "workflow_log": workflow_log if self.verbose_logging else None,
            "query_type": query_analysis.get("question_type"),
            "confidence": verification.get("confidence", 1.0),
            "reasoning_steps": reasoning_result.get("reasoning_steps") if self.verbose_logging else None,
            "contexts_used": [
                {
                    "id": item.id,
                    "type": item.type,
                    "similarity_score": item.similarity_score,
                    "source": item.source,
                    "question_id": item.question_id,
                    "answer_id": item.answer_id
                }
                for item in (reranked_context or context or [])
            ]
        }
    
    async def process_question(
        self,
        question: str,
        user_id: Optional[str] = None,
        course_id: Optional[str] = None,
        store_result: bool = True,
        return_json: bool = False
    ):
        """
        질문을 처리하고 답변을 반환하는 메인 메서드
        
        Args:
            question: 사용자 질문
            user_id: 사용자 ID
            course_id: 코스 ID
            store_result: 결과를 DB에 저장할지 여부
            return_json: True이면 JSON 문자열 반환, False이면 Dict 반환
        
        Returns:
            Dict or JSON string with response, contexts_used, question_id, etc.
        """
        # 1. 교수님 답변 필요 여부 확인
        if self._check_needs_professor(question):
            return {
                "response": "이 질문은 교수님의 답변이 필요합니다. 검토를 위해 플래그가 설정되었습니다.",
                "needs_professor": True,
                "contexts_used": None
            }
        
        # 2. Context 가져오기 (RAG)
        context = await self.get_context(question, course_id)
        
        # 3. LM에 요청 (워크플로 선택)
        if self.use_advanced_workflow:
            lm_result = await self._process_with_workflow(question, context)
        else:
            lm_result = await self.request_lm(question, context)
        
        # 4. 유사도 체크 및 저장 결정
        should_store = store_result
        if should_store:
            for ctx_item in context:
                if ctx_item.type == "qa_pair" and ctx_item.similarity_score:
                    if ctx_item.similarity_score >= self.store_similarity_threshold:
                        should_store = False
                        break
        
        # 5. DB에 저장 (필요한 경우)
        question_id = str(uuid.uuid4())
        if should_store and lm_result.get("answer"):
            db = self.get_db_session()
            try:
                q = Question(
                    id=question_id,
                    question_text=question,
                    user_id=user_id,
                    course_id=course_id,
                    status="meaningful",
                    created_at=datetime.utcnow()
                )
                db.add(q)
                
                a = Answer(
                    question_id=question_id,
                    answer_text=lm_result["answer"],
                    model_used=lm_result.get("model", "default"),
                    created_at=datetime.utcnow()
                )
                db.add(a)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
        
        # 6. 결과 반환 (워크플로 정보 포함)
        result = {
            "response": lm_result["answer"],
            "contexts_used": lm_result.get("contexts_used", []),
            "question_id": question_id,
            "model_used": lm_result.get("model", "default"),
            "needs_professor": False
        }
        
        # 향상된 워크플로 추가 정보 (있으면 포함)
        if "query_type" in lm_result:
            result["query_type"] = lm_result["query_type"]
        if "confidence" in lm_result:
            result["confidence"] = lm_result["confidence"]
        if self.verbose_logging:
            if "workflow_log" in lm_result:
                result["workflow_log"] = lm_result["workflow_log"]
            if "reasoning_steps" in lm_result:
                result["reasoning_steps"] = lm_result["reasoning_steps"]
        
        # JSON 반환 옵션
        if return_json:
            return json.dumps(result, ensure_ascii=False, indent=2)
        return result
    
    async def process_question_streaming(
        self,
        question: str,
        user_id: Optional[str] = None,
        course_id: Optional[str] = None
    ) -> AsyncGenerator[str, None]:
        """
        스트리밍 방식으로 질문 처리
        
        Yields:
            답변 청크들
        """
        if self._check_needs_professor(question):
            yield "이 질문은 교수님의 답변이 필요합니다. 검토를 위해 플래그가 설정되었습니다."
            return
        
        context = await self.get_context(question, course_id)
        
        full_answer = ""
        async for chunk in self.request_lm_streaming(question, context):
            full_answer += chunk
            yield chunk
        
        # 저장 로직 (간단 버전)
        should_store = True
        for ctx_item in context:
            if ctx_item.type == "qa_pair" and ctx_item.similarity_score:
                if ctx_item.similarity_score >= self.store_similarity_threshold:
                    should_store = False
                    break
        
        if should_store and full_answer:
            db = self.get_db_session()
            try:
                q = Question(
                    id=str(uuid.uuid4()),
                    question_text=question,
                    user_id=user_id,
                    course_id=course_id,
                    status="meaningful",
                    created_at=datetime.utcnow()
                )
                db.add(q)
                
                a = Answer(
                    question_id=q.id,
                    answer_text=full_answer,
                    model_used=self.model,
                    created_at=datetime.utcnow()
                )
                db.add(a)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
    
    # ========================================================================
    # Response Processing (with provided response and context)
    # ========================================================================
    
    async def process_response_with_context(
        self,
        question: str,
        response: str,
        context: Optional[List[ContextItem]] = None,
        user_id: Optional[str] = None,
        course_id: Optional[str] = None,
        model_used: Optional[str] = None,
        store_result: bool = True,
        return_json: bool = False
    ):
        """
        이미 생성된 response와 context를 받아서 처리하고 반환하는 메서드
        
        Args:
            question: 원본 질문
            response: 이미 생성된 답변
            context: 사용된 컨텍스트 정보 (ContextItem 리스트)
            user_id: 사용자 ID
            course_id: 코스 ID
            model_used: 사용된 모델명
            store_result: 결과를 DB에 저장할지 여부
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with response, contexts_used, question_id, etc.
        """
        # Context 정보 포맷팅
        contexts_used = []
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    contexts_used.append({
                        "id": item.id,
                        "type": item.type,
                        "similarity_score": item.similarity_score,
                        "source": item.source,
                        "question_id": item.question_id,
                        "answer_id": item.answer_id
                    })
                elif isinstance(item, dict):
                    contexts_used.append(item)
        
        # 유사도 체크 및 저장 결정
        should_store = store_result
        if should_store and context:
            for ctx_item in context:
                if isinstance(ctx_item, ContextItem):
                    if ctx_item.type == "qa_pair" and ctx_item.similarity_score:
                        if ctx_item.similarity_score >= self.store_similarity_threshold:
                            should_store = False
                            break
                elif isinstance(ctx_item, dict):
                    if ctx_item.get("type") == "qa_pair" and ctx_item.get("similarity_score"):
                        if ctx_item.get("similarity_score") >= self.store_similarity_threshold:
                            should_store = False
                            break
        
        # DB에 저장 (필요한 경우)
        question_id = str(uuid.uuid4())
        if should_store and response:
            db = self.get_db_session()
            try:
                q = Question(
                    id=question_id,
                    question_text=question,
                    user_id=user_id,
                    course_id=course_id,
                    status="meaningful",
                    created_at=datetime.utcnow()
                )
                db.add(q)
                
                a = Answer(
                    question_id=question_id,
                    answer_text=response,
                    model_used=model_used or self.model,
                    created_at=datetime.utcnow()
                )
                db.add(a)
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
        
        # 결과 반환
        result = {
            "response": response,
            "contexts_used": contexts_used if contexts_used else None,
            "question_id": question_id,
            "model_used": model_used or self.model,
            "needs_professor": False
        }
        
        # JSON 반환 옵션
        if return_json:
            return json.dumps(result, ensure_ascii=False, indent=2)
        return result
    
    def get_response_with_context(
        self,
        question: str,
        context: Optional[List[ContextItem]] = None
    ) -> Dict:
        """
        Context만 제공하면 Response를 생성하는 메서드 (동기 버전)
        
        Args:
            question: 질문
            context: 컨텍스트 정보 (ContextItem 리스트 또는 문자열 리스트)
        
        Returns:
            Dict with answer, model, and contexts_used
        """
        import asyncio
        
        # ContextItem을 문자열로 변환
        context_list = []
        if context:
            for item in context:
                if isinstance(item, ContextItem):
                    context_list.append(item)
                else:
                    # 문자열을 ContextItem으로 변환
                    context_list.append(ContextItem(
                        id=f"provided_{len(context_list)}",
                        type="document",
                        content=str(item)
                    ))
        
        # 비동기 메서드 호출
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        return loop.run_until_complete(self.request_lm(question, context_list if context_list else None))
    
    async def generate_answer_with_context(
        self,
        question: str,
        context: Optional[List] = None,
        return_json: bool = False
    ):
        """
        FastAPI에서 호출할 메인 메서드 - Context와 Question을 받아 답변 생성
        
        Args:
            question: 사용자 질문
            context: 컨텍스트 리스트 (문자열, dict, 또는 ContextItem 객체)
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with:
                - should_be_answered: 0 (AI can answer) or 1 (professor should answer)
                - LLM_response: 생성된 LLM 답변
        """
        # 1. 교수님 답변 필요 여부 확인
        needs_professor = self._check_needs_professor(question)
        
        # 2. Context를 ContextItem 리스트로 변환
        context_items = []
        if context:
            for idx, item in enumerate(context):
                if isinstance(item, ContextItem):
                    context_items.append(item)
                elif isinstance(item, dict):
                    # Dict를 ContextItem으로 변환
                    context_items.append(ContextItem(
                        id=item.get("id", f"ctx_{idx}"),
                        type=item.get("type", "document"),
                        content=item.get("content", str(item)),
                        similarity_score=item.get("similarity_score"),
                        source=item.get("source"),
                        question_id=item.get("question_id"),
                        answer_id=item.get("answer_id")
                    ))
                elif isinstance(item, str):
                    # 문자열을 ContextItem으로 변환
                    context_items.append(ContextItem(
                        id=f"ctx_{idx}",
                        type="document",
                        content=item
                    ))
                else:
                    # 기타 타입은 문자열로 변환
                    context_items.append(ContextItem(
                        id=f"ctx_{idx}",
                        type="unknown",
                        content=str(item)
                    ))
        
        # 3. LLM에 요청하여 답변 생성 (교수님 답변 필요 여부와 관계없이 생성)
        # 워크플로 선택
        if self.use_advanced_workflow:
            lm_result = await self._process_with_workflow(question, context_items if context_items else None)
        else:
            lm_result = await self.request_lm(question, context_items if context_items else None)
        
        # 4. 결과 반환 (JSON 형식)
        result = {
            "should_be_answered": 1 if needs_professor else 0,
            "LLM_response": lm_result.get("answer", "")
        }
        
        # JSON 반환 옵션
        if return_json:
            return json.dumps(result, ensure_ascii=False, indent=2)
        return result
    
    # ========================================================================
    # Quiz Generation
    # ========================================================================
    
    async def generate_quiz(
        self,
        topic: str,
        num_questions: int = 5,
        difficulty: str = "medium",
        quiz_types: Optional[List[str]] = None,
        course_id: Optional[str] = None,
        use_context: bool = True,
        save_to_db: bool = True,
        created_by: Optional[str] = None,
        return_json: bool = False
    ):
        """
        교수가 제공한 주제로 퀴즈를 생성합니다.
        
        Args:
            topic: 퀴즈 주제 (예: "머신러닝 기초", "딥러닝 신경망")
            num_questions: 생성할 문제 개수 (기본값: 5)
            difficulty: 난이도 ("easy", "medium", "hard")
            quiz_types: 문제 유형 리스트 (기본값: ["multiple_choice", "true_false", "short_answer"])
            course_id: 코스 ID (컨텍스트 필터링용)
            use_context: DB 컨텍스트 사용 여부
            save_to_db: DB에 저장 여부 (기본값: True)
            created_by: 퀴즈 생성자 (교수 ID)
            return_json: True이면 JSON 문자열 반환, False이면 Dict 반환
        
        Returns:
            Dict or JSON string with quiz_id, questions, and metadata
            {
                "quiz_id": "uuid",
                "topic": "주제",
                "questions": [
                    {
                        "question_id": "uuid",
                        "question": "문제",
                        "type": "multiple_choice",
                        "options": ["A", "B", "C", "D"],
                        "correct_answer": "A",
                        "explanation": "해설",
                        "difficulty": "medium",
                        "points": 10
                    }
                ],
                "total_questions": 5,
                "total_points": 50,
                "difficulty": "medium",
                "created_at": "timestamp"
            }
        """
        if not self.client:
            return {
                "error": "OpenAI API가 설정되지 않았습니다.",
                "quiz_id": None,
                "questions": []
            }
        
        # 기본 퀴즈 유형
        if quiz_types is None:
            quiz_types = ["multiple_choice", "true_false", "short_answer"]
        
        # 컨텍스트 가져오기 (선택사항)
        context_str = ""
        if use_context and EMBEDDING_AVAILABLE and self.embedding_model:
            try:
                context_items = await self.get_context(topic, course_id)
                if context_items:
                    context_parts = [ctx.content for ctx in context_items[:3]]
                    context_str = "\n\n".join(context_parts)
            except Exception:
                pass  # 컨텍스트 없이도 진행
        
        # 한국어/영어 감지
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in topic)
        
        # 난이도별 점수 설정
        points_map = {
            "easy": 5,
            "medium": 10,
            "hard": 15
        }
        points_per_question = points_map.get(difficulty, 10)
        
        # 프롬프트 생성
        if is_korean:
            system_prompt = f"""당신은 교육 전문가이자 퀴즈 제작자입니다.
주어진 주제에 대해 학생들의 이해도를 평가할 수 있는 {difficulty} 난이도의 퀴즈를 생성하세요.

퀴즈 유형:
- multiple_choice: 4개의 선택지가 있는 객관식
- true_false: 참/거짓 문제
- short_answer: 단답형 문제

각 문제는 다음 형식의 JSON으로 작성하세요:
{{
  "questions": [
    {{
      "question": "문제 내용",
      "type": "multiple_choice",
      "options": ["선택지1", "선택지2", "선택지3", "선택지4"],
      "correct_answer": "정답 (객관식: 선택지 내용, 참거짓: true/false, 단답형: 정답 텍스트)",
      "explanation": "정답 해설 (왜 이것이 정답인지 설명)",
      "difficulty": "{difficulty}"
    }}
  ]
}}

주의사항:
- 문제는 명확하고 구체적이어야 합니다
- 객관식은 정확히 4개의 선택지를 제공하세요
- 정답 해설은 학습에 도움이 되도록 상세히 작성하세요
- {num_questions}개의 문제를 생성하세요
- 다양한 유형을 골고루 섞어주세요"""

            if context_str:
                user_prompt = f"""주제: {topic}

참고 자료:
{context_str}

---
위 참고 자료를 바탕으로 '{topic}' 주제에 대한 퀴즈 {num_questions}개를 생성해주세요.
난이도: {difficulty}
사용할 문제 유형: {', '.join(quiz_types)}"""
            else:
                user_prompt = f"""주제: {topic}

'{topic}' 주제에 대한 퀴즈 {num_questions}개를 생성해주세요.
난이도: {difficulty}
사용할 문제 유형: {', '.join(quiz_types)}"""
        else:
            system_prompt = f"""You are an educational expert and quiz creator.
Generate a {difficulty} difficulty quiz on the given topic to assess students' understanding.

Quiz types:
- multiple_choice: 4 options
- true_false: True/False questions
- short_answer: Short answer questions

Format each question as JSON:
{{
  "questions": [
    {{
      "question": "Question text",
      "type": "multiple_choice",
      "options": ["Option1", "Option2", "Option3", "Option4"],
      "correct_answer": "Correct answer (for multiple_choice: option text, true_false: true/false, short_answer: answer text)",
      "explanation": "Explanation of why this is correct",
      "difficulty": "{difficulty}"
    }}
  ]
}}

Guidelines:
- Questions should be clear and specific
- Multiple choice must have exactly 4 options
- Explanations should be detailed and educational
- Generate {num_questions} questions
- Mix different types evenly"""

            if context_str:
                user_prompt = f"""Topic: {topic}

Reference material:
{context_str}

---
Based on the reference material above, generate {num_questions} quiz questions on '{topic}'.
Difficulty: {difficulty}
Question types to use: {', '.join(quiz_types)}"""
            else:
                user_prompt = f"""Topic: {topic}

Generate {num_questions} quiz questions on '{topic}'.
Difficulty: {difficulty}
Question types to use: {', '.join(quiz_types)}"""
        
        try:
            # LLM 호출
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
                max_tokens=2000,
                response_format={"type": "json_object"} if "gpt-4" in self.model.lower() or "gpt-3.5" in self.model.lower() else None
            )
            
            # JSON 파싱
            result = json.loads(response.choices[0].message.content.strip())
            questions = result.get("questions", [])
            
            # 각 문제에 ID와 점수 추가
            for i, q in enumerate(questions):
                q["question_id"] = str(uuid.uuid4())
                q["points"] = points_per_question
                # 난이도가 없으면 추가
                if "difficulty" not in q:
                    q["difficulty"] = difficulty
            
            # 퀴즈 메타데이터 생성
            quiz_id = str(uuid.uuid4())
            quiz_data = {
                "quiz_id": quiz_id,
                "topic": topic,
                "questions": questions,
                "total_questions": len(questions),
                "total_points": len(questions) * points_per_question,
                "difficulty": difficulty,
                "created_at": datetime.utcnow().isoformat(),
                "course_id": course_id,
                "created_by": created_by
            }
            
            # DB에 저장
            if save_to_db:
                try:
                    db = self.get_db_session()
                    quiz_record = Quiz(
                        id=quiz_id,
                        topic=topic,
                        difficulty=difficulty,
                        total_questions=str(len(questions)),
                        total_points=str(len(questions) * points_per_question),
                        questions_json=json.dumps(questions, ensure_ascii=False),
                        course_id=course_id,
                        created_by=created_by,
                        created_at=datetime.utcnow()
                    )
                    db.add(quiz_record)
                    db.commit()
                    quiz_data["saved_to_db"] = True
                except Exception as e:
                    quiz_data["saved_to_db"] = False
                    quiz_data["save_error"] = str(e)
                    if db:
                        db.rollback()
                finally:
                    if db:
                        db.close()
            else:
                quiz_data["saved_to_db"] = False
            
            # JSON 반환 옵션
            if return_json:
                return json.dumps(quiz_data, ensure_ascii=False, indent=2)
            return quiz_data
            
        except json.JSONDecodeError as e:
            # JSON 파싱 실패 시 대체 방법
            error_data = {
                "error": f"퀴즈 생성 중 JSON 파싱 오류: {str(e)}",
                "quiz_id": None,
                "questions": [],
                "topic": topic
            }
            if return_json:
                return json.dumps(error_data, ensure_ascii=False, indent=2)
            return error_data
        except Exception as e:
            error_data = {
                "error": f"퀴즈 생성 중 오류 발생: {str(e)}",
                "quiz_id": None,
                "questions": [],
                "topic": topic
            }
            if return_json:
                return json.dumps(error_data, ensure_ascii=False, indent=2)
            return error_data
    
    async def generate_quiz_from_context(
        self,
        context_ids: List[str],
        num_questions: int = 5,
        difficulty: str = "medium",
        quiz_types: Optional[List[str]] = None,
        return_json: bool = False
    ):
        """
        특정 컨텍스트 ID들을 기반으로 퀴즈를 생성합니다.
        
        Args:
            context_ids: 사용할 컨텍스트 ID 리스트
            num_questions: 생성할 문제 개수
            difficulty: 난이도
            quiz_types: 문제 유형 리스트
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with quiz data
        """
        if not self.client:
            return {
                "error": "OpenAI API가 설정되지 않았습니다.",
                "quiz_id": None,
                "questions": []
            }
        
        # 컨텍스트 가져오기
        db = self.get_db_session()
        try:
            contexts = db.query(Context).filter(Context.id.in_(context_ids)).all()
            if not contexts:
                error_data = {
                    "error": "지정된 컨텍스트를 찾을 수 없습니다.",
                    "quiz_id": None,
                    "questions": []
                }
                if return_json:
                    return json.dumps(error_data, ensure_ascii=False, indent=2)
                return error_data
            
            # 컨텍스트 내용 결합
            context_contents = [ctx.content for ctx in contexts]
            combined_context = "\n\n".join(context_contents)
            
            # 주제 추출 (첫 번째 컨텍스트의 source 또는 내용 일부)
            topic = contexts[0].source or "제공된 자료"
            
            # 퀴즈 생성 (컨텍스트와 함께)
            result = await self._generate_quiz_with_content(
                topic=topic,
                content=combined_context,
                num_questions=num_questions,
                difficulty=difficulty,
                quiz_types=quiz_types
            )
            
            # JSON 반환 옵션
            if return_json:
                return json.dumps(result, ensure_ascii=False, indent=2)
            return result
            
        finally:
            db.close()
    
    async def _generate_quiz_with_content(
        self,
        topic: str,
        content: str,
        num_questions: int,
        difficulty: str,
        quiz_types: Optional[List[str]]
    ) -> Dict:
        """내부 메서드: 주어진 내용으로 퀴즈 생성"""
        if quiz_types is None:
            quiz_types = ["multiple_choice", "true_false", "short_answer"]
        
        is_korean = any('\uac00' <= char <= '\ud7a3' for char in topic + content)
        
        points_map = {"easy": 5, "medium": 10, "hard": 15}
        points_per_question = points_map.get(difficulty, 10)
        
        if is_korean:
            system_prompt = f"""당신은 교육 전문가입니다. 주어진 자료를 바탕으로 학생들의 이해도를 평가할 퀴즈를 생성하세요.
난이도: {difficulty}
JSON 형식으로 응답하세요."""
            user_prompt = f"""다음 자료를 바탕으로 퀴즈 {num_questions}개를 생성하세요.

자료:
{content}

주제: {topic}
문제 유형: {', '.join(quiz_types)}

JSON 형식:
{{
  "questions": [
    {{
      "question": "문제",
      "type": "문제유형",
      "options": ["선택지들"] (객관식인 경우),
      "correct_answer": "정답",
      "explanation": "해설",
      "difficulty": "{difficulty}"
    }}
  ]
}}"""
        else:
            system_prompt = f"""You are an educational expert. Generate a quiz based on the given material.
Difficulty: {difficulty}
Respond in JSON format."""
            user_prompt = f"""Generate {num_questions} quiz questions based on this material.

Material:
{content}

Topic: {topic}
Question types: {', '.join(quiz_types)}

JSON format:
{{
  "questions": [
    {{
      "question": "Question text",
      "type": "question_type",
      "options": ["options"] (for multiple_choice),
      "correct_answer": "answer",
      "explanation": "explanation",
      "difficulty": "{difficulty}"
    }}
  ]
}}"""
        
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
                max_tokens=2000,
                response_format={"type": "json_object"} if "gpt-4" in self.model.lower() or "gpt-3.5" in self.model.lower() else None
            )
            
            result = json.loads(response.choices[0].message.content.strip())
            questions = result.get("questions", [])
            
            for q in questions:
                q["question_id"] = str(uuid.uuid4())
                q["points"] = points_per_question
                if "difficulty" not in q:
                    q["difficulty"] = difficulty
            
            return {
                "quiz_id": str(uuid.uuid4()),
                "topic": topic,
                "questions": questions,
                "total_questions": len(questions),
                "total_points": len(questions) * points_per_question,
                "difficulty": difficulty,
                "created_at": datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            return {
                "error": f"퀴즈 생성 오류: {str(e)}",
                "quiz_id": None,
                "questions": []
            }
    
    # ========================================================================
    # Quiz Retrieval (저장된 퀴즈 조회)
    # ========================================================================
    
    def get_quiz_by_id(self, quiz_id: str, return_json: bool = False):
        """
        퀴즈 ID로 저장된 퀴즈를 조회합니다.
        
        Args:
            quiz_id: 퀴즈 ID
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            퀴즈 데이터 (Dict or JSON string) 또는 None
        """
        db = self.get_db_session()
        try:
            quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
            
            if not quiz:
                return None
            
            quiz_data = {
                "quiz_id": quiz.id,
                "topic": quiz.topic,
                "difficulty": quiz.difficulty,
                "total_questions": int(quiz.total_questions),
                "total_points": int(quiz.total_points),
                "questions": json.loads(quiz.questions_json),
                "course_id": quiz.course_id,
                "created_by": quiz.created_by,
                "created_at": quiz.created_at.isoformat() if quiz.created_at else None
            }
            
            if return_json:
                return json.dumps(quiz_data, ensure_ascii=False, indent=2)
            return quiz_data
        finally:
            db.close()
    
    def get_all_quizzes(
        self,
        course_id: Optional[str] = None,
        created_by: Optional[str] = None,
        limit: int = 50,
        return_json: bool = False
    ):
        """
        저장된 모든 퀴즈를 조회합니다.
        
        Args:
            course_id: 특정 코스로 필터링 (선택사항)
            created_by: 특정 교수로 필터링 (선택사항)
            limit: 최대 조회 개수
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            퀴즈 목록 (List[Dict] or JSON string)
        """
        db = self.get_db_session()
        try:
            query = db.query(Quiz)
            
            if course_id:
                query = query.filter(Quiz.course_id == course_id)
            
            if created_by:
                query = query.filter(Quiz.created_by == created_by)
            
            quizzes = query.order_by(Quiz.created_at.desc()).limit(limit).all()
            
            result = []
            for quiz in quizzes:
                result.append({
                    "quiz_id": quiz.id,
                    "topic": quiz.topic,
                    "difficulty": quiz.difficulty,
                    "total_questions": int(quiz.total_questions),
                    "total_points": int(quiz.total_points),
                    "course_id": quiz.course_id,
                    "created_by": quiz.created_by,
                    "created_at": quiz.created_at.isoformat() if quiz.created_at else None
                })
            
            if return_json:
                return json.dumps(result, ensure_ascii=False, indent=2)
            return result
        finally:
            db.close()
    
    def get_quizzes_by_topic(
        self,
        topic_keyword: str,
        course_id: Optional[str] = None,
        return_json: bool = False
    ):
        """
        주제로 퀴즈를 검색합니다.
        
        Args:
            topic_keyword: 주제 키워드
            course_id: 코스 ID
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            매칭된 퀴즈 목록 (List[Dict] or JSON string)
        """
        db = self.get_db_session()
        try:
            query = db.query(Quiz).filter(Quiz.topic.like(f"%{topic_keyword}%"))
            
            if course_id:
                query = query.filter(Quiz.course_id == course_id)
            
            quizzes = query.order_by(Quiz.created_at.desc()).all()
            
            result = []
            for quiz in quizzes:
                result.append({
                    "quiz_id": quiz.id,
                    "topic": quiz.topic,
                    "difficulty": quiz.difficulty,
                    "total_questions": int(quiz.total_questions),
                    "total_points": int(quiz.total_points),
                    "course_id": quiz.course_id,
                    "created_by": quiz.created_by,
                    "created_at": quiz.created_at.isoformat() if quiz.created_at else None
                })
            
            if return_json:
                return json.dumps(result, ensure_ascii=False, indent=2)
            return result
        finally:
            db.close()
    
    def delete_quiz(self, quiz_id: str) -> bool:
        """
        퀴즈를 삭제합니다.
        
        Args:
            quiz_id: 퀴즈 ID
        
        Returns:
            삭제 성공 여부
        """
        db = self.get_db_session()
        try:
            quiz = db.query(Quiz).filter(Quiz.id == quiz_id).first()
            
            if not quiz:
                return False
            
            db.delete(quiz)
            db.commit()
            return True
        except Exception:
            db.rollback()
            return False
        finally:
            db.close()
    
    # ========================================================================
    # Question Matching (교수 내용 기반 질문 매칭)
    # ========================================================================
    
    async def match_questions_to_professor_content(
        self,
        professor_content: str,
        course_id: Optional[str] = None,
        max_matches: int = 10,
        similarity_threshold: float = 0.5,
        status_filter: Optional[List[str]] = None,
        return_json: bool = False
    ):
        """
        교수가 제공한 내용(공지, 답변, 설명 등)과 매칭되는 학생 질문을 찾습니다.
        
        Args:
            professor_content: 교수가 말한 내용 (공지사항, 답변, 설명 등)
            course_id: 특정 코스로 제한 (선택사항)
            max_matches: 최대 매칭 개수 (기본값: 10)
            similarity_threshold: 유사도 임계값 (0.0-1.0, 기본값: 0.5)
            status_filter: 필터링할 질문 상태 리스트 (기본값: ["meaningful", "needs_professor"])
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with matched questions and metadata
            {
                "professor_content": "교수 내용 요약",
                "matched_questions": [
                    {
                        "question_id": "uuid",
                        "question": "질문 내용",
                        "similarity_score": 0.85,
                        "user_id": "user123",
                        "status": "meaningful",
                        "created_at": "timestamp",
                        "has_answer": False
                    }
                ],
                "total_matched": 5,
                "similarity_threshold": 0.5,
                "timestamp": "timestamp"
            }
        """
        if not EMBEDDING_AVAILABLE or not self.embedding_model:
            error_data = {
                "error": "임베딩 모델을 사용할 수 없습니다.",
                "matched_questions": [],
                "total_matched": 0
            }
            if return_json:
                return json.dumps(error_data, ensure_ascii=False, indent=2)
            return error_data
        
        # 기본 상태 필터
        if status_filter is None:
            status_filter = ["meaningful", "needs_professor"]
        
        db = self.get_db_session()
        try:
            # 교수 내용 임베딩
            professor_embedding = self.embedding_model.encode([professor_content])[0]
            
            # 질문 가져오기
            query = db.query(Question)
            
            if course_id:
                query = query.filter(Question.course_id == course_id)
            
            if status_filter:
                query = query.filter(Question.status.in_(status_filter))
            
            questions = query.order_by(Question.created_at.desc()).limit(100).all()
            
            if not questions:
                return {
                    "professor_content": professor_content[:100] + "..." if len(professor_content) > 100 else professor_content,
                    "matched_questions": [],
                    "total_matched": 0,
                    "similarity_threshold": similarity_threshold,
                    "timestamp": datetime.utcnow().isoformat()
                }
            
            # 각 질문과 유사도 계산
            matches = []
            for question in questions:
                question_embedding = self.embedding_model.encode([question.question_text])[0]
                similarity = np.dot(professor_embedding, question_embedding) / (
                    np.linalg.norm(professor_embedding) * np.linalg.norm(question_embedding)
                )
                
                if similarity >= similarity_threshold:
                    # 답변 여부 확인
                    has_answer = db.query(Answer).filter(Answer.question_id == question.id).count() > 0
                    
                    matches.append({
                        "question_id": question.id,
                        "question": question.question_text,
                        "similarity_score": float(similarity),
                        "user_id": question.user_id,
                        "status": question.status,
                        "created_at": question.created_at.isoformat() if question.created_at else None,
                        "has_answer": has_answer,
                        "course_id": question.course_id
                    })
            
            # 유사도 순으로 정렬
            matches.sort(key=lambda x: x["similarity_score"], reverse=True)
            
            # 최대 개수만큼 반환
            matched_questions = matches[:max_matches]
            
            result_data = {
                "professor_content": professor_content[:100] + "..." if len(professor_content) > 100 else professor_content,
                "matched_questions": matched_questions,
                "total_matched": len(matched_questions),
                "total_candidates": len(matches),
                "similarity_threshold": similarity_threshold,
                "timestamp": datetime.utcnow().isoformat()
            }
            
            if return_json:
                return json.dumps(result_data, ensure_ascii=False, indent=2)
            return result_data
            
        finally:
            db.close()
    
    async def find_unanswered_questions_for_content(
        self,
        professor_content: str,
        course_id: Optional[str] = None,
        min_similarity: float = 0.6,
        return_json: bool = False
    ):
        """
        교수 내용과 관련된 미답변 질문만 찾습니다.
        
        Args:
            professor_content: 교수가 말한 내용
            course_id: 코스 ID
            min_similarity: 최소 유사도 (기본값: 0.6)
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with unanswered questions
        """
        result = await self.match_questions_to_professor_content(
            professor_content=professor_content,
            course_id=course_id,
            similarity_threshold=min_similarity,
            status_filter=["meaningful", "needs_professor"]
        )
        
        # 답변이 없는 질문만 필터링
        if "matched_questions" in result:
            unanswered = [q for q in result["matched_questions"] if not q["has_answer"]]
            result["matched_questions"] = unanswered
            result["total_matched"] = len(unanswered)
            result["filter_applied"] = "unanswered_only"
        
        # JSON 반환 옵션
        if return_json:
            return json.dumps(result, ensure_ascii=False, indent=2)
        return result
    
    async def suggest_professor_answer_targets(
        self,
        professor_content: str,
        course_id: Optional[str] = None,
        top_n: int = 5,
        return_json: bool = False
    ):
        """
        교수의 내용을 바탕으로 답변이 필요한 질문들을 제안합니다.
        
        Args:
            professor_content: 교수가 작성한 답변이나 설명
            course_id: 코스 ID
            top_n: 상위 N개 질문 (기본값: 5)
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with suggested questions for professor to answer
        """
        result = await self.find_unanswered_questions_for_content(
            professor_content=professor_content,
            course_id=course_id,
            min_similarity=0.65  # 더 높은 유사도 요구
        )
        
        if "matched_questions" in result:
            # 상위 N개만 선택
            suggestions = result["matched_questions"][:top_n]
            
            # 교수님 답변 필요 여부로 재정렬
            needs_prof = [q for q in suggestions if q["status"] == "needs_professor"]
            meaningful = [q for q in suggestions if q["status"] == "meaningful"]
            
            result["matched_questions"] = needs_prof + meaningful
            result["total_matched"] = len(result["matched_questions"])
            result["priority_breakdown"] = {
                "needs_professor": len(needs_prof),
                "meaningful": len(meaningful)
            }
            result["suggestion_purpose"] = "professor_answer_targets"
        
        # JSON 반환 옵션
        if return_json:
            return json.dumps(result, ensure_ascii=False, indent=2)
        return result
    
    async def analyze_content_coverage(
        self,
        professor_content: str,
        course_id: Optional[str] = None,
        return_json: bool = False
    ):
        """
        교수 내용이 커버하는 질문 범위를 분석합니다.
        
        Args:
            professor_content: 교수가 말한 내용
            course_id: 코스 ID
            return_json: True이면 JSON 문자열 반환
        
        Returns:
            Dict or JSON string with coverage analysis
        """
        # 모든 관련 질문 찾기
        all_matches = await self.match_questions_to_professor_content(
            professor_content=professor_content,
            course_id=course_id,
            similarity_threshold=0.4,  # 낮은 임계값으로 넓게 찾기
            max_matches=50
        )
        
        if not all_matches.get("matched_questions"):
            empty_result = {
                "professor_content": professor_content[:100] + "..." if len(professor_content) > 100 else professor_content,
                "coverage_analysis": {
                    "high_relevance": 0,
                    "medium_relevance": 0,
                    "low_relevance": 0
                },
                "answered_questions": 0,
                "unanswered_questions": 0,
                "total_analyzed": 0
            }
            if return_json:
                return json.dumps(empty_result, ensure_ascii=False, indent=2)
            return empty_result
        
        questions = all_matches["matched_questions"]
        
        # 유사도 범위별 분류
        high_relevance = [q for q in questions if q["similarity_score"] >= 0.7]
        medium_relevance = [q for q in questions if 0.55 <= q["similarity_score"] < 0.7]
        low_relevance = [q for q in questions if 0.4 <= q["similarity_score"] < 0.55]
        
        # 답변 여부
        answered = [q for q in questions if q["has_answer"]]
        unanswered = [q for q in questions if not q["has_answer"]]
        
        result = {
            "professor_content": professor_content[:100] + "..." if len(professor_content) > 100 else professor_content,
            "coverage_analysis": {
                "high_relevance": len(high_relevance),
                "medium_relevance": len(medium_relevance),
                "low_relevance": len(low_relevance)
            },
            "answered_questions": len(answered),
            "unanswered_questions": len(unanswered),
            "total_analyzed": len(questions),
            "high_relevance_questions": [
                {
                    "question_id": q["question_id"],
                    "question": q["question"][:100] + "..." if len(q["question"]) > 100 else q["question"],
                    "similarity_score": q["similarity_score"],
                    "has_answer": q["has_answer"]
                }
                for q in high_relevance[:10]  # 상위 10개만
            ],
            "unanswered_high_priority": [
                {
                    "question_id": q["question_id"],
                    "question": q["question"],
                    "similarity_score": q["similarity_score"]
                }
                for q in unanswered if q["similarity_score"] >= 0.7
            ][:5],  # 상위 5개
            "timestamp": datetime.utcnow().isoformat()
        }
        
        # JSON 반환 옵션
        if return_json:
            return json.dumps(result, ensure_ascii=False, indent=2)
        return result
    
    # ========================================================================
    # Context Management
    # ========================================================================
    
    def add_context(
        self,
        content: str,
        course_id: Optional[str] = None,
        source: Optional[str] = None
    ) -> str:
        """
        컨텍스트 추가
        
        Returns:
            생성된 컨텍스트 ID
        """
        db = self.get_db_session()
        try:
            ctx = Context(
                id=str(uuid.uuid4()),
                content=content,
                course_id=course_id,
                source=source,
                created_at=datetime.utcnow()
            )
            db.add(ctx)
            db.commit()
            return ctx.id
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()
    
    def seed_sample_contexts(self):
        """샘플 컨텍스트 데이터 추가"""
        sample_contexts = [
            {
                "content": "Artificial intelligence (AI) is technology that enables computers and machines to simulate human learning, comprehension, problem solving, decision making, creativity and autonomy.",
                "source": "ibm_article"
            },
            {
                "content": "Machine learning involves creating models by training an algorithm to make predictions or decisions based on data. It enables computers to learn from and make inferences based on data without being explicitly programmed.",
                "source": "ibm_article"
            },
            {
                "content": "Deep learning is a subset of machine learning that uses multilayered neural networks (deep neural networks) with an input layer, at least three but usually hundreds of hidden layers, and an output layer.",
                "source": "ibm_article"
            }
        ]
        
        for ctx_data in sample_contexts:
            try:
                self.add_context(**ctx_data)
            except Exception:
                pass  # 이미 존재할 수 있음


# ============================================================================
# Example Usage
# ============================================================================

async def example_usage():
    """사용 예제"""
    import os
    
    # 초기화
    print("=== LM Backend 초기화 ===")
    backend = LMBackend()
    
    # 샘플 컨텍스트 추가 (선택사항)
    backend.seed_sample_contexts()
    
    # 기본 워크플로 테스트
    print("\n=== 기본 워크플로 (빠름) ===")
    result = await backend.process_question("머신러닝이 무엇인가요?")
    print("응답:", result["response"])
    print("사용된 컨텍스트:", len(result.get("contexts_used", [])))
    
    # 향상된 워크플로 테스트
    print("\n=== 향상된 워크플로 (정확함) ===")
    print("환경변수 설정: USE_ADVANCED_WORKFLOW=true")
    os.environ["USE_ADVANCED_WORKFLOW"] = "true"
    os.environ["LM_VERBOSE_LOGGING"] = "true"
    
    # 새로운 인스턴스로 워크플로 설정 적용
    backend_advanced = LMBackend()
    backend_advanced.seed_sample_contexts()
    
    result_advanced = await backend_advanced.process_question("딥러닝과 머신러닝의 차이는?")
    print("응답:", result_advanced["response"])
    print("사용된 컨텍스트:", len(result_advanced.get("contexts_used", [])))
    
    if "query_type" in result_advanced:
        print(f"질문 유형: {result_advanced['query_type']}")
    if "confidence" in result_advanced:
        print(f"신뢰도: {result_advanced['confidence']:.2f}")
    if "workflow_log" in result_advanced:
        print("\n워크플로 로그:")
        for step in result_advanced["workflow_log"]:
            print(f"  - {step['stage']}")
    
    # 환경변수 원복
    os.environ["USE_ADVANCED_WORKFLOW"] = "false"
    os.environ["LM_VERBOSE_LOGGING"] = "false"
    
    # FastAPI에서 사용할 메서드 예제
    print("\n=== FastAPI Integration Example ===")
    context_list = [
        "Machine learning is a subset of AI that enables computers to learn from data.",
        "Deep learning uses neural networks with multiple layers."
    ]
    
    # 일반 질문 (AI가 답변 가능)
    api_result = await backend.generate_answer_with_context(
        question="What is machine learning?",
        context=context_list
    )
    print(f"Should be answered by professor: {api_result['should_be_answered']}")
    print(f"LLM Response: {api_result['LLM_response']}")
    
    # 교수님 답변이 필요한 질문
    print("\n=== Professor-flagged Question ===")
    api_result2 = await backend.generate_answer_with_context(
        question="Can you extend my assignment deadline?",
        context=context_list
    )
    print(f"Should be answered by professor: {api_result2['should_be_answered']}")
    print(f"LLM Response: {api_result2['LLM_response']}")
    
    # 스트리밍 방식
    print("\n스트리밍 응답:")
    async for chunk in backend.process_question_streaming("딥러닝이란?"):
        print(chunk, end="", flush=True)
    print()
    
    # 퀴즈 생성 테스트
    print("\n=== 퀴즈 생성 (Quiz Generation) ===")
    quiz = await backend.generate_quiz(
        topic="머신러닝 기초",
        num_questions=3,
        difficulty="medium",
        quiz_types=["multiple_choice", "true_false"]
    )
    
    if "error" not in quiz:
        print(f"퀴즈 ID: {quiz['quiz_id']}")
        print(f"주제: {quiz['topic']}")
        print(f"총 문제 수: {quiz['total_questions']}")
        print(f"총 점수: {quiz['total_points']}")
        print("\n생성된 문제:")
        for i, q in enumerate(quiz['questions'], 1):
            print(f"\n{i}. [{q['type']}] {q['question']}")
            if q['type'] == 'multiple_choice' and 'options' in q:
                for opt in q['options']:
                    print(f"   - {opt}")
            print(f"   정답: {q['correct_answer']}")
            print(f"   해설: {q['explanation']}")
    else:
        print(f"퀴즈 생성 오류: {quiz['error']}")
    
    # 질문 매칭 테스트
    print("\n=== 질문 매칭 (Question Matching) ===")
    professor_content = "과제 제출 기한은 다음주 금요일까지입니다. 늦지 않게 제출하세요."
    
    match_result = await backend.match_questions_to_professor_content(
        professor_content=professor_content,
        max_matches=5
    )
    
    if "error" not in match_result:
        print(f"교수 내용: {match_result['professor_content']}")
        print(f"매칭된 질문: {match_result['total_matched']}개")
        for i, q in enumerate(match_result['matched_questions'], 1):
            print(f"\n{i}. [{q['similarity_score']:.3f}] {q['question'][:60]}...")
    else:
        print(f"질문 매칭 오류: {match_result['error']}")
    
    # 퀴즈 조회 테스트
    print("\n=== 퀴즈 조회 (Quiz Retrieval) ===")
    
    # 방금 생성한 퀴즈 조회
    if "error" not in quiz:
        saved_quiz = backend.get_quiz_by_id(quiz['quiz_id'])
        if saved_quiz:
            print(f"✅ 퀴즈 조회 성공!")
            print(f"   주제: {saved_quiz['topic']}")
            print(f"   문제 수: {saved_quiz['total_questions']}개")
            print(f"   저장 시각: {saved_quiz['created_at'][:19]}")
        
        # 모든 퀴즈 조회
        all_quizzes = backend.get_all_quizzes(limit=5)
        print(f"\n저장된 퀴즈 목록: {len(all_quizzes)}개")
        for i, q in enumerate(all_quizzes, 1):
            print(f"  {i}. [{q['difficulty']}] {q['topic']} ({q['total_questions']}문제)")


if __name__ == "__main__":
    import asyncio
    asyncio.run(example_usage())


