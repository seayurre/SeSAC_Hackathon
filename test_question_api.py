#!/usr/bin/env python3
"""
Simple test script to verify the student question API endpoint works
Usage: python test_question_api.py <lecture_id>
"""

import sys
import requests
import json

def test_student_question(lecture_id, student_name="Test Student", question_text="What is the main topic of this lecture?"):
    """Test the student question submission endpoint"""
    
    url = f"http://localhost:8000/api/webhooks/student-question"
    
    payload = {
        "lecture_id": lecture_id,
        "student_name": student_name,
        "question_text": question_text
    }
    
    print(f"🚀 Testing student question API...")
    print(f"📍 URL: {url}")
    print(f"📦 Payload: {json.dumps(payload, indent=2)}")
    print()
    
    try:
        response = requests.post(url, json=payload)
        
        print(f"📊 Status Code: {response.status_code}")
        print(f"📄 Response: {json.dumps(response.json(), indent=2)}")
        
        if response.status_code == 200:
            print("\n✅ SUCCESS! Question submitted successfully!")
            print("👀 Check the professor dashboard - the question should appear there.")
        else:
            print(f"\n❌ ERROR: {response.status_code}")
            
    except requests.exceptions.ConnectionError:
        print("❌ ERROR: Could not connect to backend. Make sure it's running on localhost:8000")
    except Exception as e:
        print(f"❌ ERROR: {str(e)}")


def test_test_question_endpoint(question_text="This is a test question"):
    """Test the test question endpoint (finds active lecture automatically)"""
    
    url = f"http://localhost:8000/api/webhooks/test-question"
    
    params = {
        "question_text": question_text,
        "student_name": "Test Student"
    }
    
    print(f"🚀 Testing test question API (auto-finds active lecture)...")
    print(f"📍 URL: {url}")
    print(f"📦 Params: {json.dumps(params, indent=2)}")
    print()
    
    try:
        response = requests.post(url, params=params)
        
        print(f"📊 Status Code: {response.status_code}")
        print(f"📄 Response: {json.dumps(response.json(), indent=2)}")
        
        if response.status_code == 200:
            print("\n✅ SUCCESS! Question submitted successfully!")
            print("👀 Check the professor dashboard - the question should appear there.")
        else:
            print(f"\n❌ ERROR: {response.status_code}")
            
    except requests.exceptions.ConnectionError:
        print("❌ ERROR: Could not connect to backend. Make sure it's running on localhost:8000")
    except Exception as e:
        print(f"❌ ERROR: {str(e)}")


if __name__ == "__main__":
    print("=" * 60)
    print("STUDENT QUESTION API TESTER")
    print("=" * 60)
    print()
    
    if len(sys.argv) > 1:
        lecture_id = int(sys.argv[1])
        test_student_question(lecture_id)
    else:
        print("No lecture ID provided. Testing with test-question endpoint...")
        print("(This will use the most recent active lecture)")
        print()
        test_test_question_endpoint()
    
    print()
    print("=" * 60)

