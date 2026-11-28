import React, { useState, useEffect } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";

export interface FileDetails {
  fileName: string;
  author: string;
  description: string;
}

export interface FileDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (details: FileDetails) => void;
  initialValues?: Partial<FileDetails>;
}

const MAX_WORDS = 20;

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export default function FileDetailsModal({
  visible,
  onClose,
  onSubmit,
  initialValues,
}: FileDetailsModalProps): React.JSX.Element {
  const [fileName, setFileName] = useState<string>(initialValues?.fileName ?? "");
  const [author, setAuthor] = useState<string>(initialValues?.author ?? "");
  const [description, setDescription] = useState<string>(
    initialValues?.description ?? ""
  );
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (visible) {
      setFileName(initialValues?.fileName ?? "");
      setAuthor(initialValues?.author ?? "");
      setDescription(initialValues?.description ?? "");
      setError("");
    }
  }, [visible, initialValues]);

  const wordCount = countWords(description);
  const isOverLimit = wordCount > MAX_WORDS;

  const handleDescriptionChange = (text: string): void => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= MAX_WORDS) {
      setDescription(text);
      if (error) setError("");
    } else {
      const match = text.match(/^(?:\s*\S+){1,20}/);
      setDescription(match ? match[0] : words.slice(0, MAX_WORDS).join(" "));
      setError(`Description is limited to ${MAX_WORDS} words.`);
    }
  };

  const handleSave = (): void => {
    const cleanName = fileName.trim();
    const cleanAuthor = author.trim();
    const cleanDesc = description.trim();

    if (!cleanName) {
      setError("Please enter a file name.");
      return;
    }
    if (!cleanAuthor) {
      setError("Please enter an author.");
      return;
    }
    if (countWords(cleanDesc) > MAX_WORDS) {
      setError(`Description must be ${MAX_WORDS} words or fewer.`);
      return;
    }

    onSubmit({
      fileName: cleanName,
      author: cleanAuthor,
      description: cleanDesc,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.backdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "android" ? "height" : "padding"}
            style={styles.centeredWrapper}
          >
            <TouchableWithoutFeedback onPress={() => {}}>
              <View style={styles.dialogCard}>
                <Text style={styles.title}>File Details</Text>

                <Text style={styles.label}>File Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. quarterly-report.pdf"
                  placeholderTextColor="#8E8E93"
                  value={fileName}
                  onChangeText={(val: string) => {
                    setFileName(val);
                    if (error) setError("");
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                />

                <Text style={styles.label}>Author</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Jane Doe"
                  placeholderTextColor="#8E8E93"
                  value={author}
                  onChangeText={(val: string) => {
                    setAuthor(val);
                    if (error) setError("");
                  }}
                  autoCapitalize="words"
                  returnKeyType="next"
                />

                <View style={styles.labelRow}>
                  <Text style={styles.label}>Short Description</Text>
                  <Text
                    style={[
                      styles.wordCounter,
                      isOverLimit && styles.wordCounterError,
                    ]}
                  >
                    {wordCount}/{MAX_WORDS} words
                  </Text>
                </View>

                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Up to 20 words..."
                  placeholderTextColor="#8E8E93"
                  value={description}
                  onChangeText={handleDescriptionChange}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <View style={styles.actions}>
                  <TouchableOpacity
                    onPress={onClose}
                    style={styles.button}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleSave}
                    style={[styles.button, styles.primaryButton]}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.saveText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  centeredWrapper: {
    width: "100%",
  },
  dialogCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    elevation: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: "500",
    color: "#374151",
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  wordCounter: {
    fontSize: 12,
    color: "#6B7280",
  },
  wordCounterError: {
    color: "#DC2626",
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: "#111827",
    backgroundColor: "#F9FAFB",
    marginBottom: 14,
  },
  textArea: {
    minHeight: 84,
    marginBottom: 8,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 13,
    marginTop: 2,
    marginBottom: 8,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 8,
    gap: 10,
  },
  button: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
  },
  primaryButton: {
    backgroundColor: "#2563EB",
  },
  cancelText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#4B5563",
  },
  saveText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#FFFFFF",
  },
});