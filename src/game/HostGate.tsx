// The Host's passcode, shared by the Host page and the Questions page: unlocking one unlocks both on this device.
import { useState, type FormEvent, type ReactNode } from 'react';
import { hashPasscode } from './questions';
import { useQuestionSet } from './useFontaine';

const UNLOCK_KEY = 'fontaine:author-unlocked';

export function HostGate({ title, children }: { title: string; children: ReactNode }) {
  const { questionSet, update } = useQuestionSet(60_000);
  const [unlockedHash, setUnlockedHash] = useState(() => localStorage.getItem(UNLOCK_KEY));

  if (!questionSet) return <div className="fb-loading">Opening the Opera Epiclese…</div>;
  if (questionSet.passcodeHash && unlockedHash === questionSet.passcodeHash) return <>{children}</>;
  return (
    <PasscodeForm
      title={title}
      settingNew={!questionSet.passcodeHash}
      expected={questionSet.passcodeHash}
      onUnlock={async (hash, isNew) => {
        if (isNew) await update((d) => (d ? { ...d, passcodeHash: hash } : 'Not loaded.'));
        localStorage.setItem(UNLOCK_KEY, hash);
        setUnlockedHash(hash);
      }}
    />
  );
}

function PasscodeForm({ title, settingNew, expected, onUnlock }: { title: string; settingNew: boolean; expected: string; onUnlock: (hash: string, isNew: boolean) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 3) return setError('Use at least 3 characters.');
    const hash = await hashPasscode(code);
    if (!settingNew && hash !== expected) return setError('Wrong passcode.');
    onUnlock(hash, settingNew);
  };
  return (
    <form className="fb-author-gate" onSubmit={submit}>
      <h1>{title}</h1>
      <p>{settingNew ? 'Choose a Host passcode. It opens the Host page and the Questions, so keep it from the Players.' : 'Enter the Host passcode.'}</p>
      <input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
      {error && <p className="fb-error">{error}</p>}
      <button type="submit">{settingNew ? 'Set passcode' : 'Unlock'}</button>
    </form>
  );
}
