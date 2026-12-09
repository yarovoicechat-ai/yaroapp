































import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import DeviceInfo from 'react-native-device-info';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '../../context/AuthProvider';
import { AlertService } from '../../utils/AlertService';
import { apiPublic, getApiErrorMessage } from '../../utils/apiUtil';
import { auth } from '../../configs/firebaseConfig';
import {
  clearFirebasePhoneSession,
  confirmFirebasePhoneOtp,
  getPhoneAuthError,
  getOtpResendCooldown,
  isFirebaseUserForPhone,
  sendFirebasePhoneOtp,
  signOutFirebasePhoneUser,
} from '../../utils/firebasePhoneAuth';
import { trackCompletedRegistration } from '../../utils/metaEventsUtil';
import { AuthField, AuthHeader, AuthScreen, AUTH_COLORS, BackButton, Divider, GradientButton } from '../../components/AuthUI';
import MithiChatLogo from '../../components/MithiChatLogo';
import { signInWithGoogleProvider } from '../../configs/googleSignIn';

const GoogleLogo = require('../../assets/Login/google-icon.webp');
const WelcomeAvatars = [
  require('../../assets/girl.webp'),
  require('../../assets/avatars/male_default.webp'),
  require('../../assets/avatars/female_default.webp'),
  require('../../assets/avtar.webp'),
  require('../../assets/girl.webp'),
];
const DEFAULT_COUNTRY = { name: 'India', code: '+91', flag: '🇮🇳' };
const POPULAR_COUNTRIES = [
  { name: 'India', code: '+91', flag: '🇮🇳' },
  { name: 'Pakistan', code: '+92', flag: '🇵🇰' },
  { name: 'Bangladesh', code: '+880', flag: '🇧🇩' },
  { name: 'Nepal', code: '+977', flag: '🇳🇵' },
  { name: 'UAE', code: '+971', flag: '🇦🇪' },
  { name: 'Saudi Arabia', code: '+966', flag: '🇸🇦' },
  { name: 'United States', code: '+1', flag: '🇺🇸' },
  { name: 'United Kingdom', code: '+44', flag: '🇬🇧' },
];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const Eye = ({ shown, onPress }) => <TouchableOpacity onPress={onPress} style={s.eye}><Icon name={shown ? 'eye-outline' : 'eye-off-outline'} size={20} color="#7880A5" /></TouchableOpacity>;
const FooterLink = ({ text, action, onPress }) => <View style={s.footer}><Text style={s.footerText}>{text} </Text><TouchableOpacity onPress={onPress}><Text style={s.link}>{action}</Text></TouchableOpacity></View>;

async function googleAuth(navigation, login, setLoading) {
  let idToken;
  try {
    setLoading(true);
    idToken = await signInWithGoogleProvider();
    const deviceId = await DeviceInfo.getUniqueId();
    const res = await apiPublic.post('/auth/user-google-auth', { googleIdToken: idToken, deviceId, userFrom: 'app' });
    const { accessToken, refreshToken, role, isAccount, gender } = res.data.data || {};
    if (!res.data.success) throw new Error(res.data.message || 'Please try again.');
    if (isAccount) await login({ accessToken, refreshToken, role, gender, isRegister: false });
    else navigation.navigate('ProfileDetails', { idToken });
  } catch (error) {
    if (error.response?.status === 428 || error.response?.data?.statusCode === 428) navigation.navigate('ProfileDetails', { idToken });
    else AlertService.show('Login Error', getApiErrorMessage(error, error.message || 'Google login failed'), 'error');
  } finally { setLoading(false); }
}

export function WelcomeScreen() {
  const navigation = useNavigation();
  const { login } = useContext(AuthContext);
  const [loading, setLoading] = useState(false);
  return (
    <AuthScreen contentStyle={s.welcomeContent} keyboard={false}>
      <TouchableOpacity style={s.skip} onPress={() => navigation.navigate('SignIn')}><Text style={s.link}>Skip</Text></TouchableOpacity>
      <View style={s.brand}><MithiChatLogo size={126} /><Text style={s.brandLine}>Voice • Video • Live • Club</Text><Text style={s.hero}>Join a fun and safe community{`\n`}where real people connect.</Text></View>
      <View style={s.community}>
        <View style={s.avatarRow}>{WelcomeAvatars.map((source, i) => <Image key={i} source={source} style={[s.avatar, i > 0 && s.avatarOverlap]} />)}</View>
        <View style={s.userBadge}><Text style={s.userBadgeText}>1M+ Happy Users</Text></View>
      </View>
      <View style={s.full}>
        <TouchableOpacity style={s.socialButton} disabled={loading} onPress={() => googleAuth(navigation, login, setLoading)}>{loading ? <ActivityIndicator color={AUTH_COLORS.purple} /> : <><Image source={GoogleLogo} style={s.googleIcon} /><Text style={s.socialText}>Continue with Google</Text></>}</TouchableOpacity>
        {Platform.OS === 'ios' && <TouchableOpacity style={s.socialButton}><Icon name="logo-apple" size={23} color="#050505" /><Text style={s.socialText}>Continue with Apple</Text></TouchableOpacity>}
        <Divider />
        <GradientButton title="Sign Up" onPress={() => navigation.navigate('SignUp')} style={s.zeroTop} />
        <TouchableOpacity style={s.outlineButton} onPress={() => navigation.navigate('SignIn')}><Text style={s.outlineText}>Sign In</Text></TouchableOpacity>
      </View>
      <Text style={[s.terms, s.termsFooter]}>By continuing, you agree to our{`\n`}<Text style={s.link}>Terms of Service</Text> and <Text style={s.link}>Privacy Policy</Text>.</Text>
    </AuthScreen>
  );
}

