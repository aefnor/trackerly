import { useCallback, useState } from "react";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { ActivityIndicator, Platform, ScrollView, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api from "@/axios/api";
import { DiaryButton, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";
import MainPageButton from "@/components/MainPageButton";
import { clearScheduledReminders } from "@/services/reminders";
import HealthSyncCard from "@/components/HealthSyncCard";
import { pauseHealthSync } from "@/services/healthSync";

type Profile = { id: number; username: string; email: string; first_name: string; last_name: string };

export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const [profile, setProfile] = useState<Profile>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get<Profile>("/session/", { signal: controller.signal }).then(({ data }) => {
      setProfile(data);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load your profile."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []));

  async function signOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      await AsyncStorage.removeItem("token");
      await clearScheduledReminders().catch(() => {});
      await pauseHealthSync().catch(() => {});
      if (Platform.OS === "web") navigation.replace("signin");
      else navigation.reset({ index: 0, routes: [{ name: "signin" }] });
    } catch {
      setSignOutError("Couldn’t sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MainPageButton />
      <Text accessibilityRole="header" style={styles.title}>Profile</Text>
      {loading ? <ActivityIndicator /> : error ? (
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      ) : profile && (
        <View style={styles.panel}>
          <Text style={styles.heading}>{profile.first_name} {profile.last_name}</Text>
          <Text style={styles.muted}>@{profile.username}</Text>
          <Text style={styles.muted}>{profile.email}</Text>
          <View style={styles.actions}>
            <DiaryButton label="Edit profile" primary onPress={() => navigation.navigate("editprofile")} />
            <DiaryButton label="Nutrition goals and progress" onPress={() => navigation.navigate("progress")} />
          </View>
        </View>
      )}
      {profile && <HealthSyncCard userId={profile.id} />}
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.heading}>Account</Text>
        <View style={styles.actions}>
          <DiaryButton label={signingOut ? "Signing out…" : "Sign out"} disabled={signingOut}
            onPress={() => void signOut()} />
        </View>
        {signOutError ? <Text accessibilityRole="alert" style={styles.error}>{signOutError}</Text> : null}
      </View>
    </ScrollView>
  );
}
