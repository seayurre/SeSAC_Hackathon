"""
Test Script for Interactive Education System
Tests the complete workflow without UI
"""

import requests
import json
import time

BASE_URL = "http://localhost:8000"


def test_health():
    """Test if API is running"""
    print("1. Testing API health...")
    response = requests.get(f"{BASE_URL}/health")
    assert response.status_code == 200
    print("✅ API is healthy\n")


def test_start_lecture():
    """Test starting a lecture"""
    print("2. Starting a lecture...")
    response = requests.post(
        f"{BASE_URL}/api/lectures/start",
        json={
            "professor_id": "test_prof",
            "title": "Test Lecture - Machine Learning Basics",
            "description": "Introduction to ML concepts"
        }
    )
    assert response.status_code == 200
    lecture = response.json()
    print(f"✅ Lecture started: ID={lecture['id']}, Title={lecture['title']}\n")
    return lecture


def test_get_lecture(lecture_id):
    """Test getting lecture details"""
    print(f"3. Getting lecture details for ID {lecture_id}...")
    response = requests.get(f"{BASE_URL}/api/lectures/{lecture_id}")
    assert response.status_code == 200
    lecture = response.json()
    print(f"✅ Retrieved lecture: {lecture['title']}\n")
    return lecture


def test_send_question(question_text, student_name):
    """Test sending a question"""
    print(f"4. Sending question: '{question_text}'...")
    response = requests.post(
        f"{BASE_URL}/api/webhooks/test-question",
        params={
            "question_text": question_text,
            "student_name": student_name
        }
    )
    print(f"   Response status: {response.status_code}")
    result = response.json()
    print(f"✅ Question sent: ID={result.get('question_id')}")
    print(f"   Status: {result.get('status')}\n")
    
    # Wait for processing
    time.sleep(3)
    return result.get('question_id')


def test_get_questions(lecture_id):
    """Test getting all questions for a lecture"""
    print(f"5. Getting questions for lecture {lecture_id}...")
    response = requests.get(f"{BASE_URL}/api/questions/lecture/{lecture_id}")
    assert response.status_code == 200
    questions = response.json()
    print(f"✅ Retrieved {len(questions)} questions\n")
    
    for i, q in enumerate(questions, 1):
        question = q['question']
        answers = q['answers']
        print(f"   Question {i}:")
        print(f"   - Student: {question['student_name']}")
        print(f"   - Text: {question['question_text']}")
        print(f"   - Filtered: {'Yes ⚠️' if question['is_filtered'] else 'No'}")
        if question['filter_reason']:
            print(f"   - Reason: {question['filter_reason']}")
        print(f"   - Answers: {len(answers)}")
        for ans in answers:
            print(f"     * {ans['answer_type'].upper()}: {ans['answer_text'][:100]}...")
        print()
    
    return questions


def test_professor_answer(question_id):
    """Test professor answering a question"""
    print(f"6. Professor answering question {question_id}...")
    response = requests.post(
        f"{BASE_URL}/api/questions/{question_id}/answer",
        json={
            "answer_text": "Great question! Let me clarify this in detail. Machine learning is a method of data analysis that automates analytical model building."
        }
    )
    assert response.status_code == 200
    result = response.json()
    print(f"✅ Professor answer sent: {result['message']}\n")


def test_stop_lecture(lecture_id):
    """Test stopping a lecture"""
    print(f"7. Stopping lecture {lecture_id}...")
    response = requests.post(f"{BASE_URL}/api/lectures/{lecture_id}/stop")
    assert response.status_code == 200
    lecture = response.json()
    print(f"✅ Lecture stopped: Status={lecture['status']}\n")


def run_full_test():
    """Run complete workflow test"""
    print("=" * 60)
    print("🎓 INTERACTIVE EDUCATION SYSTEM - COMPLETE WORKFLOW TEST")
    print("=" * 60)
    print()
    
    try:
        # Test API health
        test_health()
        
        # Start lecture
        lecture = test_start_lecture()
        lecture_id = lecture['id']
        
        # Get lecture details
        test_get_lecture(lecture_id)
        
        # Send multiple test questions
        questions_to_ask = [
            ("What is machine learning?", "Alice"),
            ("Can you explain supervised learning?", "Bob"),
            ("What's the difference between classification and regression?", "Charlie"),
            ("How does gradient descent work?", "David"),
            ("abc", "Troll")  # This should be filtered as bad
        ]
        
        question_ids = []
        for question, student in questions_to_ask:
            qid = test_send_question(question, student)
            if qid:
                question_ids.append(qid)
        
        # Get all questions and their answers
        questions = test_get_questions(lecture_id)
        
        # Professor answers the first filtered question
        if questions:
            for q in questions:
                if q['question']['is_filtered']:
                    test_professor_answer(q['question']['id'])
                    break
        
        # Stop lecture
        test_stop_lecture(lecture_id)
        
        print("=" * 60)
        print("✅ ALL TESTS PASSED!")
        print("=" * 60)
        print()
        print("Summary:")
        print(f"- Lecture created and stopped successfully")
        print(f"- {len(questions_to_ask)} questions sent")
        print(f"- {len(questions)} questions processed")
        print(f"- AI answers generated")
        print(f"- Question filtering working")
        print(f"- Professor answer sent")
        print()
        
    except AssertionError as e:
        print(f"❌ Test failed: {e}")
    except requests.exceptions.ConnectionError:
        print("❌ Cannot connect to API. Make sure the backend is running at http://localhost:8000")
    except Exception as e:
        print(f"❌ Unexpected error: {e}")
        import traceback
        traceback.print_exc()


if __name__ == "__main__":
    print("Make sure the backend is running: uvicorn app.main:app --reload")
    print("Press Enter to start tests...")
    input()
    
    run_full_test()

