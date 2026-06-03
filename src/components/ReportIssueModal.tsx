import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import {
  colors,
  typography,
  spacing,
  radius,
  shadows,
  colorWithOpacity,
} from '../design-system/tokens';
import { itemService, SubstituteSuggestion } from '../services/item.service';

const NOT_FOUND_OPTION = 'Item Missing / Not in Bin';

export interface ReportIssueCurrentItem {
  itemId: string;
  itemCode: string;
  orderId: string;
  name: string;
}

interface ReportIssueModalProps {
  visible: boolean;
  onClose: () => void;
  currentItem?: ReportIssueCurrentItem | null;
  onSubmit?: (issueType: string, substituteSku?: string) => void;
}

export default function ReportIssueModal({
  visible,
  onClose,
  currentItem,
  onSubmit,
}: ReportIssueModalProps) {
  const [step, setStep] = useState<'issue' | 'substitute'>('issue');
  const [selectedIssue, setSelectedIssue] = useState('');
  const [substitutes, setSubstitutes] = useState<SubstituteSuggestion[]>([]);
  const [loadingSubstitutes, setLoadingSubstitutes] = useState(false);

  useEffect(() => {
    if (!visible) {
      setStep('issue');
      setSelectedIssue('');
      setSubstitutes([]);
    }
  }, [visible]);

  const handleSelectIssue = async (issueType: string) => {
    setSelectedIssue(issueType);
    if (issueType === NOT_FOUND_OPTION && currentItem?.itemCode && currentItem?.orderId) {
      setStep('substitute');
      setLoadingSubstitutes(true);
      try {
        const data = await itemService.getSubstitutes(
          currentItem.itemCode,
          currentItem.orderId,
          5
        );
        setSubstitutes(data ?? []);
      } catch {
        setSubstitutes([]);
      } finally {
        setLoadingSubstitutes(false);
      }
    } else {
      onSubmit?.(issueType);
      onClose();
    }
  };

  const handleSelectSubstitute = (substituteSku?: string) => {
    onSubmit?.(NOT_FOUND_OPTION, substituteSku);
    onClose();
  };

  const handleClose = () => {
    setStep('issue');
    setSelectedIssue('');
    setSubstitutes([]);
    onClose();
  };

  const handleBackFromSubstitutes = () => {
    setStep('issue');
    setSelectedIssue('');
    setSubstitutes([]);
  };

  const issueOptions = [
    'Item Damaged',
    NOT_FOUND_OPTION,
    'Item Expired',
    'Wrong Item in Bin',
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <TouchableWithoutFeedback onPress={handleClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>
      <View style={styles.modalContent}>
        {step === 'issue' && (
          <>
            <View style={styles.header}>
              <View style={styles.titleContainer}>
                <Text style={styles.icon}>🚨</Text>
                <Text style={styles.title}>Report Issue</Text>
              </View>
              <Text style={styles.subtitle}>Why can't you pick this item?</Text>
            </View>

            <View style={styles.optionsContainer}>
              {issueOptions.map((option) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.optionItem,
                    selectedIssue === option && styles.optionItemSelected,
                  ]}
                  onPress={() => handleSelectIssue(option)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selectedIssue === option && styles.optionTextSelected,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {step === 'substitute' && (
          <>
            <View style={styles.header}>
              <View style={styles.titleContainer}>
                <Text style={styles.icon}>🔄</Text>
                <Text style={styles.title}>Suggest Substitutes</Text>
              </View>
              <Text style={styles.subtitle}>
                Item not found. Choose a substitute or refund.
              </Text>
            </View>

            {loadingSubstitutes ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.loadingText}>Loading suggestions...</Text>
              </View>
            ) : (
              <ScrollView
                style={styles.substitutesScroll}
                contentContainerStyle={styles.substitutesContent}
                showsVerticalScrollIndicator={false}
              >
                {substitutes.map((s) => (
                  <TouchableOpacity
                    key={s.code}
                    style={styles.substituteItem}
                    onPress={() => handleSelectSubstitute(s.code)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.substituteName}>{s.name}</Text>
                    {s.price != null && (
                      <Text style={styles.substitutePrice}>₹{s.price}</Text>
                    )}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.substituteItem, styles.noSubstituteItem]}
                  onPress={() => handleSelectSubstitute()}
                  activeOpacity={0.8}
                >
                  <Text style={styles.noSubstituteText}>No substitute - Refund</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBackFromSubstitutes}
              activeOpacity={0.8}
            >
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          </>
        )}

        {step === 'issue' && (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleClose}
            activeOpacity={0.8}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.large,
    borderTopRightRadius: radius.large,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.l,
    paddingBottom: spacing.xl + spacing.m,
    maxHeight: '80%',
    ...shadows.large,
  },
  header: {
    marginBottom: spacing.xl,
    gap: spacing.xs,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  icon: {
    fontSize: 24,
  },
  title: {
    ...typography.h3,
    fontWeight: '700',
    color: colors.priority.high,
  },
  subtitle: {
    ...typography.b2,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  optionsContainer: {
    gap: spacing.s,
    marginBottom: spacing.xl,
  },
  optionItem: {
    padding: spacing.m,
    borderRadius: radius.medium,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  optionItemSelected: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(107, 70, 193, 0.1)',
  },
  optionText: {
    ...typography.b1,
    fontWeight: '600',
    color: colors.text.primary,
  },
  optionTextSelected: {
    color: colors.primary,
    fontWeight: '700',
  },
  loadingContainer: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.m,
  },
  loadingText: {
    ...typography.b2,
    color: colors.text.secondary,
  },
  substitutesScroll: {
    maxHeight: 280,
  },
  substitutesContent: {
    gap: spacing.s,
    paddingBottom: spacing.m,
  },
  substituteItem: {
    padding: spacing.m,
    borderRadius: radius.medium,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  substituteName: {
    ...typography.b1,
    fontWeight: '600',
    color: colors.text.primary,
  },
  substitutePrice: {
    ...typography.bodySmall,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  noSubstituteItem: {
    borderColor: colorWithOpacity.error(0.5),
    backgroundColor: colorWithOpacity.error(0.05),
  },
  noSubstituteText: {
    ...typography.b1,
    fontWeight: '600',
    color: colors.priority.high,
  },
  backButton: {
    paddingVertical: spacing.m,
    alignItems: 'center',
    marginTop: spacing.s,
  },
  backButtonText: {
    ...typography.b1,
    fontWeight: '600',
    color: colors.text.secondary,
  },
  cancelButton: {
    paddingVertical: spacing.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    ...typography.b1,
    fontWeight: '600',
    color: colors.text.secondary,
  },
});
