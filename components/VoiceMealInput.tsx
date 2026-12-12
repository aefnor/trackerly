import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { File } from "expo-file-system";
import api from "@/axios/api";
import { DiaryButton, diaryStyles as styles, requestMessage } from "./DiaryControls";

async function recordingBase64(uri: string) {
  if (Platform.OS !== "web") {
    const file = new File(uri);
    try {
      return await file.base64();
    } finally {
      if (file.exists) file.delete();
    }
  }
  const blob = await (await fetch(uri)).blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export default function VoiceMealInput({ onTranscript }: { onTranscript: (value: string) => void }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setWorking(true);
    setError("");
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError("Allow microphone access to record your description.");
        return;
      }
      await setAudioModeAsync({ allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: 25 });
      setRecording(true);
    } catch {
      setError("Couldn’t start the microphone.");
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    } finally {
      setWorking(false);
    }
  }

  async function finish() {
    setWorking(true);
    setError("");
    try {
      if (recorder.isRecording) await recorder.stop();
      setRecording(false);
      if (!recorder.uri) {
        setError("No recording was captured.");
        return;
      }
      const audio = await recordingBase64(recorder.uri);
      if (!audio || audio.length > 4_000_000) {
        setError("Record a shorter meal description.");
        return;
      }
      const { data } = await api.post<{ text: string }>(
        "/voice-transcriptions/", { audio_base64: audio }, { timeout: 30000 }
      );
      if (data.text.trim()) onTranscript(data.text);
      else setError("No speech was recognized.");
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t transcribe the recording."));
    } finally {
      setRecording(false);
      setWorking(false);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  }

  return (
    <View style={styles.actions}>
      <Text style={styles.muted}>Voice recordings are sent to OpenAI for transcription. Review the text before logging it.</Text>
      <DiaryButton label={recording ? "Finish and transcribe" : "Record meal description"}
        disabled={working} onPress={() => void (recording ? finish() : start())} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}
