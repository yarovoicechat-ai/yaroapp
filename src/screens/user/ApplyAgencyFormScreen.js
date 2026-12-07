import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  StatusBar,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { pick, types } from '@react-native-documents/picker';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { uploadToCloudinary } from '../../utils/cloudinaryUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';

const STEPS = [
  { key: 'business', title: 'Business Profile', sub: 'Agency details & category' },
  { key: 'leadership', title: 'Agency Manager', sub: 'Manager contact info' },
  { key: 'operations', title: 'Capacity & Payout', sub: 'Hosts count & bank info' },
  { key: 'documents', title: 'Verification & Terms', sub: 'Documents & agreement' },
];

const AGENCY_CATEGORIES = [
  {
    key: 'group_voice_room',
    label: 'Group Voice Room Agency',
    desc: 'Manage voice party rooms & audio room hosts',
    icon: 'account-voice',
    color: '#059669',
    bg: '#ECFDF5',
  },
  {
    key: 'live_agency',
    label: 'Live Agency',
    desc: 'Manage live video broadcasters & live streaming hosts',
    icon: 'video-wireless',
    color: '#7C3AED',
    bg: '#F5F3FF',
  },
];

const HOST_COUNT_OPTIONS = ['5-10', '10-25', '25-50', '50-100', '100+'];
const MONTHLY_HOURS_OPTIONS = ['500+', '1000+', '3000+', '5000+'];

