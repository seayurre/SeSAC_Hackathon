# JSON API 가이드

`lm_backend_complete.py`의 모든 주요 메서드는 이제 **Dict** 또는 **JSON 문자열**을 반환할 수 있습니다.

## 📋 지원되는 메서드

모든 메서드에 `return_json=False` (기본값) 파라미터가 추가되었습니다:

### 1. 질문 처리 메서드

#### `process_question()`
```python
# Dict 반환 (기본)
result = await backend.process_question(
    question="머신러닝이란?",
    return_json=False  # 기본값
)

# JSON 문자열 반환
result_json = await backend.process_question(
    question="머신러닝이란?",
    return_json=True
)
```

#### `process_response_with_context()`
```python
# Dict 반환
result = await backend.process_response_with_context(
    question="질문",
    response="답변",
    context=context_items
)

# JSON 반환
result_json = await backend.process_response_with_context(
    question="질문",
    response="답변",
    context=context_items,
    return_json=True
)
```

#### `generate_answer_with_context()`
```python
# FastAPI용 메서드 - Dict 또는 JSON 반환
result = await backend.generate_answer_with_context(
    question="What is ML?",
    context=["ML is...", "AI is..."],
    return_json=True  # JSON 문자열로 반환
)
```

### 2. 퀴즈 관련 메서드

#### `generate_quiz()`
```python
# Dict 반환 (기본)
quiz = await backend.generate_quiz(
    topic="Python 기초",
    num_questions=5,
    return_json=False
)

# JSON 반환
quiz_json = await backend.generate_quiz(
    topic="Python 기초",
    num_questions=5,
    return_json=True
)
```

#### `generate_quiz_from_context()`
```python
# 특정 컨텍스트 ID로 퀴즈 생성
quiz = await backend.generate_quiz_from_context(
    context_ids=["ctx_1", "ctx_2"],
    num_questions=3,
    return_json=True
)
```

#### `get_quiz_by_id()`
```python
# ID로 퀴즈 조회
quiz = backend.get_quiz_by_id("quiz_id", return_json=True)
```

#### `get_all_quizzes()`
```python
# 모든 퀴즈 조회
all_quizzes = backend.get_all_quizzes(
    course_id="cs101",
    limit=10,
    return_json=True
)
```

#### `get_quizzes_by_topic()`
```python
# 주제로 검색
quizzes = backend.get_quizzes_by_topic(
    topic_keyword="머신러닝",
    return_json=True
)
```

### 3. 질문 매칭 메서드

#### `match_questions_to_professor_content()`
```python
# 교수 내용과 매칭되는 질문 찾기
matches = await backend.match_questions_to_professor_content(
    professor_content="과제 마감일은 금요일입니다",
    max_matches=10,
    return_json=True
)
```

#### `find_unanswered_questions_for_content()`
```python
# 미답변 질문만 찾기
unanswered = await backend.find_unanswered_questions_for_content(
    professor_content="시험 범위는...",
    return_json=True
)
```

#### `suggest_professor_answer_targets()`
```python
# 교수가 답변할 질문 제안
suggestions = await backend.suggest_professor_answer_targets(
    professor_content="다음 주제에 대해...",
    top_n=5,
    return_json=True
)
```

#### `analyze_content_coverage()`
```python
# 내용 커버리지 분석
coverage = await backend.analyze_content_coverage(
    professor_content="이번 강의에서...",
    return_json=True
)
```

## 🔄 기존 코드와의 호환성

### ✅ 기존 코드는 변경 없이 동작
```python
# 기존 코드 - 그대로 동작
result = await backend.process_question("질문")
print(result["response"])  # Dict 접근

# 새로운 코드 - JSON 반환
result_json = await backend.process_question("질문", return_json=True)
data = json.loads(result_json)
print(data["response"])
```

