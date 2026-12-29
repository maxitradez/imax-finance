import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { PortfolioWorkspace } from "../PortfolioWorkspace";
import { GoalsWorkspace } from "../GoalsWorkspace";
import { LiabilitiesWorkspace } from "../LiabilitiesWorkspace";
import { PropFirmsWorkspace } from "../PropFirmsWorkspace";
import { ReportsWorkspace } from "../ReportsWorkspace";
import { BudgetsWorkspace } from "../BudgetsWorkspace";
import { PersonalTradingAccountsWorkspace } from "../PersonalTradingAccountsWorkspace";
import { CurrencySettingsWorkspace } from "../CurrencySettingsWorkspace";
import { Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BarChart3, Bell, BriefcaseBusiness, CalendarDays, ChevronDown, CircleDollarSign, FileText, Goal, LayoutDashboard, Landmark, Menu, Plus, ReceiptText, Search, Settings2, ShieldCheck, TrendingUp, Wallet, X, PiggyBank, CreditCard, LogOut } from "lucide-react";
type Tab = "Overview" | "Transactions" | "Portfolio" | "Accounts" | "Personal Trading" | "Goals" | "Liabilities" | "Budgets" | "Reports" | "Prop Firms" | "Currency Settings";
type ChallengeStatus = "planned" | "purchased" | "phase_1" | "phase_2" | "verification" | "funded" | "failed" | "breached" | "refunded" | "expired" | "cancelled";
type AccountRecord = { id: string; name: string; account_type: string; institution: string | null; currency: string; opening_balance: number; is_active: boolean; };
type AssetValueRecord = { id: string; current_value: number; currency: string; is_active: boolean; };
type LiabilityBalanceRecord = { id: string; outstanding_amount: number; currency: string; is_active: boolean; };
type PropChallenge = {
  id: string;
  firm: string;
  challenge: string;
  accountSize: number;
  fee: number;
  status: ChallengeStatus;
  date: string;
};
type Tx = {
  id: string;
  title: string;
  category: string;
  account: string;
  accountId: string;
  relatedAccountId?: string | null;
  relatedAccount?: string;
  date: string;
  amount: number;
  currency: string;
  relatedAmount?: number | null;
  relatedCurrency?: string | null;
  exchangeRate?: number | null;
  type: "income" | "expense" | "transfer";
};
const money = (n: number, currency = "KES") => new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency,
  currencyDisplay: "code",
  maximumFractionDigits: 2
}).format(n);
const navigation = [{
  label: "Overview",
  icon: LayoutDashboard
}, {
  label: "Transactions",
  icon: ArrowLeftRight
}, {
  label: "Portfolio",
  icon: BriefcaseBusiness
}, {
  label: "Accounts",
  icon: Wallet
}, {
  label: "Personal Trading",
  icon: TrendingUp
}, {
  label: "Goals",
  icon: Goal
}, {
  label: "Liabilities",
  icon: CreditCard
}, {
  label: "Budgets",
  icon: PiggyBank
}, {
  label: "Reports",
  icon: BarChart3
}, {
  label: "Prop Firms",
  icon: ShieldCheck
}] as const;
export const MAXIWEALTHDashboard = () => {
  const [active, setActive] = useState<Tab>("Overview");
  const [showAdd, setShowAdd] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [portfolioValues, setPortfolioValues] = useState<AssetValueRecord[]>([]);
  const [liabilityBalances, setLiabilityBalances] = useState<LiabilityBalanceRecord[]>([]);
  const [tradingAdjustments, setTradingAdjustments] = useState<{ account_id: string; adjustment_type: "profit" | "loss"; amount: number }[]>([]);
  const [baseCurrency, setBaseCurrency] = useState("KES");
  const [currencyRates, setCurrencyRates] = useState<{ base_currency: string; foreign_currency: string; rate: number; effective_date: string }[]>([]);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showArchivedAccounts, setShowArchivedAccounts] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountForm, setAccountForm] = useState({ name: "", account_type: "mobile_money", institution: "", currency: "KES", opening_balance: "0" });
  const [challenges, setChallenges] = useState<PropChallenge[]>([]);
  const [challengeForm, setChallengeForm] = useState({
    firm: "",
    challenge: "",
    accountSize: "",
    fee: "",
    status: "purchased" as ChallengeStatus,
    date: "2027-01-01"
  });
  const [search, setSearch] = useState("");
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "Other",
    account: "",
    accountId: "",
    toAccountId: "",
    amount: "",
    destinationAmount: "",
    type: "expense" as Tx["type"],
    date: "2027-01-01"
  });
  useEffect(() => {
    let active = true;
    async function loadRecords() {
      if (!supabase) {
        setDbError("Database connection is not configured.");
        setDbLoading(false);
        return;
      }
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        if (active) {
          setDbError(userError?.message || "Your session could not be verified.");
          setDbLoading(false);
        }
        return;
      }

      const [txResult, challengeResult, accountResult, categoryResult, assetResult, liabilityResult, tradingAdjustmentResult] = await Promise.all([
        supabase.from("transactions").select("id, account_id, related_account_id, category_id, transaction_type, amount, currency, related_amount, related_currency, exchange_rate, transaction_date, description").eq("user_id", user.id).order("transaction_date", { ascending: false }),
        supabase.from("prop_firm_challenges").select("id, firm_name, challenge_name, account_size, fee_amount, status, purchase_date").eq("user_id", user.id).order("purchase_date", { ascending: false }),
        supabase.from("accounts").select("id, name, account_type, institution, currency, opening_balance, is_active").eq("user_id", user.id).order("created_at", { ascending: true }),
        supabase.from("categories").select("id, name").eq("user_id", user.id),
        supabase.from("assets").select("id, current_value, currency, is_active").eq("user_id", user.id),
        supabase.from("liabilities").select("id, outstanding_amount, currency, is_active").eq("user_id", user.id),
        supabase.from("trading_adjustments").select("account_id, adjustment_type, amount").eq("user_id", user.id),
      ]);

      if (!active) return;
      const firstError = txResult.error || challengeResult.error || accountResult.error || categoryResult.error || assetResult.error || liabilityResult.error || tradingAdjustmentResult.error;
      if (firstError) {
        setDbError(firstError.message);
        setDbLoading(false);
        return;
      }

      const loadedAccounts = (accountResult.data || []).map((item: any) => ({ ...item, opening_balance: Number(item.opening_balance) } as AccountRecord));
      setAccounts(loadedAccounts);
      setPortfolioValues((assetResult.data || []).map((item: any) => ({ ...item, current_value: Number(item.current_value) } as AssetValueRecord)));
      setLiabilityBalances((liabilityResult.data || []).map((item: any) => ({ ...item, outstanding_amount: Number(item.outstanding_amount) } as LiabilityBalanceRecord)));
      setTradingAdjustments((tradingAdjustmentResult.data || []).map((item: any) => ({ ...item, amount: Number(item.amount) })));
      const firstActiveAccount = loadedAccounts.find(a => a.is_active && a.account_type !== "trading");
      setForm(current => firstActiveAccount && !loadedAccounts.some(a => a.is_active && a.id === current.accountId) ? { ...current, account: firstActiveAccount.name, accountId: firstActiveAccount.id } : current);
      const accountNames = new Map((accountResult.data || []).map((item: any) => [item.id, item.name]));
      const categories = new Map((categoryResult.data || []).map((item: any) => [item.id, item.name]));
      setTransactions((txResult.data || []).map((item: any) => ({
        id: item.id,
        title: item.description,
        category: categories.get(item.category_id) || "Other",
        account: accountNames.get(item.account_id) || "Account",
        accountId: item.account_id,
        relatedAccountId: item.related_account_id || null,
        relatedAccount: accountNames.get(item.related_account_id) || undefined,
        date: item.transaction_date,
        amount: Number(item.amount),
        currency: item.currency || "KES",
        relatedAmount: item.related_amount == null ? null : Number(item.related_amount),
        relatedCurrency: item.related_currency || null,
        exchangeRate: item.exchange_rate == null ? null : Number(item.exchange_rate),
        type: item.transaction_type === "income" ? "income" : item.transaction_type === "expense" ? "expense" : "transfer",
      })));
      setChallenges((challengeResult.data || []).map((item: any) => ({
        id: item.id,
        firm: item.firm_name,
        challenge: item.challenge_name || "",
        accountSize: Number(item.account_size),
        fee: Number(item.fee_amount),
        status: item.status,
        date: item.purchase_date || "",
      })));
      setDbLoading(false);
    }
    loadRecords();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let live = true;
    async function loadCurrencyPreferences() {
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [pref, rates] = await Promise.all([
        supabase.from("user_preferences").select("base_currency").eq("user_id", user.id).maybeSingle(),
        supabase.from("user_currency_rates").select("base_currency,foreign_currency,rate,effective_date").eq("user_id", user.id).lte("effective_date", new Date().toISOString().slice(0, 10)).order("effective_date", { ascending: false })
      ]);
      if (!live) return;
      if (pref.error || rates.error) {
        setDbError(pref.error?.message || rates.error?.message || "Could not load currency preferences.");
        return;
      }
      setBaseCurrency(pref.data?.base_currency?.trim() || "KES");
      setCurrencyRates((rates.data || []).map((r: any) => ({ ...r, base_currency: r.base_currency.trim(), foreign_currency: r.foreign_currency.trim(), rate: Number(r.rate) })));
    }
    void loadCurrencyPreferences();
    return () => { live = false; };
  }, [active]);

  const totals = useMemo(() => {
    const convert = (amount: number, currency: string) => {
      const code = currency.trim();
      if (code === baseCurrency) return amount;
      const rate = currencyRates.find(r => r.base_currency === baseCurrency && r.foreign_currency === code);
      return rate ? amount * rate.rate : null;
    };
    const sumConverted = (type: "income" | "expense") => {
      let total = 0;
      const missing = new Set<string>();
      transactions.filter(t => t.type === type).forEach(t => {
        const converted = convert(t.amount, t.currency);
        if (converted === null) missing.add(t.currency.trim());
        else total += converted;
      });
      return { total, missing: [...missing] };
    };
    return { income: sumConverted("income"), expenses: sumConverted("expense") };
  }, [transactions, baseCurrency, currencyRates]);
  const filtered = transactions.filter(t => (t.title + " " + t.category + " " + t.account + " " + (t.relatedAccount || "")).toLowerCase().includes(search.toLowerCase()));
  const accountBalance = (account: AccountRecord) => account.opening_balance + transactions.reduce((sum, t) => sum + (t.accountId === account.id ? (t.type === "income" ? t.amount : -t.amount) : t.type === "transfer" && t.relatedAccountId === account.id ? (t.relatedAmount ?? t.amount) : 0), 0) + tradingAdjustments.filter(a => a.account_id === account.id).reduce((sum, a) => sum + (a.adjustment_type === "profit" ? a.amount : -a.amount), 0);
  const netWorthTotals = useMemo(() => {
    const convert = (amount: number, currency: string) => {
      const code = currency.trim();
      if (code === baseCurrency) return amount;
      const rate = currencyRates.find(r => r.base_currency === baseCurrency && r.foreign_currency === code);
      return rate ? amount * rate.rate : null;
    };
    const sumConverted = <T,>(rows: T[], amountOf: (row: T) => number, currencyOf: (row: T) => string) => {
      let total = 0;
      const missing = new Set<string>();
      rows.forEach(row => {
        const amount = amountOf(row), currency = currencyOf(row).trim();
        const converted = convert(amount, currency);
        if (converted === null) missing.add(currency); else total += converted;
      });
      return { total, missing: [...missing] };
    };
    const cash = sumConverted(accounts.filter(a => a.is_active), accountBalance, a => a.currency);
    const investments = sumConverted(portfolioValues.filter(a => a.is_active), a => a.current_value, a => a.currency);
    const liabilities = sumConverted(liabilityBalances.filter(l => l.is_active), l => l.outstanding_amount, l => l.currency);
    const missing = [...new Set([...cash.missing, ...investments.missing, ...liabilities.missing])];
    return { cash: cash.total, investments: investments.total, liabilities: liabilities.total, netWorth: cash.total + investments.total - liabilities.total, missing };
  }, [accounts, transactions, portfolioValues, liabilityBalances, tradingAdjustments, baseCurrency, currencyRates]);
  useEffect(() => {
    if (active !== "Overview" || !supabase) return;
    let live = true;
    async function refreshBalanceModules() {
      const { data: { user }, error } = await supabase!.auth.getUser();
      if (error || !user) return;
      const [assetsResult, liabilitiesResult, tradingAdjustmentResult, accountResult, txResult, categoryResult] = await Promise.all([
        supabase!.from("assets").select("id, current_value, currency, is_active").eq("user_id", user.id),
        supabase!.from("liabilities").select("id, outstanding_amount, currency, is_active").eq("user_id", user.id),
        supabase!.from("trading_adjustments").select("account_id, adjustment_type, amount").eq("user_id", user.id),
        supabase!.from("accounts").select("id, name, account_type, institution, currency, opening_balance, is_active").eq("user_id", user.id).order("created_at", { ascending: true }),
        supabase!.from("transactions").select("id, account_id, related_account_id, category_id, transaction_type, amount, currency, related_amount, related_currency, exchange_rate, transaction_date, description").eq("user_id", user.id).order("transaction_date", { ascending: false }),
        supabase!.from("categories").select("id, name").eq("user_id", user.id),
      ]);
      if (!live) return;
      if (assetsResult.error || liabilitiesResult.error || tradingAdjustmentResult.error || accountResult.error || txResult.error || categoryResult.error) {
        setDbError(assetsResult.error?.message || liabilitiesResult.error?.message || tradingAdjustmentResult.error?.message || accountResult.error?.message || txResult.error?.message || categoryResult.error?.message || "Could not refresh your net worth.");
        return;
      }
      setPortfolioValues((assetsResult.data || []).map((item: any) => ({ ...item, current_value: Number(item.current_value) } as AssetValueRecord)));
      setLiabilityBalances((liabilitiesResult.data || []).map((item: any) => ({ ...item, outstanding_amount: Number(item.outstanding_amount) } as LiabilityBalanceRecord)));
      setTradingAdjustments((tradingAdjustmentResult.data || []).map((item: any) => ({ ...item, amount: Number(item.amount) })));
      const refreshedAccounts = (accountResult.data || []).map((item: any) => ({ ...item, opening_balance: Number(item.opening_balance) } as AccountRecord));
      setAccounts(refreshedAccounts);
      const refreshedNames = new Map((accountResult.data || []).map((item: any) => [item.id, item.name]));
      const refreshedCategories = new Map((categoryResult.data || []).map((item: any) => [item.id, item.name]));
      setTransactions((txResult.data || []).map((item: any) => ({
        id: item.id,
        title: item.description,
        category: refreshedCategories.get(item.category_id) || "Other",
        account: refreshedNames.get(item.account_id) || "Account",
        accountId: item.account_id,
        relatedAccountId: item.related_account_id || null,
        relatedAccount: refreshedNames.get(item.related_account_id) || undefined,
        date: item.transaction_date,
        amount: Number(item.amount),
        currency: item.currency || "KES",
        relatedAmount: item.related_amount == null ? null : Number(item.related_amount),
        relatedCurrency: item.related_currency || null,
        exchangeRate: item.exchange_rate == null ? null : Number(item.exchange_rate),
        type: item.transaction_type === "income" ? "income" : item.transaction_type === "expense" ? "expense" : "transfer",
      })));
    }
    void refreshBalanceModules();
    return () => { live = false; };
  }, [active]);
  const hasLinkedTransactions = (accountId: string) => transactions.some(t => t.accountId === accountId || t.relatedAccountId === accountId);
  const openAddAccount = () => {
    setEditingAccountId(null);
    setAccountForm({ name: "", account_type: "mobile_money", institution: "", currency: "KES", opening_balance: "0" });
    setDbError("");
    setShowAddAccount(true);
  };
  const openEditAccount = (account: AccountRecord) => {
    setEditingAccountId(account.id);
    setAccountForm({ name: account.name, account_type: account.account_type, institution: account.institution || "", currency: account.currency, opening_balance: String(account.opening_balance) });
    setDbError("");
    setShowAddAccount(true);
  };
  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const opening = Number(accountForm.opening_balance);
    if (!accountForm.name.trim() || !Number.isFinite(opening) || opening < 0 || !supabase) return;
    const duplicate = accounts.some(a => a.id !== editingAccountId && a.name.trim().toLowerCase() === accountForm.name.trim().toLowerCase());
    if (duplicate) { setDbError("An account with this name already exists. Choose a different name."); return; }
    setDbError(""); setSuccessMessage(""); setSavingAccount(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw userError || new Error("Please sign in again.");
      const values = { name: accountForm.name.trim(), account_type: accountForm.account_type, institution: accountForm.institution.trim() || null, opening_balance: opening };
      if (editingAccountId) {
        const current = accounts.find(a => a.id === editingAccountId);
        if (!current) throw new Error("This account is no longer available. Refresh and try again.");
        if (hasLinkedTransactions(editingAccountId) && accountForm.currency !== current.currency) throw new Error("Currency cannot be changed after transactions are linked to this account.");
        const saved = await supabase.from("accounts").update({ ...values, currency: current.currency }).eq("user_id", user.id).eq("id", editingAccountId).select("id, name, account_type, institution, currency, opening_balance, is_active").single();
        if (saved.error) throw saved.error;
        const updated = { ...saved.data, opening_balance: Number(saved.data.opening_balance) } as AccountRecord;
        setAccounts(old => old.map(a => a.id === updated.id ? updated : a));
        setTransactions(old => old.map(t => ({ ...t, ...(t.accountId === updated.id ? { account: updated.name } : {}), ...(t.relatedAccountId === updated.id ? { relatedAccount: updated.name } : {}) })));
        setSuccessMessage("Account updated. Its transaction history is unchanged.");
      } else {
        const saved = await supabase.from("accounts").insert({ user_id: user.id, ...values, currency: accountForm.currency }).select("id, name, account_type, institution, currency, opening_balance, is_active").single();
        if (saved.error) throw saved.error;
        setAccounts(old => [...old, { ...saved.data, opening_balance: Number(saved.data.opening_balance) } as AccountRecord]);
        setSuccessMessage("Account added successfully.");
      }
      setAccountForm({ name: "", account_type: "mobile_money", institution: "", currency: "KES", opening_balance: "0" });
      setEditingAccountId(null);
      setShowAddAccount(false);
    } catch (err) { setDbError(err instanceof Error ? err.message : "Could not save this account."); }
    finally { setSavingAccount(false); }
  };
  const toggleAccountArchive = async (account: AccountRecord) => {
    if (!supabase || savingAccount) return;
    setDbError(""); setSuccessMessage(""); setSavingAccount(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw userError || new Error("Please sign in again.");
      const nextActive = !account.is_active;
      const result = await supabase.from("accounts").update({ is_active: nextActive }).eq("user_id", user.id).eq("id", account.id).select("id, is_active").single();
      if (result.error) throw result.error;
      setAccounts(old => old.map(a => a.id === account.id ? { ...a, is_active: result.data.is_active } : a));
      if (!nextActive) {
        const fallback = accounts.find(a => a.is_active && a.id !== account.id);
        setForm(f => ({
          ...f,
          ...(f.accountId === account.id ? { accountId: fallback?.id || "", account: fallback?.name || "" } : {}),
          ...(f.toAccountId === account.id ? { toAccountId: "" } : {}),
        }));
      }
      setSuccessMessage(nextActive ? "Account reactivated. Its history is intact." : "Account archived. Its history is intact.");
    } catch (err) { setDbError(err instanceof Error ? err.message : "Could not update this account."); }
    finally { setSavingAccount(false); }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0 || !supabase) return;
    const sourceAccount = accounts.find(a => a.id === form.accountId && a.is_active);
    const destinationAccount = accounts.find(a => a.id === form.toAccountId && a.is_active);
    if (!sourceAccount) { setDbError("Choose an active source account."); return; }
    if (form.type !== "transfer" && sourceAccount.account_type === "trading") { setDbError("Use Personal Trading to record broker profit and loss. Trading accounts cannot be used for ordinary income or expenses."); return; }
    if (form.type === "transfer" && (!destinationAccount || destinationAccount.id === sourceAccount.id)) { setDbError("Choose a different destination account."); return; }
    const destinationAmount = form.type === "transfer" && destinationAccount?.currency !== sourceAccount.currency ? Number(form.destinationAmount) : amount;
    if (form.type === "transfer" && (!Number.isFinite(destinationAmount) || destinationAmount <= 0)) { setDbError("Enter the amount that will arrive in the destination currency."); return; }
    setDbError("");
    setSuccessMessage("");
    setSavingTransaction(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw userError || new Error("Please sign in again.");

      if (!form.accountId) throw new Error("Create an account in Accounts before recording a transaction.");
      const { data: account, error: accountError } = await supabase.from("accounts").select("id, name").eq("user_id", user.id).eq("id", form.accountId).eq("is_active", true).maybeSingle();
      if (accountError) throw accountError;
      if (!account) throw new Error("The selected account is no longer available. Choose an active account and try again.");

      let categoryId: string | null = null;
      if (form.type !== "transfer") {
        let { data: category, error: categoryError } = await supabase.from("categories").select("id").eq("user_id", user.id).eq("name", form.category).eq("kind", form.type).maybeSingle();
        if (categoryError) throw categoryError;
        if (!category) {
          const created = await supabase.from("categories").insert({ user_id: user.id, name: form.category, kind: form.type }).select("id").single();
          if (created.error) throw created.error;
          category = created.data;
        }
        categoryId = category.id;
      }

      const saved = await supabase.from("transactions").insert({
        user_id: user.id,
        account_id: sourceAccount.id,
        related_account_id: form.type === "transfer" ? destinationAccount!.id : null,
        transfer_group_id: form.type === "transfer" ? crypto.randomUUID() : null,
        category_id: categoryId,
        transaction_type: form.type,
        amount,
        currency: sourceAccount.currency,
        related_amount: form.type === "transfer" ? destinationAmount : null,
        related_currency: form.type === "transfer" ? destinationAccount!.currency : null,
        exchange_rate: form.type === "transfer" ? destinationAmount / amount : null,
        transaction_date: form.date,
        description: form.title.trim(),
      }).select("id").single();
      if (saved.error) throw saved.error;

      setTransactions(old => [{ ...form, account: sourceAccount.name, accountId: sourceAccount.id, relatedAccountId: form.type === "transfer" ? destinationAccount!.id : null, relatedAccount: form.type === "transfer" ? destinationAccount!.name : undefined, id: saved.data.id, amount, currency: sourceAccount.currency, relatedAmount: form.type === "transfer" ? destinationAmount : null, relatedCurrency: form.type === "transfer" ? destinationAccount!.currency : null, exchangeRate: form.type === "transfer" ? destinationAmount / amount : null }, ...old]);
      const defaultAccount = accounts.find(a => a.is_active && a.account_type !== "trading");
      setForm({ title: "", category: "Other", account: defaultAccount?.name || "", accountId: defaultAccount?.id || "", toAccountId: "", amount: "", destinationAmount: "", type: "expense", date: "2027-01-01" });
      setShowAdd(false);
      setActive("Transactions");
      setSuccessMessage("Transaction saved successfully.");
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Could not save this transaction.");
    } finally {
      setSavingTransaction(false);
    }
  };
  const submitChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    const accountSize = Number(challengeForm.accountSize), fee = Number(challengeForm.fee);
    if (!challengeForm.firm.trim() || !Number.isFinite(accountSize) || accountSize <= 0 || !Number.isFinite(fee) || fee < 0 || !supabase) return;
    setDbError("");
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw userError || new Error("Please sign in again.");
      const saved = await supabase.from("prop_firm_challenges").insert({
        user_id: user.id,
        firm_name: challengeForm.firm.trim(),
        challenge_name: challengeForm.challenge.trim() || null,
        challenge_type: "evaluation",
        account_size: accountSize,
        fee_amount: fee,
        currency: "USD",
        status: challengeForm.status,
        purchase_date: challengeForm.date || null,
      }).select("id").single();
      if (saved.error) throw saved.error;
      setChallenges(old => [{
        id: saved.data.id,
        firm: challengeForm.firm.trim(),
        challenge: challengeForm.challenge.trim(),
        accountSize,
        fee,
        status: challengeForm.status,
        date: challengeForm.date
      }, ...old]);
      setChallengeForm({ firm: "", challenge: "", accountSize: "", fee: "", status: "purchased", date: "2027-01-01" });
    } catch (err) {
      setDbError(err instanceof Error ? err.message : "Could not save this challenge.");
    }
  };
  const selectTab = (t: Tab) => {
    setActive(t);
    setMobileNav(false);
  };
  return <div className="min-h-screen bg-[#080d16] text-slate-100 flex">
  <aside className={`fixed z-40 inset-y-0 left-0 w-[250px] border-r border-white/[0.07] bg-[#0b1220] flex flex-col transition-transform lg:translate-x-0 lg:static ${mobileNav ? "translate-x-0" : "-translate-x-full"}`}>
   <div className="h-[82px] px-6 flex items-center gap-3 border-b border-white/[0.07]"><div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 to-amber-600 flex items-center justify-center text-[#17120a]"><CircleDollarSign size={23} /></div><div><div className="font-bold tracking-[0.12em] text-[14px]">iMAX <span className="text-amber-400">FINANCE</span></div><div className="text-[9px] text-slate-500 tracking-[0.12em] mt-1">EVERY SHILLING. EVERY ASSET. EVERY MOVE.</div></div><button className="ml-auto lg:hidden text-slate-400" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
   <div className="px-4 pt-7"><div className="px-3 text-[10px] font-semibold text-slate-500 tracking-[0.18em] mb-3">WORKSPACE</div><nav className="space-y-1">{navigation.map(({
            label,
            icon: Icon
          }) => <button key={label} onClick={() => selectTab(label)} className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition ${active === label ? "bg-amber-400/[0.11] text-amber-300 border border-amber-400/15" : "text-slate-400 hover:bg-white/[0.04] hover:text-white"}`}><Icon size={18} /><span>{label}</span>{label === "Transactions" && <span className="ml-auto text-[10px] bg-white/[0.07] px-2 py-0.5 rounded-full">{transactions.length}</span>}</button>)}</nav></div>
   <div className="mt-auto p-4"><div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.06] p-4"><div className="flex items-center gap-2 text-amber-300 text-xs font-semibold"><ShieldCheck size={15} /> PRIVATE BY DESIGN</div><p className="text-xs leading-5 text-slate-400 mt-2">Your financial records are designed to stay private and accessible only to your account.</p></div><button onClick={() => selectTab("Currency Settings")} className="w-full flex items-center gap-3 px-3 py-3 mt-3 text-sm text-slate-500 hover:text-slate-200"><Settings2 size={17} /> Settings</button><button onClick={async () => { const { error } = await supabase!.auth.signOut(); if (error) setDbError(error.message); }} className="w-full flex items-center gap-3 px-3 py-3 mt-1 text-sm text-slate-400 hover:text-rose-300"><LogOut size={17} /> Sign out</button><div className="border-t border-white/[0.07] pt-4 mt-1 flex items-center gap-3 px-2"><div className="w-9 h-9 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-amber-300">MW</div><div><div className="text-xs font-semibold">My Wealth Space</div><div className="text-[10px] text-slate-500 mt-1">Personal account</div></div><ChevronDown size={15} className="ml-auto text-slate-500" /></div></div>
  </aside>
  {mobileNav && <button aria-label="Close menu overlay" onClick={() => setMobileNav(false)} className="fixed inset-0 z-30 bg-black/60 lg:hidden" />}
  <main className="min-w-0 flex-1">
   <header className="h-[82px] px-4 sm:px-7 lg:px-10 border-b border-white/[0.07] flex items-center justify-between sticky top-0 z-20 bg-[#080d16]/95 backdrop-blur-xl"><div className="flex items-center gap-3"><button className="lg:hidden text-slate-400" onClick={() => setMobileNav(true)}><Menu size={21} /></button><div><div className="text-xs text-slate-500">Personal finance / <span className="text-slate-300">{active}</span></div><h1 className="text-lg sm:text-xl font-semibold mt-1">{active === "Overview" ? "Financial overview" : active}</h1></div></div><div className="flex items-center gap-2 sm:gap-4"><div className="hidden sm:flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-xs text-slate-400"><CalendarDays size={14} /> 2027 financial year <ChevronDown size={13} /></div><button className="w-9 h-9 rounded-xl border border-white/[0.08] flex items-center justify-center text-slate-400" aria-label="Notifications"><Bell size={17} /></button><button onClick={() => setShowAdd(true)} className="flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#17130b] px-3 sm:px-4 py-2.5 text-xs font-bold"><Plus size={16} /><span className="hidden sm:inline">Add transaction</span><span className="sm:hidden">Add</span></button></div></header>
   <div className="max-w-[1500px] mx-auto px-4 sm:px-7 lg:px-10 py-7 sm:py-9 pb-10">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7"><div><div className="text-xs uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Your money, made visible</div><h2 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-2">Know where you stand.</h2><p className="text-sm text-slate-500 mt-2">A clear picture of every shilling, every asset and every move.</p></div><div className="text-xs text-slate-500 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-amber-400" /> Tracking from 01 Jan 2027</div></div>
    <div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.045] px-4 py-3 flex gap-3 items-start mb-6"><ShieldCheck size={17} className="text-emerald-300 mt-0.5 shrink-0" /><div className="text-xs leading-5 text-slate-400"><span className="text-emerald-200 font-semibold">Secure account connected · </span>Transactions and prop challenge records are saved to your private account. Other financial modules are still being connected.</div></div>
    {dbError && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 mb-5 text-xs text-rose-200">{dbError}</div>}
    {successMessage && <div role="status" aria-live="polite" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-4 py-3 mb-5 text-xs text-emerald-200"><span className="font-semibold">Success · </span>{successMessage}</div>}
    {dbLoading && <div className="text-xs text-slate-500 mb-4">Loading your saved financial records…</div>}
    {active === "Overview" && <>
     <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">{[{
              title: "Total net worth",
              value: money(netWorthTotals.netWorth, baseCurrency),
              sub: `Converted net worth · ${baseCurrency}${netWorthTotals.missing.length ? ` · Missing rates: ${netWorthTotals.missing.join(", ")}` : ""}`,
              icon: Wallet,
              accent: "text-amber-300"
            }, {
              title: "Total income",
              value: money(totals.income.total, baseCurrency),
              sub: totals.income.missing.length ? `Converted to ${baseCurrency} · Missing rates: ${totals.income.missing.join(", ")}` : `Converted to ${baseCurrency}`,
              icon: ArrowDownLeft,
              accent: "text-emerald-300"
            }, {
              title: "Total expenses",
              value: money(totals.expenses.total, baseCurrency),
              sub: totals.expenses.missing.length ? `Converted to ${baseCurrency} · Missing rates: ${totals.expenses.missing.join(", ")}` : `Converted to ${baseCurrency}`,
              icon: ArrowUpRight,
              accent: "text-rose-300"
            }, {
              title: "Investment value",
              value: money(netWorthTotals.investments, baseCurrency),
              sub: `Active portfolio assets · ${baseCurrency}`,
              icon: TrendingUp,
              accent: "text-sky-300"
            }].map(m => <div key={m.title} className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 hover:border-white/[0.12] transition"><div className="flex items-center justify-between"><span className="text-xs text-slate-400">{m.title}</span><div className={`w-9 h-9 rounded-xl bg-white/[0.045] flex items-center justify-center ${m.accent}`}><m.icon size={18} /></div></div><div className="text-2xl font-semibold tracking-tight mt-4 tabular-nums">{m.value}</div><div className="text-[11px] text-slate-500 mt-2">{m.sub}</div></div>)}</div>
     <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-4 mt-4">
      <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-sm">Cash flow overview</h3><p className="text-xs text-slate-500 mt-1">Income and spending activity</p></div><span className="text-[10px] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-slate-400">2027 · YTD</span></div><div className="h-[210px] flex flex-col items-center justify-center text-center"><div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center text-slate-500"><BarChart3 size={22} /></div><p className="text-sm text-slate-300 mt-3">Your financial story starts here</p><p className="text-xs text-slate-500 mt-1 max-w-[280px]">Add income and expenses to build your cash flow history and monthly comparisons.</p><button onClick={() => setShowAdd(true)} className="text-xs text-amber-300 hover:text-amber-200 mt-4 font-semibold">Record your first transaction →</button></div><div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4"><div><div className="text-[10px] text-slate-500">Income recorded · {baseCurrency}</div><div className="text-sm font-semibold text-emerald-300 mt-1">{money(totals.income.total, baseCurrency)}</div>{totals.income.missing.length > 0 && <div className="text-[10px] text-amber-300 mt-1">Missing rates: {totals.income.missing.join(", ")}</div>}</div><div><div className="text-[10px] text-slate-500">Expenses recorded · {baseCurrency}</div><div className="text-sm font-semibold text-rose-300 mt-1">{money(totals.expenses.total, baseCurrency)}</div>{totals.expenses.missing.length > 0 && <div className="text-[10px] text-amber-300 mt-1">Missing rates: {totals.expenses.missing.join(", ")}</div>}</div></div></section>
      <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-sm">Financial allocation</h3><p className="text-xs text-slate-500 mt-1">Where your money is held</p></div><PiggyBank size={18} className="text-amber-300" /></div>{accounts.length === 0 ? <div className="h-[210px] flex flex-col items-center justify-center text-center"><div className="w-12 h-12 rounded-2xl bg-white/[0.04] flex items-center justify-center text-slate-500"><Landmark size={22} /></div><p className="text-sm text-slate-300 mt-3">No accounts added yet</p><p className="text-xs text-slate-500 mt-1 max-w-[250px]">Add cash, M-Pesa, bank, savings and investment accounts to see your allocation.</p><button onClick={() => setActive("Accounts")} className="text-xs text-amber-300 hover:text-amber-200 mt-4 font-semibold">Set up accounts →</button></div> : <div className="mt-5 space-y-3">{accounts.filter(a => a.is_active).slice(0,4).map(a => <div key={a.id} className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-400 truncate">{a.name}</span><span className="font-semibold tabular-nums">{new Intl.NumberFormat("en-KE", { style: "currency", currency: a.currency, currencyDisplay: "code", maximumFractionDigits: 2 }).format(accountBalance(a))}</span></div>)}<button onClick={() => setActive("Accounts")} className="text-xs text-amber-300 font-semibold pt-2">Manage accounts →</button></div>}</section>
     </div>
     <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6 mt-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold text-sm">Recent transactions</h3><p className="text-xs text-slate-500 mt-1">Your latest financial movements</p></div><button onClick={() => setActive("Transactions")} className="text-xs text-amber-300">View all →</button></div>{transactions.length === 0 ? <div className="py-9 text-center"><ReceiptText size={22} className="mx-auto text-slate-600" /><p className="text-sm text-slate-300 mt-3">Nothing recorded yet</p><p className="text-xs text-slate-500 mt-1">Your transactions will appear here once you start tracking.</p></div> : <div className="mt-4 space-y-2">{transactions.slice(0, 5).map(t => <TransactionRow key={t.id} tx={t} />)}</div>}</section>
    </>}
    {active === "Transactions" && <section className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5 sm:p-6"><div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><h3 className="font-semibold">Transaction ledger</h3><p className="text-xs text-slate-500 mt-1">A chronological record of money moving in, out and between accounts.</p></div><button onClick={() => setShowAdd(true)} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add transaction</button></div><div className="relative mt-5 max-w-sm"><Search size={15} className="absolute left-3 top-3 text-slate-500" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search transactions..." className="w-full bg-[#080d16] border border-white/[0.08] rounded-xl pl-9 pr-3 py-2.5 text-xs outline-none focus:border-amber-400/50" /></div><div className="mt-5">{filtered.length ? filtered.map(t => <TransactionRow key={t.id} tx={t} />) : <div className="py-14 text-center text-xs text-slate-500">No matching transactions. Start by recording your first movement.</div>}</div></section>}
    {active === "Accounts" && <section className="space-y-5"><div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[0.16em] text-amber-400/80 font-semibold">Money locations</div><h2 className="text-2xl font-semibold mt-2">Your accounts</h2><p className="text-sm text-slate-500 mt-2">Keep track of where your money is held. Balances use opening balances plus recorded income and expenses.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setShowArchivedAccounts(v => !v)} className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${showArchivedAccounts ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.1] text-slate-300"}`}>{showArchivedAccounts ? "← Active accounts" : `Archived (${accounts.filter(a => a.account_type !== "trading" && !a.is_active).length})`}</button>{!showArchivedAccounts && <button onClick={openAddAccount} className="bg-amber-400 text-[#17130b] rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2"><Plus size={15} /> Add account</button>}</div></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Accounts</div><div className="text-2xl font-semibold mt-2">{accounts.filter(a => a.account_type !== "trading" && a.is_active).length}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">KES opening balances</div><div className="text-2xl font-semibold mt-2 tabular-nums">{money(accounts.filter(a => a.is_active && a.currency === "KES").reduce((s,a) => s + a.opening_balance, 0))}</div></div><div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-5"><div className="text-xs text-slate-500">Active accounts</div><div className="text-2xl font-semibold mt-2">{accounts.filter(a => a.account_type !== "trading" && a.is_active).length}</div></div></div>{(showArchivedAccounts ? accounts.filter(a => a.account_type !== "trading" && !a.is_active) : accounts.filter(a => a.account_type !== "trading" && a.is_active)).length === 0 ? <div className="rounded-2xl border border-white/[0.07] bg-[#0d1523] p-10 text-center"><Landmark size={25} className="mx-auto text-slate-500" /><p className="text-sm text-slate-300 mt-3">{showArchivedAccounts ? "No archived accounts" : "No active accounts"}</p><p className="text-xs text-slate-500 mt-1">{showArchivedAccounts ? "Accounts you archive will appear here." : "Add cash, M-Pesa, bank or savings accounts to get started."}</p>{!showArchivedAccounts && <button onClick={openAddAccount} className="mt-4 text-xs font-semibold text-amber-300">Create your first account →</button>}</div> : <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{(showArchivedAccounts ? accounts.filter(a => a.account_type !== "trading" && !a.is_active) : accounts.filter(a => a.account_type !== "trading" && a.is_active)).map(a => <article key={a.id} className={`rounded-2xl border bg-[#0d1523] p-5 ${a.is_active ? "border-white/[0.07]" : "border-white/[0.04] opacity-75"}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-sm font-semibold truncate">{a.name}</div><div className="text-[10px] text-slate-500 mt-1 capitalize">{a.account_type.replace(/_/g," ")}{a.institution ? " · " + a.institution : ""}</div></div><span className={`rounded-full px-2.5 py-1 text-[9px] ${a.is_active ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-500/15 text-slate-400"}`}>{a.is_active ? "Active" : "Archived"}</span></div><div className="text-xl font-semibold tracking-tight tabular-nums mt-6">{new Intl.NumberFormat("en-KE", { style: "currency", currency: a.currency, maximumFractionDigits: 2 }).format(accountBalance(a))}</div><div className="text-[10px] text-slate-500 mt-2">Opening balance: {new Intl.NumberFormat("en-KE", { style: "currency", currency: a.currency, maximumFractionDigits: 2 }).format(a.opening_balance)}</div><div className="flex gap-2 mt-5 pt-4 border-t border-white/[0.06]"><button type="button" onClick={() => openEditAccount(a)} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] font-semibold text-slate-300 hover:text-white">Edit details</button><button type="button" disabled={savingAccount} onClick={() => toggleAccountArchive(a)} className="flex-1 rounded-lg border border-white/[0.1] px-3 py-2.5 text-[11px] font-semibold text-slate-300 disabled:opacity-50">{a.is_active ? "Archive" : "Reactivate"}</button></div></article>)}</div>}<div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.045] px-4 py-3 text-[11px] leading-5 text-slate-400"><span className="text-amber-200 font-semibold">Balance note · </span>Transfers reduce the source account and increase the destination account. They are excluded from income and expenses. Foreign-currency balances are displayed separately and are not converted to KES.</div></section>}
    {active === "Personal Trading" && <PersonalTradingAccountsWorkspace />}
    {active === "Currency Settings" && <CurrencySettingsWorkspace />}
    {active === "Prop Firms" && <PropFirmsWorkspace />}
    {active === "Portfolio" && <PortfolioWorkspace />}
    {active === "Goals" && <GoalsWorkspace />}
    {active === "Liabilities" && <LiabilitiesWorkspace />}
    {active === "Budgets" && <BudgetsWorkspace transactions={transactions} />}
    {active === "Reports" && <ReportsWorkspace transactions={transactions} />}
   </div>
  </main>

  {showAddAccount && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={e => { if (e.target === e.currentTarget && !savingAccount) setShowAddAccount(false); }}><form onSubmit={saveAccount} className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#101a2a] shadow-2xl p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-lg">{editingAccountId ? "Edit account" : "Add account"}</h3><p className="text-xs text-slate-500 mt-1">{editingAccountId ? "Update account details without changing its transaction history" : "Set up a place where you hold money"}</p></div><button type="button" onClick={() => { if (!savingAccount) { setShowAddAccount(false); setEditingAccountId(null); } }} className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center text-slate-400"><X size={17} /></button></div><label className="block text-xs text-slate-400 mt-5">Account name<input required maxLength={80} value={accountForm.name} onChange={e => setAccountForm(f => ({...f,name:e.target.value}))} placeholder="e.g. Personal M-Pesa" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100" /></label><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Account type<select value={accountForm.account_type} onChange={e => setAccountForm(f => ({...f,account_type:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100"><option value="cash">Cash</option><option value="mobile_money">Mobile money</option><option value="bank">Bank</option><option value="savings">Savings</option><option value="investment">Investment</option><option value="other">Other</option></select></label><label className="text-xs text-slate-400">Currency<select disabled={!!editingAccountId && hasLinkedTransactions(editingAccountId)} value={accountForm.currency} onChange={e => setAccountForm(f => ({...f,currency:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100 disabled:opacity-50"><option value="KES">KES</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option></select>{editingAccountId && hasLinkedTransactions(editingAccountId) && <span className="block text-[10px] text-slate-500 mt-1">Currency is locked because this account has transaction history.</span>}</label></div><label className="block text-xs text-slate-400 mt-4">Institution / provider<input maxLength={100} value={accountForm.institution} onChange={e => setAccountForm(f => ({...f,institution:e.target.value}))} placeholder="e.g. Safaricom, bank name (optional)" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100" /></label><label className="block text-xs text-slate-400 mt-4">Opening balance ({accountForm.currency})<input required min="0" step="0.01" type="number" value={accountForm.opening_balance} onChange={e => setAccountForm(f => ({...f,opening_balance:e.target.value}))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100" /><span className="block text-[10px] text-slate-500 mt-1">This is the starting balance before recorded transactions. Editing it recalculates the displayed balance but does not alter transaction history.</span></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => { setShowAddAccount(false); setEditingAccountId(null); }} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs text-slate-300">Cancel</button><button type="submit" disabled={savingAccount} className="flex-1 rounded-xl bg-amber-400 disabled:opacity-60 py-3 text-xs font-bold text-[#17130b]">{savingAccount ? "Saving…" : editingAccountId ? "Save changes" : "Save account"}</button></div></form></div>}
  {showAdd && <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onMouseDown={e => {
      if (e.target === e.currentTarget) setShowAdd(false);
    }}><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101a2a] shadow-2xl p-5 sm:p-6"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-lg">Add transaction</h3><p className="text-xs text-slate-500 mt-1">Record a financial movement</p></div><button type="button" onClick={() => setShowAdd(false)} className="w-8 h-8 rounded-lg bg-white/[0.05] flex items-center justify-center text-slate-400"><X size={17} /></button></div><div className="grid grid-cols-3 gap-2 mt-5">{(["expense", "income", "transfer"] as const).map(type => <button type="button" key={type} onClick={() => setForm(f => ({
            ...f,
            type
          }))} className={`rounded-xl py-2.5 text-xs capitalize border ${form.type === type ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/[0.08] text-slate-400"}`}>{type}</button>)}</div><label className="block text-xs text-slate-400 mt-4">Description<input required value={form.title} onChange={e => setForm(f => ({
            ...f,
            title: e.target.value
          }))} placeholder="e.g. Freelance payment, groceries" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><label className="block text-xs text-slate-400 mt-4">Amount ({accounts.find(a => a.id === form.accountId)?.currency || "KES"})<input required min="0.01" step="0.01" type="number" value={form.amount} onChange={e => setForm(f => ({
            ...f,
            amount: e.target.value
          }))} placeholder="0.00" className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 outline-none focus:border-amber-400/50" /></label><div className="grid grid-cols-2 gap-3 mt-4"><label className="text-xs text-slate-400">Category<select value={form.category} onChange={e => setForm(f => ({
              ...f,
              category: e.target.value
            }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100"><option>Other</option><option>Salary / wages</option><option>Business income</option><option>Trading</option><option>Food</option><option>Transport</option><option>Housing</option><option>Utilities</option><option>Shopping</option><option>Health</option><option>Education</option><option>Transfer</option></select></label><label className="text-xs text-slate-400">Account<select value={form.accountId} onChange={e => {
              const selected = accounts.find(a => a.id === e.target.value);
              setForm(f => ({ ...f, accountId: e.target.value, account: selected?.name || "" }));
            }} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100">{accounts.filter(a => a.is_active && (form.type === "transfer" || a.account_type !== "trading")).length ? accounts.filter(a => a.is_active && (form.type === "transfer" || a.account_type !== "trading")).map(a => <option key={a.id} value={a.id}>{a.name}</option>) : <option value="" disabled>No eligible active accounts — create one in Accounts first</option>}</select></label></div>{form.type === "transfer" && <label className="block text-xs text-slate-400 mt-4">Destination account<select required value={form.toAccountId} onChange={e => setForm(f => ({ ...f, toAccountId: e.target.value, destinationAmount: "" }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100"><option value="">Select destination</option>{accounts.filter(a => a.is_active && a.id !== form.accountId).map(a => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}</select><span className="block text-[10px] text-slate-500 mt-1">For different currencies, enter the amount that will arrive below. Both account balances will use their own currency.</span></label>}<label className="block text-xs text-slate-400 mt-4">Amount received ({accounts.find(a => a.id === form.toAccountId)?.currency || "destination currency"})<input required type="number" min="0.01" step="0.01" disabled={form.type !== "transfer" || !form.toAccountId || accounts.find(a => a.id === form.toAccountId)?.currency === accounts.find(a => a.id === form.accountId)?.currency} value={form.destinationAmount} onChange={e => setForm(f => ({...f,destinationAmount:e.target.value}))} placeholder={form.type === "transfer" && accounts.find(a => a.id === form.toAccountId)?.currency === accounts.find(a => a.id === form.accountId)?.currency ? "Same currency — matches amount sent" : "Enter destination amount"} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-sm text-slate-100 disabled:opacity-50" /></label><label className="block text-xs text-slate-400 mt-4">Date<input required type="date" value={form.date} onChange={e => setForm(f => ({
            ...f,
            date: e.target.value
          }))} className="mt-2 w-full rounded-xl bg-[#080d16] border border-white/[0.08] px-3 py-3 text-xs text-slate-100" /></label><div className="flex gap-3 mt-6"><button type="button" onClick={() => setShowAdd(false)} className="flex-1 rounded-xl border border-white/[0.1] py-3 text-xs text-slate-300">Cancel</button><button type="submit" disabled={savingTransaction || !accounts.some(a => a.is_active)} className="flex-1 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 disabled:cursor-not-allowed py-3 text-xs font-bold text-[#17130b]">{savingTransaction ? "Saving…" : "Save transaction"}</button></div><p className="text-[10px] text-slate-600 mt-3 text-center">Saved to your private iMax Finance account.</p></form></div>}
 </div>;
};
function TransactionRow({
  tx
}: {
  tx: Tx;
}) {
  const income = tx.type === "income",
    transfer = tx.type === "transfer";
  return <div className="flex items-center gap-3 py-3 border-b border-white/[0.05] last:border-0"><div className={`w-9 h-9 rounded-xl flex items-center justify-center ${income ? "bg-emerald-400/10 text-emerald-300" : transfer ? "bg-sky-400/10 text-sky-300" : "bg-rose-400/10 text-rose-300"}`}>{income ? <ArrowDownLeft size={16} /> : transfer ? <ArrowLeftRight size={16} /> : <ArrowUpRight size={16} />}</div><div className="min-w-0 flex-1"><div className="text-xs font-medium truncate">{tx.title}</div><div className="text-[10px] text-slate-500 mt-1">{transfer ? `Transfer · ${tx.account} → ${tx.relatedAccount || "destination"} · ${tx.date}${tx.relatedAmount != null && tx.relatedCurrency && tx.relatedCurrency !== tx.currency ? ` · Received ${new Intl.NumberFormat("en-KE", { style: "currency", currency: tx.relatedCurrency, currencyDisplay: "code", maximumFractionDigits: 2 }).format(tx.relatedAmount)}` : ""}` : `${tx.category} · ${tx.account} · ${tx.date}`}</div></div><div className={`text-xs font-semibold tabular-nums ${income ? "text-emerald-300" : transfer ? "text-sky-300" : "text-slate-200"}`}>{income ? "+" : transfer ? "↔ " : "−"}{new Intl.NumberFormat("en-KE", { style: "currency", currency: tx.currency || "KES", currencyDisplay: "code", maximumFractionDigits: 2 }).format(tx.amount)}</div></div>;
}