export function PhoneInputField({
  country,
  phone,
  onChangePhone,
  onOpenCountryPicker,
  onSelectCountry,
  popularCountries = POPULAR_COUNTRIES,
  label = 'Mobile Number',
  placeholder = 'Mobile number',
}) {
  return (
    <View style={s.phoneContainer}>
      {!!label && <Text style={s.phoneLabel}>{label}</Text>}
      <View style={s.phoneInputBox}>
        <TouchableOpacity
          style={s.phoneCountryPickerBtn}
          onPress={onOpenCountryPicker}
          activeOpacity={0.7}
        >
          <Text style={s.phoneCountryFlag}>{country.flag}</Text>
          <Text style={s.phoneCountryCode}>{country.code}</Text>
          <Icon name="chevron-down" size={14} color="#64748B" style={{ marginLeft: 2 }} />
        </TouchableOpacity>
        <View style={s.phoneDivider} />
        <TextInput
          style={s.phoneTextInput}
          placeholder={placeholder}
          placeholderTextColor="#9AA2C2"
          selectionColor={AUTH_COLORS.purple}
          keyboardType="phone-pad"
          maxLength={15}
          value={phone}
          onChangeText={onChangePhone}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.authCountryChipsRow}
      >
        {popularCountries.map((c) => {
          const isActive = country.code === c.code && country.name === c.name;
          return (
            <TouchableOpacity
              key={`auth-chip-${c.code}-${c.name}`}
              style={[s.authCountryChip, isActive && s.authCountryChipActive]}
              onPress={() => onSelectCountry(c)}
              activeOpacity={0.75}
            >
              <Text style={[s.authCountryChipText, isActive && s.authCountryChipTextActive]}>
                {c.flag} {c.code}
              </Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={s.authCountryChip}
          onPress={onOpenCountryPicker}
          activeOpacity={0.75}
        >
          <Text style={s.authCountryChipText}>🌍 More...</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

export function SignInScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { login } = useContext(AuthContext);
  const [country, setCountry] = useState(route.params?.selectedCountry || DEFAULT_COUNTRY);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (route.params?.selectedCountry) {
      setCountry(route.params.selectedCountry);
    }
  }, [route.params?.selectedCountry]);

  const handleOpenCountrySelect = () => {
    navigation.navigate('CountrySelection', {
      selectedCountry: country,
      returnScreen: 'SignIn',
      onSelect: (selected) => {
        if (selected) setCountry(selected);
      },
    });
  };

  const submit = async () => {
    const cleanDigits = phone.replace(/\D/g, '').replace(/^0+/, '');
    if (cleanDigits.length < 6 || !password) {
      return AlertService.show('Check details', 'Enter a valid mobile number and password.', 'error');
    }
    const fullPhoneNumber = `${country.code}${cleanDigits}`;

    try {
      setLoading(true);
      const deviceId = await DeviceInfo.getUniqueId();
      const res = await apiPublic.post('/auth/user-login', {
        phoneNumber: fullPhoneNumber,
        password,
        deviceId,
        userFrom: 'app',
      });
      if (!res.data.success) throw new Error(res.data.message || 'Login failed.');
      const { accessToken, refreshToken, role, gender } = res.data.data;
      await login({ accessToken, refreshToken, role, gender, isRegister: false });
    } catch (error) {
      AlertService.show('Login Failed', getApiErrorMessage(error, error.message || 'Please try again.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen contentStyle={s.formContent}>
      <BackButton onPress={() => navigation.goBack()} />
      <AuthHeader title="Sign In" subtitle="Welcome back! Glad to see you again." />
      <PhoneInputField
        country={country}
        phone={phone}
        onChangePhone={v => setPhone(v.replace(/\D/g, ''))}
        onOpenCountryPicker={handleOpenCountrySelect}
        onSelectCountry={setCountry}
        placeholder="Enter mobile number"
      />
      <AuthField
        icon="lock-closed-outline"
        label="Password"
        placeholder="Enter your password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!show}
        right={<Eye shown={show} onPress={() => setShow(!show)} />}
      />
      <View style={s.optionRow}>
        <TouchableOpacity style={s.checkRow} onPress={() => setRemember(!remember)}>
          <View style={[s.checkbox, remember && s.checkboxOn]}>
            {remember && <Icon name="checkmark" size={13} color="#FFF" />}
          </View>
          <Text style={s.smallText}>Remember me</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword', { selectedCountry: country })}>
          <Text style={s.link}>Forgot Password?</Text>
        </TouchableOpacity>
      </View>
      <GradientButton title="Sign In" onPress={submit} loading={loading} />
      <Divider />
      <TouchableOpacity
        style={s.roundSocial}
        disabled={googleLoading}
        onPress={() => googleAuth(navigation, login, setGoogleLoading)}
      >
        {googleLoading ? <ActivityIndicator color={AUTH_COLORS.purple} /> : <Image source={GoogleLogo} style={s.googleIcon} />}
      </TouchableOpacity>
      <FooterLink text="Don't have an account?" action="Sign Up" onPress={() => navigation.navigate('SignUp', { selectedCountry: country })} />
    </AuthScreen>
  );
}

export function SignUpScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { login } = useContext(AuthContext);
  const [country, setCountry] = useState(route.params?.selectedCountry || DEFAULT_COUNTRY);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    if (route.params?.selectedCountry) {
      setCountry(route.params.selectedCountry);
    }
  }, [route.params?.selectedCountry]);

  const handleOpenCountrySelect = () => {
    navigation.navigate('CountrySelection', {
      selectedCountry: country,
      returnScreen: 'SignUp',
      onSelect: (selected) => {
        if (selected) setCountry(selected);
      },
    });
  };

  const submit = async () => {
    if (!fullName.trim()) return AlertService.show('Name Required', 'Please enter your full name.', 'error');
    const cleanDigits = phone.replace(/\D/g, '').replace(/^0+/, '');
    if (cleanDigits.length < 6) return AlertService.show('Invalid Number', 'Please enter a valid mobile number.', 'error');
    if (password.length < 8) return AlertService.show('Password Required', 'Password must be at least 8 characters.', 'error');

    const fullPhoneNumber = `${country.code}${cleanDigits}`;
    try {
      setLoading(true);
      const deviceId = await DeviceInfo.getUniqueId();

      // 1. Validate device registration limit and user existence with server
      try {
        const res = await apiPublic.post('/auth/check-user-device', { phoneNumber: fullPhoneNumber, deviceId });
        if (res.data?.canRegister === false || res.data?.userExists) {
          AlertService.show('Already Registered', res.data?.message || 'Please sign in instead.', 'info');
          return;
        }
      } catch (checkError) {
        const serverMsg = checkError?.response?.data?.message;
        if (serverMsg) {
          AlertService.show('Registration Notice', serverMsg, 'error');
          return;
        }
        if (!checkError?.response && checkError?.message) {
          AlertService.show('Network Error', 'Please check your internet connection and try again.', 'error');
          return;
        }
      }

      // 2. Request Firebase Phone OTP
      try {
        const verificationId = await sendFirebasePhoneOtp(fullPhoneNumber);
        navigation.navigate('VerifyOTP', {
          phoneNumber: fullPhoneNumber,
          fullName: fullName.trim(),
          password,
          isResetPassword: false,
          verificationId,
          selectedCountry: country,
        });
      } catch (otpError) {
        console.error('[SignUp sendFirebasePhoneOtp error]:', otpError);
        const info = getPhoneAuthError(otpError);
        AlertService.show(info.title, info.message, 'error');
      }
    } catch (unexpectedError) {
      console.error('[SignUp submit unexpected error]:', unexpectedError);
      AlertService.show('Sign Up Error', getApiErrorMessage(unexpectedError, 'Unable to proceed with sign up.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen contentStyle={s.formContent}>
      <BackButton onPress={() => navigation.goBack()} />
      <AuthHeader title="Sign Up" subtitle="Create your account and start your Yaro journey." />
      <AuthField
        icon="person-outline"
        label="Full Name *"
        placeholder="Enter your ID name (required)"
        value={fullName}
        onChangeText={setFullName}
        autoCapitalize="words"
        maxLength={20}
      />
      <PhoneInputField
        country={country}
        phone={phone}
        onChangePhone={v => setPhone(v.replace(/\D/g, ''))}
        onOpenCountryPicker={handleOpenCountrySelect}
        onSelectCountry={setCountry}
        placeholder="Enter mobile number"
      />
      <AuthField
        icon="lock-closed-outline"
        label="Password"
        placeholder="Create a password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!show}
        right={<Eye shown={show} onPress={() => setShow(!show)} />}
      />
      <GradientButton title="Next" onPress={submit} loading={loading} />
      <Divider />
      <View style={s.socialRow}>
        <TouchableOpacity
          style={s.roundSocial}
          disabled={googleLoading}
          onPress={() => googleAuth(navigation, login, setGoogleLoading)}
        >
          {googleLoading ? <ActivityIndicator color={AUTH_COLORS.purple} /> : <Image source={GoogleLogo} style={s.googleIcon} />}
        </TouchableOpacity>
        {Platform.OS === 'ios' && (
          <TouchableOpacity style={s.roundSocial}>
            <Icon name="logo-apple" size={23} color="#050505" />
          </TouchableOpacity>
        )}
      </View>
      <FooterLink text="Already have an account?" action="Sign In" onPress={() => navigation.navigate('SignIn', { selectedCountry: country })} />
    </AuthScreen>
  );
}

export function OtpScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { phoneNumber, fullName, password, isResetPassword, selectedCountry } = route.params || {};
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [verificationId, setVerificationId] = useState(route.params?.verificationId || null);
  const [loading, setLoading] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const refs = useRef([]);
  const completed = useRef(false);
  const finish = useCallback(async user => {
    if (!user || completed.current) return;
    completed.current = true;
    try {
      const firebaseIdToken = await user.getIdToken(true);
      await signOutFirebasePhoneUser();
      if (isResetPassword) {
        navigation.replace('SetPassword', { phoneNumber, isResetPassword, firebaseIdToken, selectedCountry });
      } else {
        navigation.replace('ProfileDetails', { phoneNumber, fullName, password, firebaseIdToken, selectedCountry });
      }
    }
    catch (error) { completed.current = false; const info = getPhoneAuthError(error); AlertService.show(info.title, info.message, 'error'); }
  }, [fullName, isResetPassword, navigation, password, phoneNumber, selectedCountry]);
  useEffect(() => { let mounted = true; getOtpResendCooldown(phoneNumber, 60).then(v => mounted && setSeconds(v > 0 ? v : 60)); return () => { mounted = false; }; }, [phoneNumber]);
  useEffect(() => auth.onAuthStateChanged(user => { if (isFirebaseUserForPhone(user, phoneNumber)) finish(user); }), [finish, phoneNumber]);
  useEffect(() => { if (seconds <= 0) return; const timer = setTimeout(() => setSeconds(v => v - 1), 1000); return () => clearTimeout(timer); }, [seconds]);
  const change = (value, index) => { const next = [...otp]; next[index] = value.replace(/\D/g, '').slice(-1); setOtp(next); if (next[index] && index < 5) refs.current[index + 1]?.focus(); };
  const verify = async () => {
    const code = otp.join(''); if (code.length !== 6) return AlertService.show('Invalid OTP', 'Enter the complete 6-digit code.', 'error');
    try { setLoading(true); const credential = await confirmFirebasePhoneOtp(verificationId, code); await finish(credential?.user || auth.currentUser); }
    catch (error) { const info = getPhoneAuthError(error); AlertService.show(info.title, info.message, 'error'); }
    finally { setLoading(false); }
  };
  const resend = async () => {
    if (seconds > 0 || loading) return;
    try { setLoading(true); clearFirebasePhoneSession(); const id = await sendFirebasePhoneOtp(phoneNumber, true); setVerificationId(id); setOtp(['', '', '', '', '', '']); setSeconds(60); refs.current[0]?.focus(); }
    catch (error) { const info = getPhoneAuthError(error); AlertService.show(info.title, info.message, 'error'); }
    finally { setLoading(false); }
  };
  return (
    <AuthScreen contentStyle={s.formContent}>
      <BackButton onPress={() => navigation.goBack()} /><AuthHeader title="Verify OTP" subtitle={<>We have sent a 6-digit code to{`\n`}<Text style={s.phoneStrong}>{phoneNumber}</Text></>} />
      <View style={s.otpRow}>{otp.map((v, i) => <TextInput key={i} ref={r => refs.current[i] = r} style={[s.otpBox, v && s.otpBoxOn]} value={v} onChangeText={x => change(x, i)} onKeyPress={e => { if (e.nativeEvent.key === 'Backspace' && !v && i) refs.current[i - 1]?.focus(); }} keyboardType="number-pad" maxLength={1} textAlign="center" />)}</View>
      <View style={s.resendRow}><Text style={s.smallText}>Didn't receive code? </Text><TouchableOpacity onPress={resend} disabled={seconds > 0}><Text style={[s.link, seconds > 0 && s.muted]}>Resend {seconds > 0 ? `(00:${String(seconds).padStart(2, '0')})` : ''}</Text></TouchableOpacity></View>
      <GradientButton title="Verify" onPress={verify} loading={loading} style={s.otpButton} />
    </AuthScreen>
  );
}

export function ForgotPasswordScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const [country, setCountry] = useState(route.params?.selectedCountry || DEFAULT_COUNTRY);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (route.params?.selectedCountry) {
      setCountry(route.params.selectedCountry);
    }
  }, [route.params?.selectedCountry]);

  const handleOpenCountrySelect = () => {
    navigation.navigate('CountrySelection', {
      selectedCountry: country,
      returnScreen: 'ForgotPassword',
      onSelect: (selected) => {
        if (selected) setCountry(selected);
      },
    });
  };

  const submit = async () => {
    const cleanDigits = phone.replace(/\D/g, '').replace(/^0+/, '');
    if (cleanDigits.length < 6) return AlertService.show('Invalid Phone Number', 'Please enter a valid mobile number.', 'error');
    const fullPhoneNumber = `${country.code}${cleanDigits}`;
    try {
      setLoading(true);
      const res = await apiPublic.post('/auth/forgot-password', { phoneNumber: fullPhoneNumber });
      if (!res.data?.success) throw new Error(res.data?.message);
      const verificationId = await sendFirebasePhoneOtp(fullPhoneNumber);
      navigation.navigate('VerifyOTP', {
        phoneNumber: fullPhoneNumber,
        isResetPassword: true,
        verificationId,
        selectedCountry: country,
      });
    } catch (error) {
      const info = error.response ? { title: 'Unable to continue', message: error.response?.data?.message || error.message } : getPhoneAuthError(error);
      AlertService.show(info.title, info.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen contentStyle={s.formContent}>
      <BackButton onPress={() => navigation.goBack()} />
      <AuthHeader title="Forgot Password" subtitle="Enter your mobile number to receive an OTP to reset your password." />
      <PhoneInputField
        country={country}
        phone={phone}
        onChangePhone={v => setPhone(v.replace(/\D/g, ''))}
        onOpenCountryPicker={handleOpenCountrySelect}
        onSelectCountry={setCountry}
        placeholder="Enter mobile number"
      />
      <GradientButton title="Send OTP" onPress={submit} loading={loading} />
      <FooterLink text="Remember your password?" action="Sign In" onPress={() => navigation.navigate('SignIn', { selectedCountry: country })} />
    </AuthScreen>
  );
}

export function SetPasswordScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { phoneNumber, firebaseIdToken, isResetPassword, selectedCountry } = route.params || {};
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const requirements = [[password.length >= 8, 'At least 8 characters'], [/\d/.test(password), 'Include a number'], [/[^A-Za-z0-9]/.test(password), 'Include a special character'], [/[a-z]/.test(password) && /[A-Z]/.test(password), 'Use uppercase and lowercase letters']];
  const submit = async () => {
    if (!requirements.every(([met]) => met) || password !== confirm) return AlertService.show('Check Password', password !== confirm ? 'Passwords do not match.' : 'Please meet all password requirements.', 'error');
    if (!isResetPassword) return navigation.navigate('ProfileDetails', { phoneNumber, firebaseIdToken, password, selectedCountry });
    try { setLoading(true); const res = await apiPublic.post('/auth/reset-password', { phoneNumber, newPassword: password, firebaseIdToken }); if (!res.data.success) throw new Error(res.data.message); navigation.replace('PasswordSuccess'); }
    catch (error) { AlertService.show('Reset Failed', getApiErrorMessage(error, error.message || 'Please try again.'), 'error'); }
    finally { setLoading(false); }
  };
  return (
    <AuthScreen contentStyle={s.formContent}>
      <BackButton onPress={() => navigation.goBack()} /><AuthHeader title={isResetPassword ? 'Set New Password' : 'Create Password'} subtitle="Create a secure password for your account." />
      <AuthField icon="lock-closed-outline" label="New Password" placeholder="Enter new password" value={password} onChangeText={setPassword} secureTextEntry={!show} right={<Eye shown={show} onPress={() => setShow(!show)} />} />
      <AuthField icon="lock-closed-outline" label="Confirm Password" placeholder="Re-enter new password" value={confirm} onChangeText={setConfirm} secureTextEntry={!showConfirm} right={<Eye shown={showConfirm} onPress={() => setShowConfirm(!showConfirm)} />} />
      <View style={s.requirements}>{requirements.map(([met, label]) => <View key={label} style={s.requirement}><Icon name="checkmark-circle" size={17} color={met ? '#18B767' : '#BEC4D5'} /><Text style={[s.requirementText, met && s.requirementMet]}>{label}</Text></View>)}</View>
      <GradientButton title={isResetPassword ? 'Update Password' : 'Next'} onPress={submit} loading={loading} />
    </AuthScreen>
  );
}

export function PasswordSuccessScreen() {
  const navigation = useNavigation();
  return <AuthScreen contentStyle={s.successContent} keyboard={false}><View style={s.successRing}><View style={s.successCircle}><Icon name="checkmark" size={52} color="#FFF" /></View></View><AuthHeader title="Password Updated" subtitle="Your password has been reset successfully. You can now sign in with your new password." /><GradientButton title="Go to Sign In" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'SignIn' }] })} /></AuthScreen>;
}

