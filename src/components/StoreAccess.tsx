import React, { useState } from 'react';
import { KeyRound, Store } from 'lucide-react';

interface StoreSession {
  token: string;
  storeId: string;
  storeName: string;
}

export function StoreAccess({ onSession }: { onSession: (session: StoreSession) => void }) {
  const [mode, setMode] = useState<'demo' | 'create'>('demo');
  const [storeName, setStoreName] = useState('');
  const [storeId, setStoreId] = useState('store-al-rehman');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(mode === 'create' ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'create' ? { storeName, pin } : { storeId, pin })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Access nahi mil saka.');
      onSession({ token: data.token, storeId: data.storeId, storeName: data.storeName });
    } catch (err: any) {
      setError(err.message || 'Dobara try karein.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0a0f0d] px-4 py-10 text-white flex items-center justify-center">
      <section className="w-full max-w-md rounded-3xl border border-[#1a3a2a] bg-[#111f18] p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-3"><div className="rounded-2xl bg-emerald-500/15 p-3"><Store className="text-emerald-400" /></div><div><p className="font-black tracking-wide text-emerald-400">MUNSHI.AI</p><h1 className="text-xl font-bold">Aapka Digital Munshi</h1></div></div>
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#0a0f0d] p-1 text-sm font-bold">
          <button onClick={() => setMode('demo')} className={`rounded-lg py-2 ${mode === 'demo' ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>Demo Login</button>
          <button onClick={() => setMode('create')} className={`rounded-lg py-2 ${mode === 'create' ? 'bg-emerald-500 text-black' : 'text-gray-400'}`}>New Store</button>
        </div>
        {mode === 'demo' && <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm"><b className="text-amber-300">Judge Demo Access</b><br />Store ID: <code>store-al-rehman</code> · PIN: <code className="font-black text-white">1234</code></div>}
        <form onSubmit={submit} className="space-y-4">
          {mode === 'create' ? <label className="block text-sm font-semibold">Store name<input required minLength={2} value={storeName} onChange={e => setStoreName(e.target.value)} placeholder="e.g. Rehman Kiryana" className="mt-1.5 w-full rounded-xl border border-[#1a3a2a] bg-[#0a0f0d] p-3 outline-none focus:border-emerald-400" /></label> : <label className="block text-sm font-semibold">Store ID<input required value={storeId} onChange={e => setStoreId(e.target.value)} className="mt-1.5 w-full rounded-xl border border-[#1a3a2a] bg-[#0a0f0d] p-3 outline-none focus:border-emerald-400" /></label>}
          <label className="block text-sm font-semibold">{mode === 'create' ? 'Choose a private 4–8 digit PIN' : 'PIN'}<input required inputMode="numeric" pattern="[0-9]{4,8}" maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} className="mt-1.5 w-full rounded-xl border border-[#1a3a2a] bg-[#0a0f0d] p-3 outline-none focus:border-emerald-400" /></label>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 p-3 font-black text-[#07110c] disabled:opacity-60"><KeyRound size={17} />{loading ? 'Please wait…' : mode === 'create' ? 'Create store & continue' : 'Open dashboard'}</button>
        </form>
      </section>
    </main>
  );
}
