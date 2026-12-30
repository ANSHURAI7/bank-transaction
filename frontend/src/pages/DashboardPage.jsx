import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Plus,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import { formatDateTime, formatINR, shortId } from '../utils/format';
import Badge from '../components/Badge';
import ReceiptModal from '../components/ReceiptModal';

export default function DashboardPage() {
  const { health } = useOutletContext() || {};
  const [accounts, setAccounts] = useState([]);
  const [balances, setBalances] = useState({});
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [selectedTxId, setSelectedTxId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accountsRes, txRes] = await Promise.all([
        api.get('/api/accounts'),
        api.get('/api/transactions?page=1&limit=5'),
      ]);

      const fetchedAccounts = accountsRes.data?.accounts || [];
      setAccounts(fetchedAccounts);
      setRecentTransactions(txRes.data?.transactions || []);

      const balanceEntries = await Promise.all(
        fetchedAccounts.map(async (acc) => {
          try {
            const { data } = await api.get(`/api/accounts/balance/${acc._id}`);
            return [acc._id, data?.balance ?? 0];
          } catch {
            return [acc._id, null];
          }
        })
      );

      setBalances(Object.fromEntries(balanceEntries));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleCreateAccount() {
    setCreating(true);
    setError('');
    try {
      const { data } = await api.post('/api/accounts');
      const newAcc = data?.account;
      if (newAcc) {
        setAccounts((prev) => [newAcc, ...prev]);
        setBalances((prev) => ({ ...prev, [newAcc._id]: 0 }));
      } else {
        await loadDashboard();
      }
    } catch (err) {
      if (err?.response?.status === 409) {
        setError(getApiErrorMessage(err, 'You already have a primary account.'));
        await loadDashboard();
      } else {
        setError(getApiErrorMessage(err, 'Failed to create account.'));
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyId(id) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard failures
    }
  }

  // Display only the single primary account (first ACTIVE account, else first account).
  // To remove an extra empty test account from MongoDB (e.g. 6acbde576acb5ef9e0b4227f),
  // archive it with: db.accounts.updateOne({ _id: ObjectId("...") }, { $set: { status: "CLOSED" } })
  // or delete it only if it has zero ledger/transaction references.
  const primaryAccount = accounts.find((acc) => acc.status === 'ACTIVE') || accounts[0] || null;
  const visibleAccounts = primaryAccount ? [primaryAccount] : [];
  const primaryBalance = primaryAccount ? balances[primaryAccount._id] : null;
  const totalBalance = typeof primaryBalance === 'number' ? primaryBalance : 0;

  const healthDot =
    health?.status === 'ok'
      ? 'bg-emerald-500'
      : health?.status === 'checking'
        ? 'bg-amber-400'
        : 'bg-rose-500';

  const healthText =
    health?.status === 'ok'
      ? 'API Connected'
      : health?.status === 'checking'
        ? 'Checking API...'
        : 'API Unavailable';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Dashboard</h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
            <span className={`inline-block h-2 w-2 rounded-full ${healthDot}`} />
            <span>{healthText}</span>
            <span className="text-slate-300">•</span>
            <span className="tabular-nums">
              Total Balance:{' '}
              <span className="font-semibold text-slate-900">{formatINR(totalBalance)}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {!loading && accounts.length >= 1 ? (
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium bg-emerald-50 border border-emerald-200 text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Primary Account Active
            </span>
          ) : (
            !loading && (
              <button
                type="button"
                onClick={handleCreateAccount}
                disabled={creating}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                + New Account
              </button>
            )
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Accounts grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Your Accounts</h2>
          <Link
            to="/transfer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 hover:text-emerald-700"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Transfer money
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 animate-pulse h-36"
              />
            ))}
          </div>
        ) : accounts.length === 0 ? (
          <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-8 text-center">
            <div className="h-11 w-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
              <Wallet className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">No accounts yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;+ New Account&rdquo; to open your first INR ledger account.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleAccounts.map((acc) => {
              const bal = balances[acc._id];
              return (
                <div
                  key={acc._id}
                  className="bg-white border border-slate-200 shadow-sm rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                        {acc.currency || 'INR'} Account
                      </p>
                      <button
                        type="button"
                        onClick={() => handleCopyId(acc._id)}
                        className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-slate-600 hover:text-slate-900"
                        title={`Copy full account ID: ${acc._id}`}
                      >
                        <span>{shortId(acc._id, 8, 6)}</span>
                        {copiedId === acc._id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    </div>
                    <Badge value={acc.status} />
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Available Balance</p>
                    <p className="text-2xl font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {bal === null || bal === undefined ? '—' : formatINR(bal)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent 5 transactions */}
      <section className="bg-white border border-slate-200 shadow-sm rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <p className="text-xs text-slate-500 mt-0.5">Latest 5 ledger transfers</p>
          </div>
          <Link
            to="/transactions"
            className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading recent activity...
          </div>
        ) : recentTransactions.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-slate-500">
            No transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Transaction</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTransactions.map((tx) => (
                  <tr
                    key={tx._id}
                    onClick={() => setSelectedTxId(tx._id)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs text-slate-900">{shortId(tx._id, 8, 6)}</p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">
                        {shortId(tx.fromAccount)} → {shortId(tx.toAccount)}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge value={tx.type} />
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge value={tx.status} />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ReceiptModal
        transactionId={selectedTxId}
        onClose={() => setSelectedTxId(null)}
        onReversed={loadDashboard}
      />
    </div>
  );
}
