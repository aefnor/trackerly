import { useEffect, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import api from "@/axios/api";
import { DiaryButton, DiaryField, diaryStyles as styles, requestMessage } from "@/components/DiaryControls";

type Profile = { username: string; first_name: string; last_name: string };
const fields = [["username", "Username"], ["first_name", "First name"], ["last_name", "Last name"]] as const;

export default function EditProfileScreen() {
  const navigation = useNavigation<any>();
  const [profile, setProfile] = useState<Profile>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.get<Profile>("/session/", { signal: controller.signal })
      .then(({ data }) => setProfile({ username: data.username, first_name: data.first_name, last_name: data.last_name }))
      .catch((failure) => {
        if (!controller.signal.aborted) setError(requestMessage(failure, "Couldn’t load your profile."));
      });
    return () => controller.abort();
  }, []);

  async function save() {
    if (!profile) return;
    setSaving(true);
    setError("");
    try {
      await api.patch("/profile/", profile);
      navigation.navigate("profile");
    } catch (failure) {
      setError(requestMessage(failure, "Couldn’t save your profile."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>Edit profile</Text>
      {!profile && !error ? <ActivityIndicator /> : null}
      {profile && (
        <View style={styles.panel}>
          {fields.map(([field, label]) => (
            <DiaryField key={field} label={label} value={profile[field]} maxLength={80} editable={!saving}
              onChangeText={(value) => setProfile((previous) => previous && { ...previous, [field]: value })} />
          ))}
          <View style={styles.actions}>
            <DiaryButton label="Save profile" primary onPress={() => void save()}
              disabled={saving || Object.values(profile).some((value) => !value.trim())} />
            <DiaryButton label="Cancel" disabled={saving} onPress={() => navigation.navigate("profile")} />
          </View>
        </View>
      )}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}