export default function ApplyAgencyFormScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 28);
  const { user } = useContext(AuthContext);

  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState('');

  // Form fields (mirroring Referral Agency Application Portal + 2 Categories)
  const [businessName, setBusinessName] = useState('');
  const [agencyCategories, setAgencyCategories] = useState(['group_voice_room']);
  const [agencyLogo, setAgencyLogo] = useState(null);
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('India');
  const [address, setAddress] = useState('');

  const [managerName, setManagerName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phoneNumber || '');
  const [age, setAge] = useState(user?.age ? String(user.age) : '');
  const [gender, setGender] = useState(user?.gender || 'female');

  const [expectedHostCount, setExpectedHostCount] = useState('10-25');
  const [targetMonthlyHours, setTargetMonthlyHours] = useState('1000+');
  const [payoutUpiOrBank, setPayoutUpiOrBank] = useState('');

  const [aadharFront, setAadharFront] = useState(null);
  const [aadharBack, setAadharBack] = useState(null);
  const [panCard, setPanCard] = useState(null);
  const [selfieWithIdCard, setSelfieWithIdCard] = useState(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const toggleCategory = (catKey) => {
    setAgencyCategories((prev) => {
      if (prev.includes(catKey)) {
        if (prev.length === 1) {
          AlertService.show('Required', 'Select at least one Agency Category.', 'info');
          return prev;
        }
        return prev.filter((c) => c !== catKey);
      }
      return [...prev, catKey];
    });
  };

  const pickImageFile = async (setter) => {
    try {
      const [result] = await pick({ type: [types.images] });
      if (result) {
        setter({
          uri: result.uri,
          name: result.name || result.fileName || 'document.jpg',
          type: result.type || result.mimeType || 'image/jpeg',
        });
      }
    } catch (e) {
      if (e?.code !== 'DOCUMENT_PICKER_CANCELED' && e?.code !== 'OPERATION_CANCELED' && e?.code !== 'CANCELED') {
        AlertService.show('Error', 'Could not open file picker.', 'error');
      }
    }
  };

  const validateStep = (targetStep) => {
    if (targetStep === 0) {
      if (!businessName.trim() || !city.trim() || !address.trim()) {
        AlertService.show('Required', 'Please enter Agency Name, City, and Address.', 'warning');
        return false;
      }
      if (agencyCategories.length === 0) {
        AlertService.show('Required', 'Please select at least one Agency Category.', 'warning');
        return false;
      }
    } else if (targetStep === 1) {
      if (!managerName.trim() || !phone.trim() || !email.trim()) {
        AlertService.show('Required', 'Manager Name, Email, and WhatsApp / Phone Number are required.', 'warning');
        return false;
      }
    } else if (targetStep === 2) {
      if (!payoutUpiOrBank.trim()) {
        AlertService.show('Required', 'Please enter your Payout UPI ID or Bank Details.', 'warning');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSubmit = async () => {
    if (!agreedToTerms) {
      AlertService.show('Required', 'Please accept the Yaro Agency Policy & Terms.', 'warning');
      return;
    }

    try {
      setSubmitting(true);
      const uploadedLogo = agencyLogo ? await uploadToCloudinary(agencyLogo, 'host') : '';
      const uploadedAdharFront = aadharFront ? await uploadToCloudinary(aadharFront, 'host') : '';
      const uploadedAdharBack = aadharBack ? await uploadToCloudinary(aadharBack, 'host') : '';
      const uploadedPan = panCard ? await uploadToCloudinary(panCard, 'host') : '';
      const uploadedSelfie = selfieWithIdCard ? await uploadToCloudinary(selfieWithIdCard, 'host') : '';

      const documents = [
        uploadedAdharFront ? { name: 'Aadhaar Front', documentType: 'AdharFront', url: uploadedAdharFront } : null,
        uploadedAdharBack ? { name: 'Aadhaar Back', documentType: 'AdharBack', url: uploadedAdharBack } : null,
        uploadedPan ? { name: 'PAN Card', documentType: 'PAN', url: uploadedPan } : null,
        uploadedSelfie ? { name: 'Selfie with ID Card', documentType: 'SelfieWithID', url: uploadedSelfie } : null,
      ].filter(Boolean);

      const res = await apiUtil.post(
        '/agency/apply-become',
        {
          businessName: businessName.trim(),
          agencyLogo: uploadedLogo,
          agencyCategories,
          state: stateName.trim(),
          district: district.trim(),
          city: city.trim(),
          country: country.trim() || 'India',
          address: address.trim(),
          managerName: managerName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          age: age ? Number(age) : undefined,
          gender,
          expectedHostCount,
          targetMonthlyHours,
          payoutUpiOrBank: payoutUpiOrBank.trim(),
          adharFront: uploadedAdharFront,
          adharBack: uploadedAdharBack,
          panCard: uploadedPan,
          selfieWithIdCard: uploadedSelfie,
          documents,
        },
        { suppressGlobalError: true }
      );

      if (res?.data?.success) {
        setSubmittedId(res.data.data?.applicationId || 'SUBMITTED');
        AlertService.show('Application Submitted!', res.data.message || 'Your agency application is under review.', 'success');
      } else {
        AlertService.show('Error', res?.data?.message || 'Submission failed.', 'error');
      }
    } catch (err) {
      AlertService.show(
        'Submission Error',
        err?.response?.data?.message || 'Could not submit agency application. Please try again.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedId) {
    return (
      <View style={[styles.root, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
        <LinearGradient colors={['#0F172A', '#1E1B4B', '#312E81']} style={StyleSheet.absoluteFillObject} />
        <View style={styles.successCard}>
          <View style={styles.successIconWrap}>
            <Icon name="checkmark-circle" size={56} color="#10B981" />
          </View>
          <Text style={styles.successTitle}>Agency Application Submitted!</Text>
          <Text style={styles.successSub}>
            Your application for &quot;{businessName}&quot; ({agencyCategories.map((c) => c === 'group_voice_room' ? 'Group Voice Room Agency' : 'Live Agency').join(' + ')}) has been submitted. If not reviewed within 3 days, it will be automatically approved.
          </Text>
          <TouchableOpacity
            style={styles.doneBtn}
            activeOpacity={0.85}
            onPress={() => navigation.pop(2)}
          >
            <Text style={styles.doneBtnText}>Back to Join Agency</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      <LinearGradient colors={['#0B0F19', '#1E1B4B', '#172554']} style={StyleSheet.absoluteFillObject} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-back" size={23} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.headerTitle}>Agency Application Portal</Text>
          <Text style={styles.headerSub}>Official Yaro Agency Partner Onboarding</Text>
        </View>
      </View>

      {/* Stepper Indicator */}
      <View style={styles.stepperRow}>
        {STEPS.map((st, idx) => {
          const active = idx === step;
          const done = idx < step;
          return (
            <TouchableOpacity
              key={st.key}
              style={styles.stepCol}
              activeOpacity={0.8}
              onPress={() => {
                if (idx <= step) setStep(idx);
              }}
            >
              <View style={[styles.stepDot, active && styles.stepDotActive, done && styles.stepDotDone]}>
                <Text style={styles.stepDotText}>{done ? '✓' : idx + 1}</Text>
              </View>
              <Text style={[styles.stepLabel, active && styles.stepLabelActive]} numberOfLines={1}>
                {st.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* STEP 1: Business Profile + 2 Agency Categories */}
        {step === 0 && (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>1. Agency Category &amp; Business Profile</Text>

            <Text style={styles.label}>Select Agency Category (Select 1 or Both) *</Text>
            <View style={{ gap: 10, marginBottom: 16 }}>
              {AGENCY_CATEGORIES.map((cat) => {
                const selected = agencyCategories.includes(cat.key);
                return (
                  <TouchableOpacity
                    key={cat.key}
                    activeOpacity={0.85}
                    onPress={() => toggleCategory(cat.key)}
                    style={[styles.catCard, selected && styles.catCardSelected]}
                  >
                    <View style={[styles.catIconBox, { backgroundColor: cat.bg }]}>
                      <MaterialCommunityIcons name={cat.icon} size={24} color={cat.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catTitle}>{cat.label}</Text>
                      <Text style={styles.catDesc}>{cat.desc}</Text>
                    </View>
                    <Icon
                      name={selected ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={selected ? '#10B981' : '#64748B'}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>Agency / Business Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Royal Talent Management Agency"
              placeholderTextColor="#64748B"
              value={businessName}
              onChangeText={setBusinessName}
            />

            <Text style={styles.label}>Agency Logo (Optional)</Text>
            <TouchableOpacity style={styles.uploadBtn} onPress={() => pickImageFile(setAgencyLogo)}>
              {agencyLogo?.uri ? (
                <Image source={{ uri: agencyLogo.uri }} style={styles.previewThumb} />
              ) : (
                <MaterialIcons name="add-photo-alternate" size={22} color="#A78BFA" />
              )}
              <Text style={styles.uploadBtnText}>
                {agencyLogo ? `Selected: ${agencyLogo.name}` : 'Upload Agency Logo Image'}
              </Text>
            </TouchableOpacity>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>State *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Maharashtra"
                  placeholderTextColor="#64748B"
                  value={stateName}
                  onChangeText={setStateName}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>District *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Mumbai"
                  placeholderTextColor="#64748B"
                  value={district}
                  onChangeText={setDistrict}
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>City *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Mumbai"
                  placeholderTextColor="#64748B"
                  value={city}
                  onChangeText={setCity}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Country</Text>
                <TextInput
                  style={styles.input}
                  placeholder="India"
                  placeholderTextColor="#64748B"
                  value={country}
                  onChangeText={setCountry}
                />
              </View>
            </View>

            <Text style={styles.label}>Business Address *</Text>
            <TextInput
              style={[styles.input, { height: 74, textAlignVertical: 'top', paddingTop: 10 }]}
              placeholder="Full business / office address"
              placeholderTextColor="#64748B"
              value={address}
              onChangeText={setAddress}
              multiline
            />
          </View>
        )}

        {/* STEP 2: Agency Manager */}
        {step === 1 && (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>2. Agency Manager Contact Info</Text>

            <Text style={styles.label}>Yaro User ID</Text>
            <View style={[styles.input, { justifyContent: 'center', opacity: 0.75 }]}>
              <Text style={{ color: '#CBD5E1', fontWeight: '700' }}>{user?.userId || '—'}</Text>
            </View>

            <Text style={styles.label}>Manager Full Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter manager full name"
              placeholderTextColor="#64748B"
              value={managerName}
              onChangeText={setManagerName}
            />

            <Text style={styles.label}>WhatsApp / Phone Number *</Text>
            <TextInput
              style={styles.input}
              placeholder="10-digit WhatsApp number"
              placeholderTextColor="#64748B"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>Email Address *</Text>
            <TextInput
              style={styles.input}
              placeholder="manager@example.com"
              placeholderTextColor="#64748B"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Age</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 24"
                  placeholderTextColor="#64748B"
                  value={age}
                  onChangeText={setAge}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Gender</Text>
                <View style={styles.chipRow}>
                  {['female', 'male'].map((g) => (
                    <TouchableOpacity
                      key={g}
                      style={[styles.miniChip, gender === g && styles.miniChipActive]}
                      onPress={() => setGender(g)}
                    >
                      <Text style={[styles.miniChipText, gender === g && { color: '#FFFFFF' }]}>
                        {g.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          </View>
        )}

        {/* STEP 3: Capacity & Payout */}
        {step === 2 && (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>3. Host Capacity &amp; Payout Info</Text>

            <Text style={styles.label}>Expected Host Count</Text>
            <View style={styles.chipRowWrap}>
              {HOST_COUNT_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={[styles.miniChip, expectedHostCount === opt && styles.miniChipActive]}
                  onPress={() => setExpectedHostCount(opt)}
                >
                  <Text style={[styles.miniChipText, expectedHostCount === opt && { color: '#FFFFFF' }]}>
                    {opt} Hosts
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>Target Monthly Hosting Hours</Text>
            <View style={styles.chipRowWrap}>
              {MONTHLY_HOURS_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={[styles.miniChip, targetMonthlyHours === opt && styles.miniChipActive]}
                  onPress={() => setTargetMonthlyHours(opt)}
                >
                  <Text style={[styles.miniChipText, targetMonthlyHours === opt && { color: '#FFFFFF' }]}>
                    {opt} hrs
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.label, { marginTop: 14 }]}>Payout UPI ID or Bank Account Details *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. agency@upi or Bank A/C + IFSC"
              placeholderTextColor="#64748B"
              value={payoutUpiOrBank}
              onChangeText={setPayoutUpiOrBank}
            />
          </View>
        )}

        {/* STEP 4: Verification & Terms */}
        {step === 3 && (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>4. KYC Documents &amp; Agreement</Text>

            {[
              { label: 'Aadhaar Card Front', file: aadharFront, setter: setAadharFront },
              { label: 'Aadhaar Card Back', file: aadharBack, setter: setAadharBack },
              { label: 'PAN Card Copy', file: panCard, setter: setPanCard },
              { label: 'Selfie with ID Card', file: selfieWithIdCard, setter: setSelfieWithIdCard },
            ].map((doc) => (
              <TouchableOpacity
                key={doc.label}
                style={styles.uploadBtn}
                onPress={() => pickImageFile(doc.setter)}
              >
                {doc.file?.uri ? (
                  <Image source={{ uri: doc.file.uri }} style={styles.previewThumb} />
                ) : (
                  <MaterialIcons name="upload-file" size={22} color="#10B981" />
                )}
                <Text style={styles.uploadBtnText}>
                  {doc.file ? `✓ ${doc.label}: ${doc.file.name}` : `Upload ${doc.label}`}
                </Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.termsRow}
              onPress={() => setAgreedToTerms((v) => !v)}
            >
              <Icon
                name={agreedToTerms ? 'checkbox' : 'square-outline'}
                size={22}
                color={agreedToTerms ? '#10B981' : '#94A3B8'}
              />
              <Text style={styles.termsText}>
                I agree to Yaro Agency Policy, host compliance guidelines, and commission terms.
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Navigation Buttons */}
        <View style={styles.navBtnRow}>
          {step > 0 ? (
            <TouchableOpacity style={styles.prevBtn} onPress={() => setStep((s) => s - 1)}>
              <Text style={styles.prevBtnText}>Back</Text>
            </TouchableOpacity>
          ) : null}

          {step < STEPS.length - 1 ? (
            <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
              <Text style={styles.nextBtnText}>Next Step →</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: '#00C844' }, submitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.nextBtnText}>Submit Agency Application</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0B0F19',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  headerSub: {
    color: '#A5B4FC',
    fontSize: 11.5,
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingBottom: 12,
    gap: 6,
  },
  stepCol: {
    flex: 1,
    alignItems: 'center',
  },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepDotActive: {
    backgroundColor: '#7C3AED',
  },
  stepDotDone: {
    backgroundColor: '#10B981',
  },
  stepDotText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  stepLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  stepLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  formCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 14,
  },
  label: {
    color: '#CBD5E1',
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 6,
  },
  input: {
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 12,
    height: 46,
    paddingHorizontal: 14,
    color: '#FFFFFF',
    fontSize: 14,
    marginBottom: 14,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  catCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 14,
    padding: 12,
  },
  catCardSelected: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
  },
  catIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  catDesc: {
    color: '#94A3B8',
    fontSize: 11.5,
    marginTop: 2,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(167, 139, 250, 0.45)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  previewThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  uploadBtnText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  chipRowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  miniChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  miniChipActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#A78BFA',
  },
  miniChipText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 8,
  },
  termsText: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 12.5,
    lineHeight: 18,
  },
  navBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  prevBtn: {
    flex: 0.42,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  nextBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  successCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  successIconWrap: {
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  successSub: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 20,
  },
  doneBtn: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    backgroundColor: '#00C844',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
});
