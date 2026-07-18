import { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'premium-bank-dashboard-v1';
const BRANCH_KEY = 'premium-bank-branch-v1';

const accountTypes = [
  { value: 'savings', label: 'Savings Account' },
  { value: 'salary', label: 'Salary Account' },
  { value: 'premium', label: 'Premium Savings Account' },
];

const formatCurrency = (value) => `₹${Number(value).toFixed(2)}`;

const verifyName = (value) => {
  if (typeof value === 'string' && value.trim().replace(/\s/g, '').match(/^[A-Za-z]+$/)) {
    return value.trim();
  }
  throw new Error('Data Error: Account holder name must contain only letters.');
};

const verifyAccountNumber = (value) => {
  const trimmed = String(value).trim();
  if (/^\d{10}$/.test(trimmed)) {
    return trimmed;
  }
  throw new Error('Data Error: Account number must be exactly 10 digits.');
};

class Account {
  constructor(holderName, accountNumber, balance, accountClass, accountType, transactions = [], createdAt = null) {
    this.holderName = verifyName(holderName);
    this.accountNumber = verifyAccountNumber(accountNumber);
    this.balance = Number(balance);
    this.accountClass = accountClass;
    this.accountType = accountType;
    this.transactions = transactions;
    this.createdAt = createdAt || new Date().toISOString();
  }

  addTransaction(type, amount, note = '') {
    this.transactions.unshift({
      type,
      amount: Number(amount),
      note,
      date: new Date().toISOString(),
    });
  }

  deposit(amount, note = '') {
    if (amount <= 0) {
      throw new Error('Transaction Failed: Invalid deposit amount.');
    }
    this.balance += amount;
    this.addTransaction('Deposit', amount, note);
  }

  withdraw(amount, note = '') {
    if (amount > this.balance) {
      throw new Error('Transaction Failed: Insufficient funds.');
    }
    this.balance -= amount;
    this.addTransaction('Withdrawal', amount, note);
  }

  addInterest() {
    throw new Error('Interest not available for this account type.');
  }
}

class SavingsAccount extends Account {
  constructor(holderName, accountNumber, balance, transactions, createdAt) {
    super(holderName, accountNumber, balance, 'savings', 'Savings Account', transactions, createdAt);
  }

  addInterest() {
    const interest = this.balance * 0.05;
    this.balance += interest;
    this.addTransaction('Interest', interest, '5% savings interest');
  }
}

class PremiumSavingsAccount extends Account {
  constructor(holderName, accountNumber, balance, transactions, createdAt) {
    super(holderName, accountNumber, balance, 'premium', 'Premium Savings Account', transactions, createdAt);
  }

  addInterest() {
    const interest = this.balance * 0.07;
    this.balance += interest;
    this.addTransaction('Interest', interest, '7% premium interest');
  }
}

class SalaryAccount extends Account {
  constructor(holderName, accountNumber, balance, transactions, createdAt) {
    super(holderName, accountNumber, balance, 'salary', 'Salary Account', transactions, createdAt);
  }

  deposit(amount, note = '') {
    if (amount < 20000) {
      throw new Error('Transaction Denied: Deposit should be more than 20,000.');
    }
    super.deposit(amount, note);
  }

  withdraw(amount, note = '') {
    if (amount < 10000) {
      throw new Error('Transaction Denied: Withdrawal should be more than 10,000.');
    }
    super.withdraw(amount, note);
  }
}

const createAccount = (values) => {
  const { holderName, accountNumber, initialDeposit, accountType } = values;
  if (accountType === 'salary') {
    return new SalaryAccount(holderName, accountNumber, initialDeposit);
  }
  if (accountType === 'premium') {
    return new PremiumSavingsAccount(holderName, accountNumber, initialDeposit);
  }
  return new SavingsAccount(holderName, accountNumber, initialDeposit);
};

function App() {
  const [branch, setBranch] = useState('Mohali');
  const [accounts, setAccounts] = useState([]);
  const [message, setMessage] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [form, setForm] = useState({ holderName: '', accountNumber: '', initialDeposit: '', accountType: 'savings' });
  const [transaction, setTransaction] = useState({ amount: '', memo: '' });

  const selectedAccount = useMemo(
    () => accounts.find((account) => account.accountNumber === selectedAccountId),
    [accounts, selectedAccountId]
  );

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const storedBranch = localStorage.getItem(BRANCH_KEY);
    if (storedBranch) setBranch(storedBranch);
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored);
      setAccounts(parsed.map((item) => createAccount(item)));
    } catch (error) {
      console.error('Failed to load saved accounts', error);
    }
  }, []);

  useEffect(() => {
    const serializable = accounts.map((account) => ({
      holderName: account.holderName,
      accountNumber: account.accountNumber,
      balance: account.balance,
      accountType: account.accountClass,
      transactions: account.transactions,
      createdAt: account.createdAt,
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  }, [accounts]);

  useEffect(() => {
    localStorage.setItem(BRANCH_KEY, branch);
  }, [branch]);

  const stats = useMemo(() => {
    const totalAssets = accounts.reduce((sum, account) => sum + account.balance, 0);
    const premiumAccounts = accounts.filter((account) => account.accountClass === 'premium').length;
    return { totalAssets, totalAccounts: accounts.length, premiumAccounts };
  }, [accounts]);

  const handleFormChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleTransactionChange = (field, value) => {
    setTransaction((prev) => ({ ...prev, [field]: value }));
  };

  const addAccount = (event) => {
    event.preventDefault();
    try {
      if (accounts.some((account) => account.accountNumber === form.accountNumber.trim())) {
        throw new Error('System Error: Account number already active in the database.');
      }
      const account = createAccount({
        holderName: form.holderName,
        accountNumber: form.accountNumber,
        initialDeposit: Number(form.initialDeposit),
        accountType: form.accountType,
      });
      setAccounts((prev) => [account, ...prev]);
      setMessage(`Success: ${account.accountType} established for ${account.holderName}.`);
      setForm({ holderName: '', accountNumber: '', initialDeposit: '', accountType: 'savings' });
      setSelectedAccountId(account.accountNumber);
    } catch (error) {
      setMessage(error.message);
    }
  };

  const updateBranch = () => {
    if (!branch.trim()) {
      setMessage('Branch name cannot be empty.');
      return;
    }
    setMessage(`System Notice: All accounts migrated to the ${branch} branch.`);
  };

  const runTransaction = (type) => {
    if (!selectedAccount) {
      setMessage('Select an account to continue.');
      return;
    }
    const amount = Number(transaction.amount);
    const note = transaction.memo.trim();
    if (!amount || amount <= 0) {
      setMessage('Input Error: Enter a valid amount.');
      return;
    }

    const updateAccounts = accounts.map((account) => {
      if (account.accountNumber !== selectedAccount.accountNumber) return account;
      try {
        if (type === 'deposit') {
          account.deposit(amount, note);
          setMessage(`Success: Deposited ${formatCurrency(amount)}. Updated Balance: ${formatCurrency(account.balance)}`);
        } else if (type === 'withdraw') {
          account.withdraw(amount, note);
          setMessage(`Success: Withdrawn ${formatCurrency(amount)}. Remaining Balance: ${formatCurrency(account.balance)}`);
        } else {
          account.addInterest();
          setMessage(`Success: Interest applied. New Balance: ${formatCurrency(account.balance)}`);
        }
      } catch (error) {
        setMessage(error.message);
      }
      return { ...account };
    });

    setAccounts(updateAccounts);
    setTransaction({ amount: '', memo: '' });
  };

  return (
    <div className="container">
      <header className="hero">
        <div>
          <span className="eyebrow">Premium Banking Experience</span>
          <h1>Bank Management Dashboard</h1>
          <p className="subtitle">Modern account controls, analytics, and premium-tier benefits for every client.</p>
        </div>
        <div className="hero-card">
          <span className="tag">Live Branch</span>
          <p className="hero-value">{branch}</p>
          <p className="hero-note">Branch location is shared globally across all accounts.</p>
        </div>
      </header>

      <section className="panel stats-panel">
        <div className="stats-grid">
          <article className="stat-card">
            <p className="stat-label">Total Assets</p>
            <h2>{formatCurrency(stats.totalAssets)}</h2>
          </article>
          <article className="stat-card">
            <p className="stat-label">Active Accounts</p>
            <h2>{stats.totalAccounts}</h2>
          </article>
          <article className="stat-card">
            <p className="stat-label">Premium Accounts</p>
            <h2>{stats.premiumAccounts}</h2>
          </article>
        </div>
      </section>

      <div className="grid-two-col">
        <section className="panel register-panel">
          <div className="panel-header">
            <h2>Register New Account</h2>
            <span className="badge premium">Upgrade</span>
          </div>
          <form onSubmit={addAccount}>
            <div className="form-group">
              <label htmlFor="holderName">Account Holder Name</label>
              <input
                id="holderName"
                value={form.holderName}
                onChange={(e) => handleFormChange('holderName', e.target.value)}
                placeholder="John Doe"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="accountNumber">Account Number</label>
              <input
                id="accountNumber"
                value={form.accountNumber}
                onChange={(e) => handleFormChange('accountNumber', e.target.value)}
                placeholder="10 digits"
                maxLength={10}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="initialDeposit">Initial Deposit</label>
              <input
                id="initialDeposit"
                type="number"
                value={form.initialDeposit}
                onChange={(e) => handleFormChange('initialDeposit', e.target.value)}
                placeholder="1000"
                min="0"
                step="0.01"
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="accountType">Account Type</label>
              <select
                id="accountType"
                value={form.accountType}
                onChange={(e) => handleFormChange('accountType', e.target.value)}
              >
                {accountTypes.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="primary-button">
              Create Account
            </button>
          </form>
        </section>

        <section className="panel overview-panel">
          <div className="panel-header">
            <h2>Account Overview</h2>
            <span className="badge">Live</span>
          </div>
          <div className="account-cards">
            {accounts.length === 0 ? (
              <p className="empty">No accounts registered yet. Create one to see it here.</p>
            ) : (
              accounts.map((account) => (
                <article
                  key={account.accountNumber}
                  className={`account-card ${selectedAccountId === account.accountNumber ? 'active' : ''}`}
                  onClick={() => setSelectedAccountId(account.accountNumber)}
                >
                  <div style={{ display: 'grid', gap: 8 }}>
                    <h3>{account.holderName}</h3>
                    <p>{account.accountType}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p>{formatCurrency(account.balance)}</p>
                    <span className="tag">{account.accountNumber}</span>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="panel actions-panel">
        <div className="panel-header">
          <h2>Account Operations</h2>
          <span className="badge info">Secure</span>
        </div>
        <div className="form-group">
          <label htmlFor="selectAccount">Select Account</label>
          <select
            id="selectAccount"
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
          >
            <option value="">-- Choose account --</option>
            {accounts.map((account) => (
              <option key={account.accountNumber} value={account.accountNumber}>
                {account.accountNumber} • {account.accountType}
              </option>
            ))}
          </select>
        </div>
        <div className="split">
          <div className="form-group">
            <label htmlFor="transactionAmount">Amount</label>
            <input
              id="transactionAmount"
              type="number"
              value={transaction.amount}
              onChange={(e) => handleTransactionChange('amount', e.target.value)}
              placeholder="Enter amount"
              min="0"
              step="0.01"
            />
          </div>
          <div className="form-group">
            <label htmlFor="transactionMemo">Memo</label>
            <input
              id="transactionMemo"
              value={transaction.memo}
              onChange={(e) => handleTransactionChange('memo', e.target.value)}
              placeholder="Transaction note"
            />
          </div>
        </div>
        <div className="button-grid">
          <button type="button" onClick={() => runTransaction('deposit')}>
            Deposit
          </button>
          <button type="button" onClick={() => runTransaction('withdraw')}>
            Withdraw
          </button>
          <button type="button" onClick={() => runTransaction('interest')}>
            Apply Interest
          </button>
          <button type="button" onClick={() => selectedAccount && setMessage(selectedAccount && selectedAccount.balance !== undefined ? selectedAccount.balance.toString() : 'Account selected.') }>
            Refresh Details
          </button>
        </div>
        <div className="branch-row">
          <div className="form-group">
            <label htmlFor="branchName">Branch Name</label>
            <input id="branchName" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Mohali" />
          </div>
          <button type="button" className="secondary-button" onClick={updateBranch}>
            Update Branch
          </button>
        </div>
      </section>

      <section className="panel transaction-panel">
        <div className="panel-header">
          <h2>Activity Feed</h2>
          <span className="badge">Realtime</span>
        </div>
        <div className="transaction-list">
          {selectedAccount ? (
            selectedAccount.transactions.length ? (
              selectedAccount.transactions.slice(0, 12).map((transaction, index) => (
                <div key={index} className="transaction-item">
                  <div>
                    <div className="transaction-item__type">{transaction.type}</div>
                    <div className="transaction-item__meta">{transaction.note || 'Premium banking transaction'}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="transaction-item__amount">{formatCurrency(transaction.amount)}</div>
                    <div className="transaction-item__meta">{new Date(transaction.date).toLocaleString()}</div>
                  </div>
                </div>
              ))
            ) : (
              <p className="empty">No transactions found for this account yet.</p>
            )
          ) : (
            <p className="empty">Activity will appear here once accounts are active.</p>
          )}
        </div>
      </section>

      {message && <div className="message-panel">{message}</div>}
    </div>
  );
}

export default App;
