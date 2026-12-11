import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Field, T } from '@/components/ui';
import { useStore } from '@/lib/store';
import { isOffline, supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

type Mode = 'in' | 'up' | 'forgot';

export default function SignIn() {
  const c = useColors();
  const { session } = useStore();
  const [mode, setMode] = useState<Mode>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (session) return <Redirect href="/" />;

  const switchTo = (m: Mode) => { setMode(m); setMsg(''); };

  const go = async () => {
    const e = email.trim();
    if (!e) return setMsg('Enter your email.');
    if (mode !== 'forgot' && password.length < 6) return setMsg('Passwords need at least 6 characters.');
    if (mode === 'up' && !name.trim()) return setMsg('Add your name so friends know who you are.');
    setBusy(true); setMsg('');
    try {
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: e, password, options: { data: { name: name.trim() } } });
        if (error) throw error;
        if (!data.session) setMsg('Check your email to confirm your account, then sign in.');
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(e);
        if (error) throw error;
        setMsg('Check your email for a link to set a new password.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: e, password });
        if (error) throw error;
      }
    } catch (err) {
      const m = String((err as { message?: string })?.message ?? err);
      setMsg(isOffline(err) ? 'Can’t reach the internet right now.'
        : /invalid login/i.test(m) ? 'That email and password don’t match.'
        : /already registered/i.test(m) ? 'That email already has an account. Try signing in.'
        : /signups? not allowed/i.test(m) ? 'New accounts are turned off right now.'
        : m);
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 48, maxWidth: 480, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <T kind="title" style={{ fontSize: 40, lineHeight: 44 }}>Fairway Folio</T>
          <T kind="soft" style={{ marginTop: 6, fontSize: 17, lineHeight: 24 }}>
            Every round, who you played with and how it went. Add friends to see theirs.
          </T>

          <Card style={{ marginTop: 24, gap: 14 }}>
            <T kind="h2">{mode === 'up' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Sign in'}</T>
            {mode === 'up' ? (
              <Field label="Your name" value={name} onChangeText={setName} placeholder="What friends will see" maxLength={40} autoComplete="name" textContentType="name" />
            ) : null}
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            {mode !== 'forgot' ? (
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry
                textContentType={mode === 'up' ? 'newPassword' : 'password'} autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
                onSubmitEditing={go} returnKeyType="go" />
            ) : null}
            <Button kind="main" title={mode === 'up' ? 'Create account' : mode === 'forgot' ? 'Send reset email' : 'Sign in'} onPress={go} busy={busy} />
            {msg ? <T style={{ color: c.red, fontSize: 15 }}>{msg}</T> : null}
          </Card>

          <View style={{ marginTop: 18, gap: 4, alignItems: 'flex-start' }}>
            {mode === 'in' ? (
              <>
                <Button kind="link" title="New here? Create an account" onPress={() => switchTo('up')} />
                <Button kind="link" title="Forgot password?" onPress={() => switchTo('forgot')} />
              </>
            ) : (
              <Button kind="link" title="Already have an account? Sign in" onPress={() => switchTo('in')} />
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