export function ProfileDetailsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};
  const { login } = useContext(AuthContext);

  const authDataRef = useRef({
    idToken: route.params?.idToken || null,
    phoneNumber: route.params?.phoneNumber || null,
    password: route.params?.password || null,
    fullName: route.params?.fullName || null,
    firebaseIdToken: route.params?.firebaseIdToken || null,
    isResetPassword: Boolean(route.params?.isResetPassword),
  });

  const [googleIdToken, setGoogleIdToken] = useState(params.idToken || route.params?.googleIdToken || null);

  useEffect(() => {
    if (route.params?.idToken) {
      authDataRef.current.idToken = route.params.idToken;
      setGoogleIdToken(route.params.idToken);
    }
    if (route.params?.phoneNumber) authDataRef.current.phoneNumber = route.params.phoneNumber;
    if (route.params?.password) authDataRef.current.password = route.params.password;
    if (route.params?.fullName) authDataRef.current.fullName = route.params.fullName;
    if (route.params?.firebaseIdToken) authDataRef.current.firebaseIdToken = route.params.firebaseIdToken;
  }, [route.params]);

  const [displayName, setDisplayName] = useState(params.fullName || authDataRef.current.fullName || '');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('female');
  const [country, setCountry] = useState(params.selectedCountry || DEFAULT_COUNTRY);
  const [language, setLanguage] = useState('English');
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [avatarUri, setAvatarUri] = useState(null);
  const [age, setAge] = useState(null);
  const [countryConfirmed, setCountryConfirmed] = useState(true);

  // Date of Birth interactive modal states
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDay, setTempDay] = useState(15);
  const [tempMonth, setTempMonth] = useState(7); // Aug (0-indexed)
  const [tempYear, setTempYear] = useState(2000);

  // Sync selected country if returning from CountrySelection screen
  useEffect(() => {
    if (route.params?.selectedCountry) {
      setCountry(route.params.selectedCountry);
      setCountryConfirmed(true);
    }
  }, [route.params?.selectedCountry]);

  const calculateAgeFromDate = (d, mIndex, y) => {
    const today = new Date();
    let calculated = today.getFullYear() - y;
    const monthDiff = today.getMonth() - mIndex;
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
      calculated--;
    }
    return calculated;
  };

  const tempAge = calculateAgeFromDate(tempDay, tempMonth, tempYear);
  const is18Plus = tempAge >= 18;

  const currentYear = new Date().getFullYear();
  const maxBirthYear = currentYear - 18; // At least 18 years old
  const yearsList = Array.from({ length: maxBirthYear - 1945 + 1 }, (_, i) => maxBirthYear - i);
  const daysList = Array.from({ length: 31 }, (_, i) => i + 1);

  const handleOpenDatePicker = () => {
    setShowDatePicker(true);
  };

  const handleConfirmDate = () => {
    const selectedDate = new Date(tempYear, tempMonth, tempDay);
    if (selectedDate.getMonth() !== tempMonth || selectedDate.getDate() !== tempDay) { AlertService.show("Invalid Date", "Choose a valid date of birth.", "warning"); return; }
    if (tempAge < 18) {
      AlertService.show('Age Restriction', 'You must be at least 18 years old to join Yaro.', 'warning');
      return;
    }
    const formatted = `${tempDay} ${MONTH_NAMES[tempMonth]} ${tempYear}`;
    setDob(formatted);
    setAge(tempAge);
    setShowDatePicker(false);
  };

  const handlePickPhoto = async () => {
    try {
      const { requestGalleryAndSelect } = require('../../utils/verificationMedia');
      const file = await requestGalleryAndSelect();
      if (file?.uri) {
        setAvatarUri(file.uri);
      }
    } catch (e) {
      // ignore
    }
  };

  const handleOpenCountrySelect = () => {
    navigation.navigate('CountrySelection', {
      selectedCountry: country,
      onSelect: (selected) => {
        if (selected) { setCountry(selected); setCountryConfirmed(true); }
      },
    });
  };

  const submit = async () => {
    const cleanDisplayName = displayName.trim();
    if (!cleanDisplayName) {
      AlertService.show('Name Required', 'Please enter a name for your Yaro ID.', 'warning');
      return;
    }
    if (!dob || !age || !country?.name || !countryConfirmed) {
      AlertService.show('Profile Required', 'Please select your date of birth and country.', 'warning');
      return;
    }
    try {
      setLoading(true);
      const deviceId = await DeviceInfo.getUniqueId();
      const safeAvatar = avatarUri && /^https?:\/\//i.test(avatarUri) ? avatarUri : undefined;
      const payload = {
        deviceId,
        userFrom: 'app',
        gender,
        language: [language, 'Hindi'],
        country,
        age,
        dob,
        name: cleanDisplayName.slice(0, 20),
        avatar: safeAvatar,
      };

      const authData = authDataRef.current;
      const effectiveIdToken = googleIdToken || authData.idToken || params.idToken;
      const isGoogle = Boolean(effectiveIdToken);

      let url;
      if (isGoogle) {
        url = '/auth/user-google-auth';
        payload.googleIdToken = effectiveIdToken;
      } else {
        url = '/auth/user-signup';
        payload.name = displayName.trim() || authData.fullName || params.fullName;
        payload.phoneNumber = authData.phoneNumber || params.phoneNumber;
        payload.password = authData.password || params.password;
        payload.firebaseIdToken = authData.firebaseIdToken || params.firebaseIdToken;
      }

      const res = await apiPublic.post(url, payload);
      if (!res.data.success) throw new Error(res.data.message || 'Registration failed.');

      const { accessToken, refreshToken, role, gender: savedGender, userId } = res.data.data;
      trackCompletedRegistration(isGoogle ? 'google' : 'phone', userId || authData.phoneNumber || authData.idToken);
      await AsyncStorage.multiSet([
        ['accessToken', accessToken],
        ['refreshToken', refreshToken],
        ['role', role],
      ]);

      await login({ accessToken, refreshToken, role, gender: savedGender || gender, isRegister: true });
    } catch (error) {
      console.error('[Registration Submit Error]:', error?.response?.data || error?.message);
      const msg = getApiErrorMessage(error, 'Registration failed. Please try again.');
      AlertService.show('Registration Failed', msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const Detail = ({ icon, label, value, onPress, chevron, rightBadge, valueColor }) => (
    <TouchableOpacity style={s.detail} onPress={onPress} disabled={!onPress} activeOpacity={0.8}>
      <View style={s.detailIcon}>
        <Icon name={icon} size={20} color={AUTH_COLORS.purple} />
      </View>
      <View style={s.detailBody}>
        <Text style={s.detailLabel}>{label}</Text>
        <Text style={[s.detailValue, valueColor ? { color: valueColor, fontWeight: '700' } : null]}>{value}</Text>
      </View>
      {rightBadge && <View style={s.rightBadgeWrap}>{rightBadge}</View>}
      {chevron && <Icon name="chevron-forward" size={18} color="#94A3B8" />}
    </TouchableOpacity>
  );

  const PRESET_AVATARS = [
    { id: 'f_default', uri: 'https://api.yaroapp.in/uploads/avatars/female_default.webp', source: require('../../assets/avatars/female_default.webp') },
    { id: 'm_default', uri: 'https://api.yaroapp.in/uploads/avatars/male_default.webp', source: require('../../assets/avatars/male_default.webp') },
    { id: 'girl_art', uri: 'https://api.yaroapp.in/uploads/avatars/default_1.webp', source: require('../../assets/girl.webp') },
    { id: 'cool_art', uri: 'https://api.yaroapp.in/uploads/avatars/default_2.webp', source: require('../../assets/avtar.webp') },
  ];

  return (
    <AuthScreen contentStyle={s.formContent}>
      <BackButton onPress={() => (step === 2 ? setStep(1) : navigation.goBack())} />
      <AuthHeader
        title={step === 1 ? 'Profile Details' : 'Almost Done!'}
        subtitle={step === 1 ? 'Select your gender, date of birth and country.' : 'Add your avatar and finalize your profile.'}
      />

      {step === 1 ? (
        <>
          {/* Gender Selector */}
          <Text style={[s.detailLabel, { marginBottom: 8, marginTop: 4 }]}>Gender</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            {[
              { id: 'female', label: 'Female 👩' },
              { id: 'male', label: 'Male 👨' },
              { id: 'other', label: 'Other ✨' },
            ].map((g) => {
              const isSelected = gender === g.id;
              return (
                <TouchableOpacity
                  key={g.id}
                  style={{
                    flex: 1,
                    height: 48,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: isSelected ? AUTH_COLORS.purple : '#E2E5F0',
                    backgroundColor: isSelected ? '#FAF8FF' : '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={() => setGender(g.id)}
                >
                  <Text style={{ fontSize: 13, fontWeight: '700', color: isSelected ? AUTH_COLORS.purple : '#475569' }}>
                    {g.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Date of Birth Picker Button */}
          <Detail
            icon="calendar-outline"
            label="Date of Birth"
            value={dob || 'Tap to select Date of Birth'}
            valueColor={dob ? undefined : '#94A3B8'}
            chevron
            rightBadge={
              <View style={s.editBadge}>
                <Text style={s.editBadgeText}>{dob ? 'Change' : 'Select'}</Text>
              </View>
            }
            onPress={handleOpenDatePicker}
          />

          {/* Age Verification Display */}
          <Detail
            icon="shield-checkmark-outline"
            label="Age Verification"
            value={age ? `${age} Years Old (18+ Verified)` : "Select date of birth"}
            valueColor="#10B981"
          />

          {/* Country Selection */}
          <Detail
            icon="globe-outline"
            label="Country / Region"
            value={`${country.flag} ${country.name} (${country.code})`}
            chevron
            onPress={handleOpenCountrySelect}
          />

          {/* Quick Country Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.quickCountryScroll}
          >
            {POPULAR_COUNTRIES.map((c) => {
              const isActive = country.code === c.code && country.name === c.name;
              return (
                <TouchableOpacity
                  key={c.code + c.name}
                  style={[s.countryChip, isActive && s.countryChipActive]}
                  onPress={() => { setCountry(c); setCountryConfirmed(true); }}
                  activeOpacity={0.75}
                >
                  <Text style={[s.countryChipText, isActive && s.countryChipTextActive]}>
                    {c.flag} {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={s.countryChip}
              onPress={handleOpenCountrySelect}
              activeOpacity={0.75}
            >
              <Text style={s.countryChipText}>🌍 More...</Text>
            </TouchableOpacity>
          </ScrollView>

          {/* Preferred Language */}
          <Detail
            icon="language-outline"
            label="Preferred Language"
            value={language}
            chevron
            onPress={() => setLanguage(language === 'English' ? 'Hindi' : 'English')}
          />

          <GradientButton title="Next" onPress={() => { if (!dob || !age || !countryConfirmed) { AlertService.show("Profile Required", "Select your date of birth and country.", "warning"); return; } setStep(2); }} />
        </>
      ) : (
        <>
          {/* Avatar Upload / Preview */}
          <TouchableOpacity style={s.photo} onPress={handlePickPhoto} activeOpacity={0.85}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={{ width: 88, height: 88, borderRadius: 44 }} />
            ) : (
              <Icon name="person" size={50} color="#B894EB" />
            )}
            <View style={s.camera}>
              <Icon name="camera" size={16} color="#FFF" />
            </View>
          </TouchableOpacity>
          <Text style={{ textAlign: 'center', fontSize: 12.5, color: '#64748B', marginBottom: 12 }}>
            {avatarUri ? 'Tap avatar to change from gallery' : 'Upload photo or choose an avatar below'}
          </Text>

          {/* Preset Avatars Row */}
          <View style={s.presetAvatarsRow}>
            {PRESET_AVATARS.map((p) => {
              const isSelected = avatarUri === p.uri;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[s.presetAvatarBtn, isSelected && s.presetAvatarBtnActive]}
                  onPress={() => setAvatarUri(p.uri)}
                >
                  <Image source={p.source} style={s.presetAvatarImg} resizeMode="cover" />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Display Name Input (Mandatory) */}
          <AuthField
            icon="person-outline"
            label="Display Name *"
            placeholder="Enter your ID name (required)"
            value={displayName}
            onChangeText={setDisplayName}
            maxLength={20}
          />

          <Detail icon="person-outline" label="Selected Gender" value={gender.toUpperCase()} />
          <Detail icon="calendar-outline" label="Date of Birth" value={`${dob} (${age} yrs)`} />
          <Detail icon="globe-outline" label="Country" value={`${country.flag} ${country.name}`} />

          <GradientButton title="Complete & Enter Yaro" onPress={submit} loading={loading} />
        </>
      )}

      {/* Interactive Date of Birth Picker Modal */}
      <Modal
        visible={showDatePicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.dateModalCard}>
            {/* Modal Header */}
            <View style={s.dateModalHeader}>
              <View>
                <Text style={s.dateModalTitle}>Select Date of Birth</Text>
                <Text style={s.dateModalSubtitle}>You must be at least 18 years old to join Yaro</Text>
              </View>
              <TouchableOpacity onPress={() => setShowDatePicker(false)} style={s.dateModalClose}>
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Live Age Preview Card */}
            <View style={[s.datePreviewBox, !is18Plus && s.datePreviewBoxWarn]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={s.datePreviewText}>
                  📅 {tempDay} {MONTH_NAMES[tempMonth]} {tempYear}
                </Text>
                <View style={[s.agePill, is18Plus ? s.agePillSuccess : s.agePillWarn]}>
                  <Text style={[s.agePillText, is18Plus ? s.agePillTextSuccess : s.agePillTextWarn]}>
                    {is18Plus ? `✓ ${tempAge} yrs (18+ Eligible)` : `⚠ ${tempAge} yrs (Under 18)`}
                  </Text>
                </View>
              </View>
            </View>

            {/* 3 Columns: Day, Month, Year */}
            <View style={s.pickerColumnsRow}>
              {/* Day Column */}
              <View style={s.pickerCol}>
                <Text style={s.pickerColHeader}>DAY</Text>
                <ScrollView style={s.colScroll} showsVerticalScrollIndicator={false}>
                  {daysList.map(d => {
                    const isSelected = d === tempDay;
                    return (
                      <TouchableOpacity
                        key={`day-${d}`}
                        style={[s.pickerItem, isSelected && s.pickerItemActive]}
                        onPress={() => setTempDay(d)}
                      >
                        <Text style={[s.pickerItemText, isSelected && s.pickerItemTextActive]}>
                          {d}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Month Column */}
              <View style={s.pickerCol}>
                <Text style={s.pickerColHeader}>MONTH</Text>
                <ScrollView style={s.colScroll} showsVerticalScrollIndicator={false}>
                  {MONTH_NAMES.map((m, idx) => {
                    const isSelected = idx === tempMonth;
                    return (
                      <TouchableOpacity
                        key={`month-${m}`}
                        style={[s.pickerItem, isSelected && s.pickerItemActive]}
                        onPress={() => setTempMonth(idx)}
                      >
                        <Text style={[s.pickerItemText, isSelected && s.pickerItemTextActive]}>
                          {m}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Year Column */}
              <View style={s.pickerCol}>
                <Text style={s.pickerColHeader}>YEAR</Text>
                <ScrollView style={s.colScroll} showsVerticalScrollIndicator={false}>
                  {yearsList.map(yr => {
                    const isSelected = yr === tempYear;
                    return (
                      <TouchableOpacity
                        key={`year-${yr}`}
                        style={[s.pickerItem, isSelected && s.pickerItemActive]}
                        onPress={() => setTempYear(yr)}
                      >
                        <Text style={[s.pickerItemText, isSelected && s.pickerItemTextActive]}>
                          {yr}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={s.dateModalActions}>
              <TouchableOpacity
                style={s.dateCancelBtn}
                onPress={() => setShowDatePicker(false)}
              >
                <Text style={s.dateCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.dateConfirmBtn, !is18Plus && s.dateConfirmBtnDisabled]}
                onPress={handleConfirmDate}
                disabled={!is18Plus}
              >
                <Text style={s.dateConfirmText}>Confirm Date</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </AuthScreen>
  );
}

const s = StyleSheet.create({
  socialRow: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  termsFooter: { marginBottom: 40 },
  full: { width: '100%' }, zeroTop: { marginTop: 0 }, formContent: { paddingHorizontal: 18 }, welcomeContent: { justifyContent: 'space-between', alignItems: 'center' }, skip: { position: 'absolute', top: 6, right: 8, padding: 14, zIndex: 3 }, brand: { alignItems: 'center', marginTop: 30 }, brandLine: { marginTop: -12, color: '#7430EA', fontSize: 12, fontWeight: '700' }, hero: { color: '#34406C', fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 20 }, community: { alignItems: 'center', marginVertical: 8 }, avatarRow: { flexDirection: 'row' }, avatar: { width: 47, height: 47, borderRadius: 24, borderWidth: 3, borderColor: '#FFF', backgroundColor: '#F7E9F8', justifyContent: 'center', alignItems: 'center' }, avatarOverlap: { marginLeft: -9 }, userBadge: { backgroundColor: '#FFF', borderRadius: 16, marginTop: -4, paddingHorizontal: 14, paddingVertical: 7, elevation: 4 }, userBadgeText: { color: '#8A2AF0', fontSize: 12, fontWeight: '700' }, outlineButton: { height: 52, borderRadius: 13, borderWidth: 1.4, borderColor: '#7540F3', justifyContent: 'center', alignItems: 'center', marginTop: 10 }, outlineText: { color: '#5833EB', fontSize: 15, fontWeight: '700' }, socialButton: { height: 50, borderRadius: 13, borderWidth: 1, borderColor: '#DEE2ED', backgroundColor: '#FFF', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 10 }, socialText: { color: AUTH_COLORS.ink, fontSize: 14, fontWeight: '600', marginLeft: 11 }, googleIcon: { width: 22, height: 22 }, terms: { color: '#68719A', fontSize: 11, lineHeight: 17, textAlign: 'center' }, link: { color: AUTH_COLORS.purple, fontSize: 12, fontWeight: '700' }, footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 26 }, footerText: { color: '#70789A', fontSize: 12 }, eye: { padding: 8 }, optionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1 }, checkRow: { flexDirection: 'row', alignItems: 'center' }, checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: '#AEB4CA', justifyContent: 'center', alignItems: 'center', marginRight: 7 }, checkboxOn: { backgroundColor: AUTH_COLORS.purple, borderColor: AUTH_COLORS.purple }, smallText: { color: '#6B7397', fontSize: 12 }, roundSocial: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, borderColor: '#E1E4EF', alignSelf: 'center', justifyContent: 'center', alignItems: 'center' }, note: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F6F3FF', padding: 12, borderRadius: 12, marginBottom: 14 }, noteText: { color: '#66709A', fontSize: 12, marginLeft: 8 }, phoneStrong: { color: AUTH_COLORS.ink, fontWeight: '800' }, otpRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 }, otpBox: { width: 48, height: 56, borderWidth: 1, borderColor: '#E0E4EF', borderRadius: 12, color: AUTH_COLORS.ink, backgroundColor: '#FFF', fontSize: 18, fontWeight: '700' }, otpBoxOn: { borderColor: AUTH_COLORS.purple, backgroundColor: '#FAF8FF' }, resendRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 }, muted: { color: '#9AA1B9' }, otpButton: { marginTop: 58 }, requirements: { backgroundColor: '#F6F5FA', borderRadius: 13, padding: 14, marginTop: 4 }, requirement: { flexDirection: 'row', alignItems: 'center', marginVertical: 4 }, requirementText: { color: '#7B829F', fontSize: 12, marginLeft: 8 }, requirementMet: { color: '#38664F' }, successContent: { justifyContent: 'center', alignItems: 'center' }, successRing: { width: 134, height: 134, borderRadius: 67, backgroundColor: '#F0E5FF', borderWidth: 12, borderColor: '#F8F1FF', alignItems: 'center', justifyContent: 'center', marginBottom: 22 }, successCircle: { width: 82, height: 82, borderRadius: 41, backgroundColor: '#6B35EC', alignItems: 'center', justifyContent: 'center', elevation: 8 }, detail: { minHeight: 64, borderRadius: 15, borderWidth: 1, borderColor: '#E2E5F0', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 11, backgroundColor: '#FFF' }, detailIcon: { width: 35, height: 35, borderRadius: 11, backgroundColor: '#F4F0FF', alignItems: 'center', justifyContent: 'center', marginRight: 10 }, detailBody: { flex: 1 }, detailLabel: { color: '#7780A1', fontSize: 11 }, detailValue: { color: '#232846', fontSize: 14, marginTop: 2, fontWeight: '500' }, photo: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#F2E8FA', borderWidth: 4, borderColor: '#E8D3FA', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginTop: -12, marginBottom: 18 }, camera: { position: 'absolute', right: -3, bottom: 4, width: 30, height: 30, borderRadius: 15, backgroundColor: AUTH_COLORS.purple, borderWidth: 3, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },

  // Interactive DOB Modal & Country Styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(5, 2, 18, 0.72)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dateModalCard: { width: '100%', maxWidth: 380, backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.25, shadowRadius: 20, elevation: 12 },
  dateModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  dateModalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  dateModalSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  dateModalClose: { padding: 4 },
  datePreviewBox: { backgroundColor: '#FAF5FF', borderWidth: 1.5, borderColor: '#E9D5FF', borderRadius: 16, padding: 12, marginBottom: 16 },
  datePreviewBoxWarn: { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' },
  datePreviewText: { fontSize: 15, fontWeight: '800', color: '#1E293B' },
  agePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  agePillSuccess: { backgroundColor: '#DCFCE7' },
  agePillWarn: { backgroundColor: '#FEE2E2' },
  agePillText: { fontSize: 11, fontWeight: '700' },
  agePillTextSuccess: { color: '#15803D' },
  agePillTextWarn: { color: '#B91C1C' },
  pickerColumnsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  pickerCol: { flex: 1, alignItems: 'center' },
  pickerColHeader: { fontSize: 11, fontWeight: '800', color: '#94A3B8', letterSpacing: 0.8, marginBottom: 8 },
  colScroll: { height: 180, width: '100%', backgroundColor: '#F8FAFC', borderRadius: 14, padding: 4 },
  pickerItem: { height: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 10, marginVertical: 2 },
  pickerItemActive: { backgroundColor: AUTH_COLORS.purple },
  pickerItemText: { fontSize: 14, fontWeight: '600', color: '#334155' },
  pickerItemTextActive: { color: '#FFFFFF', fontWeight: '800' },
  dateModalActions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  dateCancelBtn: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  dateCancelText: { fontSize: 14, fontWeight: '700', color: '#64748B' },
  dateConfirmBtn: { flex: 1.6, height: 48, borderRadius: 14, backgroundColor: AUTH_COLORS.purple, justifyContent: 'center', alignItems: 'center' },
  dateConfirmBtnDisabled: { opacity: 0.4 },
  dateConfirmText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  editBadge: { backgroundColor: '#F3E8FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginRight: 6 },
  editBadgeText: { fontSize: 11, fontWeight: '700', color: AUTH_COLORS.purple },
  rightBadgeWrap: { marginRight: 6 },
  quickCountryScroll: { flexDirection: 'row', marginBottom: 14, marginTop: -4 },
  countryChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginRight: 8 },
  countryChipActive: { borderColor: AUTH_COLORS.purple, backgroundColor: '#FAF5FF' },
  countryChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  countryChipTextActive: { color: AUTH_COLORS.purple, fontWeight: '700' },
  presetAvatarsRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 18 },
  presetAvatarBtn: { width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: '#E2E8F0', overflow: 'hidden' },
  presetAvatarBtnActive: { borderColor: AUTH_COLORS.purple, borderWidth: 3 },
  presetAvatarImg: { width: '100%', height: '100%' },

  // Phone Input & Country Selector Styles
  phoneContainer: { marginBottom: 14 },
  phoneLabel: { color: '#7780A1', fontSize: 11, marginBottom: 6, fontWeight: '600' },
  phoneInputBox: { minHeight: 58, borderRadius: 15, borderWidth: 1, borderColor: '#E2E5F0', flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', paddingHorizontal: 12 },
  phoneCountryPickerBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingRight: 6 },
  phoneCountryFlag: { fontSize: 20, marginRight: 5 },
  phoneCountryCode: { fontSize: 14.5, fontWeight: '700', color: '#1E293B' },
  phoneDivider: { width: 1, height: 26, backgroundColor: '#CBD5E1', marginHorizontal: 8 },
  phoneTextInput: { flex: 1, fontSize: 15, fontWeight: '600', color: AUTH_COLORS.ink, paddingVertical: 8 },
  authCountryChipsRow: { flexDirection: 'row', marginTop: 8, marginBottom: 2 },
  authCountryChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, marginRight: 6 },
  authCountryChipActive: { borderColor: AUTH_COLORS.purple, backgroundColor: '#FAF5FF' },
  authCountryChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  authCountryChipTextActive: { color: AUTH_COLORS.purple, fontWeight: '700' },
});
