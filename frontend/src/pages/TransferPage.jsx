import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  Search,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import { formatINR, shortId } from '../utils/format';

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function TransferPage() {
  const [fromAccount, setFromAccount] = useState(null);
  const [balance, setBalance] = useState(null);
  const [loadingAccount, setLoadingAccount] = useState(true);

  const [recipientMode, setRecipientMode] = useState('email'); // 'email' | 'accountId'
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientAccountId, setRecipientAccountId] = useState('');
  const [resolvedRecipient, setResolvedRecipient] = useState(null); // { accountId, holderName, email }
  const [lookingUp, setLookingUp] = useState(false);

  const [amount, setAmount] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [showTechnical, setShowTechnical] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    let active = true;
    async function fetchPrimaryAccount() {
      setLoadingAccount(true);
      try {
        const { data } = await api.get('/api/accounts');
        const activeAccount = (data?.accounts || []).find((acc) => acc.status === 'ACTIVE') || null;
        if (!active) return;

        setFromAccount(activeAccount);
        if (activeAccount) {
          try {
            const res = await api.get(`/api/accounts/balance/${activeAccount._id}`);
            if (active) setBalance(res.data?.balance ?? 0);
          } catch {
            if (active) setBalance(null);
          }
        }
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Failed to load your ACTIVE account.'));
      } finally {
        if (active) setLoadingAccount(false);
      }
    }
    fetchPrimaryAccount();
    return () => {
      active = false;
    };
  }, []);

  async function refreshBalance(accountId) {
    if (!accountId) return;
    try {
      const { data } = await api.get(`/api/accounts/balance/${accountId}`);
      setBalance(data?.balance ?? 0);
    } catch {
      // ignore balance refresh error
    }
  }

  async function lookupByEmail(emailValue) {
    const normalized = String(emailValue || '').trim().toLowerCase();
    if (!normalized) {
      throw new Error('Recipient email address is required.');
    }
    if (!/^\S+@\S+\.\S+$/.test(normalized)) {
      throw new Error('Please enter a valid recipient email address.');
    }

    const { data } = await api.get(`/api/accounts/lookup?email=${encodeURIComponent(normalized)}`);
    return {
      accountId: data.accountId,
      holderName: data.holderName,
      email: normalized,
    };
  }

  async function handleVerifyRecipient() {
    setError('');
    setSuccess(null);
    setLookingUp(true);
    try {
      const found = await lookupByEmail(recipientEmail);
      setResolvedRecipient(found);
    } catch (err) {
      setResolvedRecipient(null);
      setError(getApiErrorMessage(err, 'Could not find recipient account.'));
    } finally {
      setLookingUp(false);
    }
  }

  function handleModeChange(nextMode) {
    setRecipientMode(nextMode);
    setError('');
    setResolvedRecipient(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess(null);

    const parsedAmount = Number(amount);
    if (!fromAccount?._id) {
      setError('You need an ACTIVE account before making a transfer.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid INR amount greater than 0.');
      return;
    }

    let destinationAccountId = '';
    let recipientLabel = '';

    setSubmitting(true);
    try {
      if (recipientMode === 'email') {
        const normalizedEmail = recipientEmail.trim().toLowerCase();
        const found =
          resolvedRecipient && resolvedRecipient.email === normalizedEmail
            ? resolvedRecipient
            : await lookupByEmail(normalizedEmail);

        setResolvedRecipient(found);
        destinationAccountId = found.accountId;
        recipientLabel = `${found.holderName} (${found.email})`;
      } else {
        destinationAccountId = recipientAccountId.trim();
        if (!destinationAccountId) {
          setError('Destination Account Number / ID is required.');
          setSubmitting(false);
          return;
        }
        recipientLabel = shortId(destinationAccountId, 8, 6);
      }

      if (String(fromAccount._id) === String(destinationAccountId)) {
        setError('Destination account must be different from your source account.');
        setSubmitting(false);
        return;
      }

      const response = await api.post('/api/transactions', {
        fromAccount: fromAccount._id,
        toAccount: destinationAccountId,
        amount: parsedAmount,
        idempotencyKey,
      });

      // Rotate idempotencyKey ONLY on successful 200/201 response
      if (response.status === 200 || response.status === 201) {
        const tx = response.data?.transaction;
        setSuccess({
          message: response.data?.message || 'Transfer completed successfully.',
          recipientLabel,
          transaction: tx,
        });
        setAmount('');
        setIdempotencyKey(generateIdempotencyKey());
        await refreshBalance(fromAccount._id);
      }
    } catch (err) {
      // Preserve the SAME idempotencyKey on failure for safe retries
      setError(getApiErrorMessage(err, 'Transfer failed. Please check the details and retry.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Transfer Money</h1>
        <p className="text-sm text-slate-500 mt-1">
          Send an instant INR transfer by recipient email or account ID.
        </p>
      </div>

      {success && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-800 space-y-1">
            <p className="font-semibold">{success.message}</p>
            <p className="text-xs text-emerald-700">
              Sent to <span className="font-medium">{success.recipientLabel}</span>
              {success.transaction && (
                <>
                  {' '}•{' '}
                  <span className="font-semibold tabular-nums">
                    {formatINR(success.transaction.amount)}
                  </span>
                </>
              )}
            </p>
            <Link
              to="/transactions"
              className="inline-block text-xs font-semibold text-emerald-700 underline underline-offset-2 mt-1"
            >
              View in Statements
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <p className="text-sm font-medium text-rose-700">{error}</p>
        </div>
      )}

      <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-6">
        {loadingAccount ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading your primary account...
          </div>
        ) : !fromAccount ? (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">No ACTIVE source account</p>
            <p className="text-xs text-slate-500">
              Create an active account on the Dashboard before initiating a transfer.
            </p>
            <Link
              to="/"
              className="inline-block mt-2 text-sm font-medium text-emerald-600 hover:text-emerald-700"
            >
              Go to Dashboard
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Primary ACTIVE account summary */}
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                  From Primary Account
                </p>
                <p className="font-mono text-xs text-slate-800 mt-1">
                  {shortId(fromAccount._id, 10, 6)} ({fromAccount.currency || 'INR'})
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Available Balance</p>
                <p className="text-lg font-semibold text-slate-900 tabular-nums">
                  {balance === null ? '—' : formatINR(balance)}
                </p>
              </div>
            </div>

            {/* Segmented recipient toggle */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Send to</span>
                <div
                  role="tablist"
                  aria-label="Recipient lookup method"
                  className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={recipientMode === 'email'}
                    onClick={() => handleModeChange('email')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      recipientMode === 'email'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Email
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={recipientMode === 'accountId'}
                    onClick={() => handleModeChange('accountId')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      recipientMode === 'accountId'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Account Number / ID
                  </button>
                </div>
              </div>

              {recipientMode === 'email' ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      id="recipientEmail"
                      type="email"
                      value={recipientEmail}
                      onChange={(e) => {
                        setRecipientEmail(e.target.value);
                        setResolvedRecipient(null);
                      }}
                      placeholder="recipient@example.com"
                      className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyRecipient}
                      disabled={lookingUp || !recipientEmail.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {lookingUp ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                      Verify
                    </button>
                  </div>

                  {resolvedRecipient && (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                      <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>
                        Verified recipient:{' '}
                        <span className="font-semibold">{resolvedRecipient.holderName}</span> (
                        <span className="font-mono">{shortId(resolvedRecipient.accountId)}</span>)
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <input
                  id="recipientAccountId"
                  type="text"
                  value={recipientAccountId}
                  onChange={(e) => setRecipientAccountId(e.target.value)}
                  placeholder="Enter recipient Account Number / ID"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              )}
            </div>

            <div>
              <label htmlFor="amount" className="block text-sm font-medium text-slate-700 mb-1.5">
                Amount (INR)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-medium">
                  ₹
                </span>
                <input
                  id="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-300 pl-8 pr-3.5 py-2.5 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm px-4 py-2.5 shadow-sm transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing transfer...
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-4 w-4" />
                  Send Transfer
                </>
              )}
            </button>

            {/* Collapsed technical details toggle for demos */}
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowTechnical((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Technical details
                {showTechnical ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showTechnical && (
                <div className="mt-2.5 rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Active Idempotency Key
                  </p>
                  <p className="font-mono text-xs text-slate-700 break-all">{idempotencyKey}</p>
                  <p className="text-[11px] text-slate-500">
                    Automatically preserved on failed attempts and rotated after a successful
                    transfer (200/201).
                  </p>
                </div>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