### ✅ FastAPI 통합 예시
```python
from fastapi import FastAPI
from lm_backend_complete import LMBackend
import json

app = FastAPI()
backend = LMBackend()

@app.post("/api/question")
async def ask_question(question: str):
    # 방법 1: Dict 반환 (FastAPI가 자동으로 JSON 변환)
    return await backend.process_question(question)

@app.post("/api/question/json")
async def ask_question_json(question: str):
    # 방법 2: 직접 JSON 문자열 반환
    result = await backend.process_question(question, return_json=True)
    # FastAPI Response로 감싸서 반환
    from fastapi.responses import JSONResponse
    return JSONResponse(content=json.loads(result))

@app.post("/api/quiz/generate")
async def generate_quiz(topic: str, num_questions: int = 5):
    # Dict 반환 - FastAPI가 자동 JSON 변환
    return await backend.generate_quiz(
        topic=topic,
        num_questions=num_questions
    )

@app.get("/api/quiz/{quiz_id}")
def get_quiz(quiz_id: str, as_json: bool = False):
    # 옵션에 따라 Dict 또는 JSON 반환
    return backend.get_quiz_by_id(quiz_id, return_json=as_json)
```

## 💡 사용 권장사항

### Dict 사용 (return_json=False) - 기본값
- Python 코드 내에서 직접 사용
- FastAPI에서 자동 JSON 변환 활용
- 타입 체크가 필요한 경우
- 빠른 접근이 필요한 경우

```python
result = await backend.process_question("질문")
if result["needs_professor"]:
    print("교수님 답변 필요")
```

### JSON 사용 (return_json=True)
- 파일로 저장
- 외부 시스템과 통신
- 네트워크 전송
- API 응답 (명시적으로 JSON 문자열이 필요한 경우)

```python
# 파일 저장
quiz_json = await backend.generate_quiz("AI", return_json=True)
with open("quiz.json", "w", encoding="utf-8") as f:
    f.write(quiz_json)

# 외부 API로 전송
import requests
response = requests.post(
    "https://api.example.com/quiz",
    headers={"Content-Type": "application/json"},
    data=quiz_json
)
```

## 📦 일괄 변환 예시

### 여러 결과를 JSON 배열로 저장
```python
import asyncio
import json

async def save_multiple_quizzes():
    backend = LMBackend()
    
    topics = ["Python", "JavaScript", "SQL"]
    quizzes = []
    
    for topic in topics:
        # Dict로 받아서 리스트에 추가
        quiz = await backend.generate_quiz(topic, num_questions=3)
        quizzes.append(quiz)
    
    # 전체를 JSON 파일로 저장
    with open("all_quizzes.json", "w", encoding="utf-8") as f:
        json.dump(quizzes, f, ensure_ascii=False, indent=2)
    
    print(f"✅ {len(quizzes)}개 퀴즈 저장 완료!")

asyncio.run(save_multiple_quizzes())
```

## 🎯 핵심 장점

1. **하위 호환성**: 기존 코드는 수정 없이 그대로 동작
2. **유연성**: 필요에 따라 Dict 또는 JSON 선택 가능
3. **일관성**: 모든 주요 메서드가 동일한 패턴 지원
4. **FastAPI 친화적**: Dict 반환으로 자동 JSON 변환 활용

## 🔍 전체 메서드 요약

| 메서드 | return_json 지원 | 비고 |
|--------|-----------------|------|
| `process_question()` | ✅ | 메인 질문 처리 |
| `process_response_with_context()` | ✅ | 응답+컨텍스트 처리 |
| `generate_answer_with_context()` | ✅ | FastAPI용 메서드 |
| `generate_quiz()` | ✅ | 퀴즈 생성 |
| `generate_quiz_from_context()` | ✅ | 컨텍스트 기반 퀴즈 |
| `get_quiz_by_id()` | ✅ | 퀴즈 조회 |
| `get_all_quizzes()` | ✅ | 전체 퀴즈 목록 |
| `get_quizzes_by_topic()` | ✅ | 주제별 검색 |
| `match_questions_to_professor_content()` | ✅ | 질문 매칭 |
| `find_unanswered_questions_for_content()` | ✅ | 미답변 질문 |
| `suggest_professor_answer_targets()` | ✅ | 답변 제안 |
| `analyze_content_coverage()` | ✅ | 커버리지 분석 |

---

**총 12개 메서드**가 `return_json` 파라미터를 지원합니다. 🎉

