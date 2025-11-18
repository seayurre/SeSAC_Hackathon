"""
Test microphone access for Whisper transcription
Run this to check if your microphone is working
"""

import sounddevice as sd
import numpy as np

print("🎤 Testing Microphone Access")
print("=" * 50)

# List all audio devices
print("\n📋 Available Audio Devices:")
print(sd.query_devices())

print("\n" + "=" * 50)

# Get default input device
try:
    default_device = sd.query_devices(kind='input')
    print(f"\n✅ Default Input Device:")
    print(f"   Name: {default_device['name']}")
    print(f"   Channels: {default_device['max_input_channels']}")
    print(f"   Sample Rate: {default_device['default_samplerate']}")
except Exception as e:
    print(f"\n❌ Error getting default input device: {e}")
    print("\n💡 Fix: Make sure you have a microphone connected and enabled")
    exit(1)

# Test recording
print("\n🎙️  Testing 3-second recording...")
print("   (Speak into your microphone now!)")

try:
    duration = 3  # seconds
    sample_rate = 16000
    
    recording = sd.rec(
        int(duration * sample_rate),
        samplerate=sample_rate,
        channels=1,
        dtype=np.float32
    )
    sd.wait()  # Wait until recording is finished
    
    # Check if we got audio data
    max_amplitude = np.abs(recording).max()
    
    print(f"\n✅ Recording successful!")
    print(f"   Max amplitude: {max_amplitude:.4f}")
    
    if max_amplitude < 0.001:
        print("\n⚠️  WARNING: Audio level is very low!")
        print("   Possible issues:")
        print("   - Microphone is muted")
        print("   - Wrong microphone selected")
        print("   - Microphone volume too low")
        print("\n   Check your system sound settings")
    else:
        print("\n🎉 Microphone is working correctly!")
        print("   You can now use the transcription feature")
    
except Exception as e:
    print(f"\n❌ Error recording audio: {e}")
    print("\n💡 Possible fixes:")
    print("   1. Check if microphone is enabled in Windows settings")
    print("   2. Try running as administrator")
    print("   3. Check Windows privacy settings for microphone access")
    exit(1)

print("\n" + "=" * 50)

