import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
} from 'lucide-react-native';
import { forget, login, request, restore } from './src/api';
import { Atmosphere } from './src/Aurora';
import { Glow, Ink } from './src/Glow';
import { Chat } from './src/Chat';
import { makeStyles, useColors } from './src/theme';

function Login({ enter }: { enter: (token: string) => void }) {
  const c = useColors(),
    s = useStyles();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const disabled = !username.trim() || !password || busy;
  const submit = async () => {
    if (disabled) return;
    setBusy(true);
    setError('');
    try {
      enter(await login(username.trim(), password));
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败，请重试');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={s.root}>
      <Atmosphere empty />
      <KeyboardAvoidingView style={s.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={s.center}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.form}>
            <View style={s.hero}>
              <Glow size={115} typing={username + password.length} />
            </View>
            <Text style={s.brand}>BOT-A</Text>
            <View style={s.field}>
              <UserRound size={19} color={c.content.muted} />
              <TextInput
                style={s.input}
                placeholder="账号"
                accessibilityLabel="账号"
                autoCapitalize="none"
                autoCorrect={false}
                value={username}
                onChangeText={setUsername}
                maxLength={64}
                textContentType="username"
                autoComplete="username"
                placeholderTextColor={c.content.muted}
                selectionColor={c.accent}
                editable={!busy}
              />
            </View>
            <View style={s.field}>
              <LockKeyhole size={19} color={c.content.muted} />
              <TextInput
                style={s.input}
                placeholder="密码"
                accessibilityLabel="密码"
                autoCapitalize="none"
                autoCorrect={false}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!show}
                maxLength={256}
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                placeholderTextColor={c.content.muted}
                selectionColor={c.accent}
                editable={!busy}
              />
              <Pressable
                hitSlop={11}
                accessibilityRole="button"
                accessibilityLabel={show ? '隐藏密码' : '显示密码'}
                onPress={() => setShow(!show)}
              >
                {show ? (
                  <EyeOff size={19} color={c.content.muted} />
                ) : (
                  <Eye size={19} color={c.content.muted} />
                )}
              </Pressable>
            </View>
            {error ? <Text style={s.error}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="登录"
              onPress={submit}
              disabled={disabled}
              style={({ pressed }) => [s.login, pressed && s.pressed]}
            >
              <Ink />
              {busy ? (
                <ActivityIndicator color={c.inverse} />
              ) : (
                <>
                  <Text style={s.buttonText}>登录</Text>
                  <ArrowRight size={19} color={c.inverse} />
                </>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function App() {
  const [token, setToken] = useState<string | null>();
  const dark = useColorScheme() === 'dark';
  const s = useStyles();
  useEffect(() => {
    restore()
      .then(setToken)
      .catch(() => setToken(null));
  }, []);
  const expired = useCallback(() => {
    setToken(null);
    forget().catch(() => Alert.alert('无法清除本地凭证', '请检查设备钥匙串。'));
  }, []);
  const logout = () => {
    if (token) request('/logout', token, {}).catch(() => {});
    expired();
  };
  return (
    <SafeAreaProvider>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      {token === undefined ? (
        <View style={[s.root, s.center]}>
          <ActivityIndicator />
        </View>
      ) : token ? (
        <Chat token={token} expired={expired} onLogout={logout} />
      ) : (
        <Login enter={setToken} />
      )}
    </SafeAreaProvider>
  );
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.bg.base },
  flex: { flex: 1 },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    paddingVertical: 30,
  },
  form: { width: '100%', maxWidth: 358, paddingBottom: 52 },
  hero: { alignSelf: 'center', marginBottom: 2 },
  brand: {
    fontSize: 37,
    lineHeight: 46,
    fontWeight: '700',
    letterSpacing: -1.6,
    color: c.content.primary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    letterSpacing: 1,
    color: c.content.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: c.border.default,
    backgroundColor: c.glass,
    borderRadius: 21,
    marginBottom: 14,
    paddingHorizontal: 19,
  },
  input: {
    flex: 1,
    minHeight: 57,
    padding: 0,
    fontSize: 16,
    color: c.content.primary,
  },
  error: {
    fontSize: 14,
    color: c.error,
    marginHorizontal: 4,
    marginVertical: 5,
  },
  login: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'center',
    backgroundColor: c.button,
    overflow: 'hidden',
    borderRadius: 21,
    height: 57,
    marginTop: 14,
  },
  buttonText: { fontSize: 17, fontWeight: '600', color: c.inverse },
  pressed: { opacity: 0.8 },
}));
