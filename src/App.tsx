import React, { useState, useEffect, useRef } from 'react';
import { Sidebar, NavTab } from './components/Sidebar';
import { Header } from './components/Header';
import { StatCards } from './components/StatCards';
import { MunshiHero } from './components/MunshiHero';
import { ActionPreviewCard } from './components/ActionPreviewCard';
import { RecentTransactionsCard } from './components/RecentTransactionsCard';
import { LowStockCard } from './components/LowStockCard';
import { BusinessOverview } from './components/BusinessOverview';
import { QuickToolsBar } from './components/QuickToolsBar';
import { SalesView } from './components/views/SalesView';
import { KhataView } from './components/views/KhataView';
import { StockView } from './components/views/StockView';
import { SettingsView } from './components/views/SettingsView';
import { EditActionModal } from './components/modals/EditActionModal';
import { AddStockModal } from './components/modals/AddStockModal';
import { RecordPaymentModal } from './components/modals/RecordPaymentModal';
import { NotificationsModal } from './components/modals/NotificationsModal';
import { SmartReorderModal } from './components/modals/SmartReorderModal';
import { StoreAccess } from './components/StoreAccess';

import {
  INITIAL_PRODUCTS,
  INITIAL_CUSTOMERS,
  INITIAL_SALES,
  INITIAL_KHATA_ENTRIES
} from './data/initialData';
import {
  Product,
  Customer,
  Sale,
  KhataEntry,
  InterpretedAction,
  AppNotification,
  ExecutionEvent,
  ClarificationOption
} from './types';
import { BusinessService } from './services/businessService';
import { AiMunshiService } from './services/aiMunshiService';
import { FirestoreService, isLowStockProduct, CloudSyncStatus } from './services/firestoreService';
import { signInWithStoreCustomToken, onAuthStateChanged, auth } from './services/firebase';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';
import { useLiveMunshi } from './hooks/useLiveMunshi';

interface SavedStoreSession {
  token: string;
  storeId: string;
  storeName: string;
}

const STORE_SESSION_KEY = 'munshi.store.session.v1';

function loadSavedSession(): SavedStoreSession | null {
  try {
    const raw = localStorage.getItem(STORE_SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<SavedStoreSession>;
    return typeof value.token === 'string' && typeof value.storeId === 'string' && typeof value.storeName === 'string'
      ? value as SavedStoreSession
      : null;
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const [savedSession] = useState<SavedStoreSession | null>(loadSavedSession);
  // Navigation & Language
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [language, setLanguage] = useState<'en' | 'ur'>('en');
  const [storeName, setStoreName] = useState(savedSession?.storeName || 'Al-Rehman General Store');
  const [storeToken, setStoreToken] = useState<string>(savedSession?.token || '');
  const [activeStoreId, setActiveStoreId] = useState(savedSession?.storeId || 'store-al-rehman');
  const [hasStoreSession, setHasStoreSession] = useState(Boolean(savedSession));

  // Business State (hydrated from persistent server DB /api/state)
  const isDemoSession = !savedSession || savedSession.storeId === 'store-al-rehman';
  const [products, setProducts] = useState<Product[]>(isDemoSession ? INITIAL_PRODUCTS : []);
  const [customers, setCustomers] = useState<Customer[]>(isDemoSession ? INITIAL_CUSTOMERS : []);
  const [sales, setSales] = useState<Sale[]>(isDemoSession ? INITIAL_SALES : []);
  const [khataEntries, setKhataEntries] = useState<KhataEntry[]>(isDemoSession ? INITIAL_KHATA_ENTRIES : []);
  const [todaySalesAmount, setTodaySalesAmount] = useState<number>(isDemoSession ? 24850 : 0);
  const [totalUdhaarAmount, setTotalUdhaarAmount] = useState<number>(isDemoSession ? 68500 : 0);

  // Real-time activity events for the active command
  const [activityEvents, setActivityEvents] = useState<ExecutionEvent[]>([]);
  const activeActionIdRef = useRef<string>('');

  const BASELINE_TODAY_SALES = 24850;
  const INITIAL_SALE_IDS = useRef(new Set(INITIAL_SALES.map(s => s.id))).current;

  const computeTodaySalesFromList = (salesList: Sale[]): number => {
    const todayD = new Date().toDateString();
    const additionalToday = salesList
      .filter(s => {
        if (INITIAL_SALE_IDS.has(s.id)) return false;
        if (typeof s.createdAt === 'string' && s.createdAt.startsWith('Today')) return true;
        const ts = Date.parse(s.createdAt);
        if (Number.isNaN(ts)) return false;
        return new Date(ts).toDateString() === todayD;
      })
      .reduce((sum, s) => sum + (s.totalAmount || 0), 0);
    return BASELINE_TODAY_SALES + additionalToday;
  };

  const [firebaseAuthed, setFirebaseAuthed] = useState<boolean>(() => Boolean(auth.currentUser));

  // Listen to Firebase Auth state
  useEffect(() => {
    return onAuthStateChanged(auth, user => {
      setFirebaseAuthed(Boolean(user));
    });
  }, []);

  // Hydrate from server-side persistent database on mount
  useEffect(() => {
    if (!storeToken) return;
    let cancelled = false;

    // Exchange verified backend session token for a Firebase Custom Token when Admin SDK is configured
    fetch('/api/auth/firebase-token', {
      method: 'POST',
      headers: { 'x-store-token': storeToken }
    })
      .then(res => (res.ok ? res.json() : null))
      .then(payload => {
        if (!cancelled && payload?.ok && payload.firebaseCustomToken) {
          return signInWithStoreCustomToken(payload.firebaseCustomToken);
        }
      })
      .then(userCred => {
        if (!cancelled && userCred?.user) {
          setFirebaseAuthed(true);
        }
      })
      .catch(() => {
        // Admin SDK not configured or offline; cloudSyncStatus reflects actual Firestore state
      });

    fetch('/api/state', {
      headers: { 'x-store-token': storeToken }
    })
      .then(res => {
        if (res.status === 401) {
          localStorage.removeItem(STORE_SESSION_KEY);
          setHasStoreSession(false);
          setStoreToken('');
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then(payload => {
        if (cancelled || !payload?.ok || !payload.state) return;
        const s = payload.state;
        setStoreName(s.storeName);
        setProducts(s.products);
        setCustomers(s.customers);
        setSales(s.sales);
        setKhataEntries(s.khataEntries);
        setTodaySalesAmount(computeTodaySalesFromList(s.sales || []));
        setTotalUdhaarAmount(s.totalUdhaarAmount);
      })
      .catch(() => {
        // Fallback to initial seed if server endpoint is unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [storeToken]);

  // Synchronize with Cloud Firestore in real-time
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>(() => FirestoreService.getSyncStatus());

  useEffect(() => {
    if (!storeToken) return;
    return FirestoreService.subscribeSyncStatus(setCloudSyncStatus);
  }, []);

  useEffect(() => {
    if (!storeToken) return;
    // Attempt deterministic store initialization/seeding if empty
    if (activeStoreId === 'store-al-rehman') {
      FirestoreService.initializeStore(activeStoreId, storeName).catch(() => {});
    }

    // Subscribe to Firestore collections
    const unsubProducts = FirestoreService.subscribeProducts(activeStoreId, cloudProducts => {
      if (cloudProducts && cloudProducts.length > 0) {
        setProducts(cloudProducts);
      }
    });

    const unsubCustomers = FirestoreService.subscribeCustomers(activeStoreId, cloudCustomers => {
      if (cloudCustomers && cloudCustomers.length > 0) {
        setCustomers(cloudCustomers);
        const totalU = cloudCustomers.reduce((sum, c) => sum + (c.totalUdhaar || 0), 0);
        setTotalUdhaarAmount(totalU);
      }
    });

    const unsubSales = FirestoreService.subscribeSales(activeStoreId, cloudSales => {
      if (cloudSales && cloudSales.length > 0) {
        setSales(cloudSales);
        setTodaySalesAmount(computeTodaySalesFromList(cloudSales));
      }
    });

    const unsubKhata = FirestoreService.subscribeKhata(activeStoreId, cloudKhata => {
      if (cloudKhata && cloudKhata.length > 0) {
        setKhataEntries(cloudKhata);
      }
    });

    const unsubActivity = FirestoreService.subscribeActivity(activeStoreId, cloudActivity => {
      if (cloudActivity && cloudActivity.length > 0) {
        setActivityEvents(prev => mergeExecutionEvents(prev, cloudActivity));
      }
    });

    return () => {
      unsubProducts();
      unsubCustomers();
      unsubSales();
      unsubKhata();
      unsubActivity();
    };
  }, [activeStoreId, storeName, firebaseAuthed, storeToken]);

  // Merge incoming execution events and resolve prior pending/running steps on terminal completion/failure
  const mergeExecutionEvents = (prev: ExecutionEvent[], incoming: ExecutionEvent[]): ExecutionEvent[] => {
    const existingIds = new Set(prev.map(e => e.id));
    const combined = [...prev, ...incoming.filter(e => !existingIds.has(e.id))];
    const hasCompleted = combined.some(
      e => e.status === 'completed' && ['SALE_COMPLETED', 'RESTOCK_COMPLETED', 'PAYMENT_COMPLETED'].includes(e.eventType)
    );
    const hasFailed = combined.some(e => e.status === 'failed');

    if (hasCompleted) {
      return combined.map(e =>
        e.status === 'running' || e.status === 'processing' || e.status === 'waiting_for_confirmation'
          ? { ...e, status: 'completed' }
          : e
      );
    }
    if (hasFailed) {
      return combined.map(e =>
        e.status === 'running' || e.status === 'processing' || e.status === 'waiting_for_confirmation'
          ? { ...e, status: 'cancelled' }
          : e
      );
    }
    return combined;
  };

  // Subscribe to real-time backend execution events via Server-Sent Events (SSE)
  useEffect(() => {
    if (!storeToken) return;
    const es = new EventSource(`/api/events?token=${encodeURIComponent(storeToken)}`);
    es.onmessage = msg => {
      try {
        const evt = JSON.parse(msg.data) as ExecutionEvent;
        if (evt.actionId === activeActionIdRef.current) {
          setActivityEvents(prev => mergeExecutionEvents(prev, [evt]));
        }
      } catch {
        // ignore malformed event
      }
    };
    return () => {
      es.close();
    };
  }, [storeToken]);

  // Active Interpreted Action (Matching the mockup's initial preview)
  const [currentAction, setCurrentAction] = useState<InterpretedAction | null>(() => {
    const ahmed = INITIAL_CUSTOMERS.find(c => c.id === 'cust-ahmed') || INITIAL_CUSTOMERS[0];
    const cheeni = INITIAL_PRODUCTS.find(p => p.id === 'prod-cheeni') || INITIAL_PRODUCTS[0];
    const initialId = `initial-action-${Date.now()}`;
    activeActionIdRef.current = initialId;
    return {
      id: initialId,
      intent: 'CREDIT_SALE',
      customer: ahmed,
      items: [
        {
          product: cheeni,
          quantity: 2,
          unitPrice: 150,
          subtotal: 300
        }
      ],
      paymentType: 'UDHAAR',
      totalAmount: 300,
      confirmationText: 'Ahmed ke khatay mein Rs. 300 add kar doon?',
      confirmationTextUrdu: 'کیا احمد کے کھاتے میں 300 روپے جمع کر دوں؟',
      rawInput: 'Ahmed ko 2 kilo cheeni de do, udhaar mein likh do.',
      needsConfirmation: true
    };
  });

  // Action status states
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const [targetRestockProductId, setTargetRestockProductId] = useState<string>('prod-atta-5kg');
  const [isWasooliModalOpen, setIsWasooliModalOpen] = useState(false);
  const [wasooliCustomerId, setWasooliCustomerId] = useState<string>('');
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);
  const [isSmartReorderOpen, setIsSmartReorderOpen] = useState(false);

  // Notifications (unread notifications, dynamically synced with all low-stock products <= 4)
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const dismissedLowStockRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setNotifications(prev => {
      const lowStockProductsList = products.filter(isLowStockProduct);
      const lowStockIds = new Set(lowStockProductsList.map(p => `low-stock-${p.id}`));

      // Clear dismissed flag if a product was restocked above threshold and later drops again
      for (const id of Array.from(dismissedLowStockRef.current)) {
        if (!lowStockIds.has(id)) {
          dismissedLowStockRef.current.delete(id);
        }
      }

      // Keep non-low-stock notifications + still-low-stock notifications
      const kept = prev.filter(n => !n.id.startsWith('low-stock-') || lowStockIds.has(n.id));
      const existingIds = new Set(kept.map(n => n.id));

      const additions: AppNotification[] = [];
      for (const p of lowStockProductsList) {
        const nid = `low-stock-${p.id}`;
        if (!existingIds.has(nid) && !dismissedLowStockRef.current.has(nid)) {
          additions.push({
            id: nid,
            title: 'Low Stock Alert',
            message: `${p.nameRoman} sirf ${p.stockQuantity} ${p.unit} reh gaya hai! Naya stock mangwayein.`,
            type: 'WARNING',
            createdAt: 'Abhi',
            read: false
          });
        }
      }

      return additions.length > 0 || kept.length !== prev.length ? [...additions, ...kept] : prev;
    });
  }, [products]);

  const makeLocalEvent = (
    actionId: string,
    eventType: string,
    operationName: string,
    status: ExecutionEvent['status'],
    messageUrdu: string,
    messageEn: string,
    entityRef?: string
  ): ExecutionEvent => ({
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actionId,
    timestamp: new Date().toISOString(),
    eventType,
    operationName,
    status,
    messageUrdu,
    messageEn,
    entityRef
  });

  // Handle command interpretation from speech or text input
  const processCommandText = async (text: string, source: 'voice' | 'text' = 'text') => {
    if (!text.trim()) return;
    setExecutionError(null);
    setSuccessMessage(null);
    setIsExecuting(true);

    const tempActionId = `act-${Date.now()}`;
    activeActionIdRef.current = tempActionId;

    const initialTrace: ExecutionEvent[] = [
      makeLocalEvent(
        tempActionId,
        'INPUT_RECEIVED',
        'receive_input',
        'completed',
        source === 'voice' ? 'آواز موصول ہوگئی' : 'کمانڈ موصول ہوگئی',
        source === 'voice' ? 'Voice input received' : 'Command received'
      )
    ];
    setActivityEvents(initialTrace);

    try {
      const interpreted = await AiMunshiService.interpretCommandWithAI(
        text,
        products,
        customers,
        todaySalesAmount,
        storeToken
      );
      interpreted.id = tempActionId;
      setCurrentAction(interpreted);

      const traces: ExecutionEvent[] = [...initialTrace];

      if (interpreted.needsClarification) {
        traces.push(
          makeLocalEvent(
            tempActionId,
            'CLARIFICATION_REQUIRED',
            'resolve_entities',
            'failed',
            interpreted.confirmationTextUrdu,
            interpreted.confirmationText
          )
        );
        setActivityEvents(traces);
        return;
      }

      traces.push(
        makeLocalEvent(
          tempActionId,
          'INTENT_PARSED',
          'classify_intent',
          'completed',
          'آپ کی بات سمجھ لی گئی',
          `Intent understood: ${interpreted.intent}`
        )
      );

      if (interpreted.customer) {
        traces.push(
          makeLocalEvent(
            tempActionId,
            'CUSTOMER_RESOLVED',
            'lookup_customer',
            'completed',
            `کسٹمر شناخت: ${interpreted.customer.nameUr || interpreted.customer.nameRoman}`,
            `Customer resolved: ${interpreted.customer.nameRoman}`,
            interpreted.customer.id
          )
        );
      }

      if (interpreted.items.length > 0) {
        const firstProd = interpreted.items[0].product;
        traces.push(
          makeLocalEvent(
            tempActionId,
            'PRODUCT_RESOLVED',
            'lookup_product',
            'completed',
            `پروڈکٹ شناخت: ${firstProd.nameUr || firstProd.nameRoman}`,
            `Product resolved: ${firstProd.nameRoman}`,
            firstProd.id
          )
        );

        if (interpreted.intent === 'RESTOCK') {
          traces.push(
            makeLocalEvent(
              tempActionId,
              'STOCK_FETCHED',
              'check_stock',
              'completed',
              `موجودہ اسٹاک حاصل کر لیا (${firstProd.stockQuantity} ${firstProd.unit})`,
              `Current stock fetched (${firstProd.stockQuantity} ${firstProd.unit})`,
              firstProd.id
            )
          );
        } else if (interpreted.intent === 'SALE' || interpreted.intent === 'CREDIT_SALE') {
          traces.push(
            makeLocalEvent(
              tempActionId,
              'PRICE_FETCHED',
              'fetch_price',
              'completed',
              `قیمت ڈیٹابیس سے حاصل کر لی گئی (Rs. ${interpreted.totalAmount.toLocaleString('en-PK')})`,
              `Price fetched from database (Rs. ${interpreted.totalAmount.toLocaleString('en-PK')})`,
              firstProd.id
            )
          );
          const hasStock = interpreted.items.every(i => i.product.stockQuantity >= i.quantity);
          traces.push(
            makeLocalEvent(
              tempActionId,
              'STOCK_CHECKED',
              'check_stock',
              hasStock ? 'completed' : 'failed',
              hasStock
                ? 'اسٹاک دستیابی چیک ہوگئی'
                : `اسٹاک کم ہے (${firstProd.stockQuantity} ${firstProd.unit} باقی)`,
              hasStock ? 'Stock availability verified' : 'Insufficient stock',
              firstProd.id
            )
          );
        }
      }

      if (interpreted.needsConfirmation) {
        const waitMsgUr =
          interpreted.intent === 'RESTOCK' && interpreted.items[0]
            ? `${interpreted.items[0].quantity} ${interpreted.items[0].requestedUnit || interpreted.items[0].product.unit} ${interpreted.items[0].product.nameUr} شامل کرنے کی تصدیق درکار ہے`
            : 'ٹرانزیکشن کی تصدیق درکار ہے';
        traces.push(
          makeLocalEvent(
            tempActionId,
            'WAITING_CONFIRMATION',
            'await_confirmation',
            'waiting_for_confirmation',
            waitMsgUr,
            'Waiting for confirmation'
          )
        );
      } else if (interpreted.queryAnswer) {
        traces.push(
          makeLocalEvent(
            tempActionId,
            'QUERY_COMPLETED',
            'execute_query',
            'completed',
            interpreted.queryAnswerUrdu || interpreted.queryAnswer,
            interpreted.queryAnswer
          )
        );
        setSuccessMessage(language === 'ur' ? (interpreted.queryAnswerUrdu || interpreted.queryAnswer) : interpreted.queryAnswer);
      }

      setActivityEvents(traces);
    } finally {
      setIsExecuting(false);
    }
  };

  // Voice recording hook with real Web Audio API analyser and live speech recognition
  const {
    isRecording,
    transcript,
    audioLevel,
    waveformBars,
    permissionError,
    startRecording,
    stopRecording
  } = useVoiceRecorder({
    language: 'ur-PK',
    onRecordingComplete: (finalSpeech: string) => {
      if (finalSpeech.trim()) {
        processCommandText(finalSpeech, 'voice');
      }
    }
  });

  const applyServerState = (s: {
    storeName: string;
    products: Product[];
    customers: Customer[];
    sales: Sale[];
    khataEntries: KhataEntry[];
    todaySalesAmount: number;
    totalUdhaarAmount: number;
  }) => {
    setStoreName(s.storeName);
    setProducts(s.products);
    setCustomers(s.customers);
    setSales(s.sales);
    setKhataEntries(s.khataEntries);
    setTodaySalesAmount(computeTodaySalesFromList(s.sales || []));
    setTotalUdhaarAmount(s.totalUdhaarAmount);
  };

  // Live Real-Time Bidirectional Gemini Voice Agent
  const liveAgent = useLiveMunshi({
    storeToken,
    onServerStateUpdate: applyServerState,
    onPendingPreview: (action, toolTrace) => {
      activeActionIdRef.current = action.id;
      if (toolTrace) {
        action.toolCalls = [...(action.toolCalls || []), toolTrace];
      }
      setCurrentAction(action);
      setExecutionError(null);
      setSuccessMessage(null);
      if (toolTrace) {
        setActivityEvents(prev => [
          ...prev,
          makeLocalEvent(
            action.id,
            'LIVE_TOOL_CALL',
            toolTrace.toolName,
            toolTrace.status === 'success' ? 'completed' : toolTrace.status === 'failed' ? 'failed' : 'processing',
            `ٹول کال: ${toolTrace.toolName}`,
            toolTrace.resultSummary || `Executed tool: ${toolTrace.toolName}`
          )
        ]);
      }
    },
    onActionExecuted: (summary, toolTrace) => {
      setSuccessMessage(summary);
      setExecutionError(null);
      if (toolTrace && activeActionIdRef.current) {
        setActivityEvents(prev => [
          ...prev,
          makeLocalEvent(
            activeActionIdRef.current,
            'LIVE_TOOL_CALL',
            toolTrace.toolName,
            toolTrace.status === 'success' ? 'completed' : toolTrace.status === 'failed' ? 'failed' : 'processing',
            `ٹول کال مکمل: ${toolTrace.toolName}`,
            toolTrace.resultSummary || `Completed tool: ${toolTrace.toolName}`
          )
        ]);
      }
    },
    onActionCancelled: () => {
      setSuccessMessage(language === 'ur' ? 'کارروائی منسوخ کر دی گئی' : 'Action cancelled');
      setActivityEvents(prev =>
        prev.map(e =>
          e.status === 'running' || e.status === 'processing' || e.status === 'waiting_for_confirmation'
            ? { ...e, status: 'cancelled' }
            : e
        )
      );
    },
    onToolTrace: trace => {
      if (trace && activeActionIdRef.current) {
        setActivityEvents(prev => [
          ...prev,
          makeLocalEvent(
            activeActionIdRef.current,
            'LIVE_TOOL_CALL',
            trace.toolName,
            trace.status === 'success' ? 'completed' : trace.status === 'failed' ? 'failed' : 'processing',
            `ٹول عمل درآمد: ${trace.toolName}`,
            trace.resultSummary || `Tool executed: ${trace.toolName}`
          )
        ]);
      }
    }
  });

  const handleCancelAction = async () => {
    if (!currentAction) return;
    const actionId = currentAction.id;
    try {
      await fetch('/api/live/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-store-token': storeToken
        },
        body: JSON.stringify({ actionId })
      });
    } catch {
      // ignore
    }
    liveAgent.notifyUiDecision('Action mansookh (cancelled) ho gaya.');
    setSuccessMessage(language === 'ur' ? 'کارروائی منسوخ کر دی گئی' : 'Action cancelled');
    setActivityEvents(prev =>
      prev.map(e =>
        e.status === 'running' || e.status === 'processing' || e.status === 'waiting_for_confirmation'
          ? { ...e, status: 'cancelled' }
          : e
      )
    );
  };

  // Execute confirmed action atomically on the server
  const handleConfirmAction = async () => {
    if (!currentAction || isExecuting || !currentAction.needsConfirmation) return;

    activeActionIdRef.current = currentAction.id;
    setIsExecuting(true);
    setExecutionError(null);

    try {
      if (currentAction.id.startsWith('live-act-')) {
        const toolName =
          currentAction.intent === 'RESTOCK'
            ? 'update_inventory'
            : currentAction.intent === 'CUSTOMER_PAYMENT'
              ? 'record_customer_payment'
              : 'create_sale';
        const res = await fetch('/api/live/tool', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-store-token': storeToken
          },
          body: JSON.stringify({
            toolName,
            args: {
              confirmationMode: 'CONFIRM',
              pendingActionId: currentAction.id
            },
            callId: `ui-confirm-${currentAction.id}`,
            sessionId: 'ui-confirm'
          })
        });
        const data = await res.json();
        if (Array.isArray(data.events)) {
          setActivityEvents(prev => mergeExecutionEvents(prev, data.events));
        }
        if (res.ok && data.ok && data.lifecycle === 'EXECUTED_AND_VERIFIED' && data.state) {
          applyServerState(data.state);
          const summary =
            data.toolResponse?.summary ||
            data.toolResponse?.verificationDetail ||
            'Transaction kamiyabi se darj ho gaya!';
          setSuccessMessage(summary);
          liveAgent.notifyUiDecision(`The shopkeeper confirmed the pending action. It has already been executed and verified: ${summary}. Do not execute it again.`);
        } else {
          setExecutionError(
            data.error || data.toolResponse?.error || 'Transaction confirm nahi ho saka. Dobara preview karein.'
          );
        }
      } else if (currentAction.intent === 'RESTOCK') {
        const item = currentAction.items[0];
        if (!item) {
          setExecutionError('Restock ke liye product muntakhib nahi hai.');
          return;
        }
        const res = await fetch('/api/restock', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-store-token': storeToken
          },
          body: JSON.stringify({
            actionId: currentAction.id,
            productId: item.product.id,
            quantity: item.quantity,
            unit: item.requestedUnit || item.product.unit
          })
        });
        const data = await res.json();
        if (Array.isArray(data.events)) {
          setActivityEvents(prev => mergeExecutionEvents(prev, data.events));
        }
        if (Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
          setCurrentAction(prev =>
            prev ? { ...prev, toolCalls: [...(prev.toolCalls || []), ...data.toolCalls] } : prev
          );
        }
        if (res.ok && data.ok && data.state) {
          applyServerState(data.state);
          const cloudRes = await FirestoreService.restockProduct(activeStoreId, item.product, item.quantity, currentAction.id);
          const updatedProd = data.product as Product;
          if (cloudRes.ok) {
            setSuccessMessage(
              language === 'ur'
                ? `${updatedProd.nameUr} کا اسٹاک کلاؤڈ پر اپڈیٹ ہوگیا (نیا اسٹاک: ${updatedProd.stockQuantity} ${updatedProd.unit})`
                : `${updatedProd.nameRoman} stock cloud-saved! New stock: ${updatedProd.stockQuantity} ${updatedProd.unit}`
            );
          } else {
            const syncLabel = !navigator.onLine ? 'Offline mode' : 'Cloud Firestore sync failed';
            setSuccessMessage(
              language === 'ur'
                ? `${updatedProd.nameUr} لوکل پر محفوظ ہوگیا، لیکن کلاؤڈ سنک ناکام رہا (${cloudRes.error || syncLabel})`
                : `${updatedProd.nameRoman} saved locally only (${syncLabel}: ${cloudRes.error || 'unconfirmed'})`
            );
          }
          setNotifications(prev => [
            {
              id: `notif-${Date.now()}`,
              title: cloudRes.ok ? 'Stock Restocked (Cloud Synced)' : 'Stock Restocked (Local Only - Cloud Sync Failed)',
              message: `${updatedProd.nameRoman} mein +${item.quantity} ${item.product.unit} shamil ho gaya (Total: ${updatedProd.stockQuantity}).${cloudRes.ok ? '' : ` Cloud error: ${cloudRes.error}`}`,
              type: cloudRes.ok ? 'SUCCESS' : 'WARNING',
              createdAt: 'Abhi',
              read: false
            },
            ...prev
          ]);
        } else {
          setExecutionError(data.error || 'Restock failed');
        }
      } else if (currentAction.intent === 'CUSTOMER_PAYMENT' && currentAction.customer) {
        const res = await fetch('/api/payments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-store-token': storeToken
          },
          body: JSON.stringify({
            actionId: currentAction.id,
            customerId: currentAction.customer.id,
            amount: currentAction.totalAmount
          })
        });
        const data = await res.json();
        if (Array.isArray(data.events)) {
          setActivityEvents(prev => mergeExecutionEvents(prev, data.events));
        }
        if (Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
          setCurrentAction(prev =>
            prev ? { ...prev, toolCalls: [...(prev.toolCalls || []), ...data.toolCalls] } : prev
          );
        }
        if (res.ok && data.ok && data.state) {
          applyServerState(data.state);
          const cloudRes = await FirestoreService.recordPayment(activeStoreId, {
            id: currentAction.id,
            storeId: activeStoreId,
            customerId: currentAction.customer.id,
            customerName: currentAction.customer.nameRoman,
            amount: currentAction.totalAmount,
            referenceActionId: currentAction.id,
            createdAt: new Date().toISOString()
          }, currentAction.customer);
          if (cloudRes.ok) {
            setSuccessMessage(
              language === 'ur'
                ? `${currentAction.customer.nameUr} سے ${currentAction.totalAmount} روپے وصولی کلاؤڈ پر درج ہو گئی!`
                : `${currentAction.customer.nameRoman} se Rs. ${currentAction.totalAmount.toLocaleString('en-PK')} wasooli cloud par darj ho gayi!`
            );
          } else {
            const syncLabel = !navigator.onLine ? 'Offline mode' : 'Cloud Firestore sync failed';
            setSuccessMessage(
              language === 'ur'
                ? `${currentAction.customer.nameUr} کی وصولی لوکل پر محفوظ ہوئی، کلاؤڈ سنک ناکام (${cloudRes.error || syncLabel})`
                : `${currentAction.customer.nameRoman} wasooli saved locally only (${syncLabel}: ${cloudRes.error || 'unconfirmed'})`
            );
          }
        } else {
          setExecutionError(data.error || 'Payment execution failed');
        }
      } else {
        const res = await fetch('/api/sales', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-store-token': storeToken
          },
          body: JSON.stringify({
            actionId: currentAction.id,
            customerId: currentAction.customer?.id,
            paymentType: currentAction.paymentType,
            items: currentAction.items.map(i => ({
              productId: i.product.id,
              quantity: i.quantity
            }))
          })
        });
        const data = await res.json();
        if (Array.isArray(data.events)) {
          setActivityEvents(prev => mergeExecutionEvents(prev, data.events));
        }
        if (Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
          setCurrentAction(prev =>
            prev ? { ...prev, toolCalls: [...(prev.toolCalls || []), ...data.toolCalls] } : prev
          );
        }
        if (res.ok && data.ok && data.state && data.sale) {
          applyServerState(data.state);
          const cloudRes = await FirestoreService.executeSale(activeStoreId, data.sale, currentAction.items, currentAction.customer);
          if (cloudRes.ok) {
            setSuccessMessage(
              language === 'ur'
                ? `${data.sale.summary} کا اندراج کلاؤڈ پر کامیابی سے ہو گیا!`
                : `${data.sale.summary} transaction cloud par kamiyabi se darj ho gaya!`
            );
          } else {
            const syncLabel = !navigator.onLine ? 'Offline mode' : 'Cloud Firestore sync failed';
            setSuccessMessage(
              language === 'ur'
                ? `${data.sale.summary} لوکل پر محفوظ ہوگیا، لیکن کلاؤڈ سنک ناکام رہا (${cloudRes.error || syncLabel})`
                : `${data.sale.summary} saved locally only (${syncLabel}: ${cloudRes.error || 'unconfirmed'})`
            );
          }
          setNotifications(prev => [
            {
              id: `notif-${Date.now()}`,
              title: `${currentAction.paymentType === 'UDHAAR' ? 'Udhaar Transaction' : 'Cash Sale'}${cloudRes.ok ? ' (Cloud Synced)' : ' (Local Only - Cloud Sync Failed)'}`,
              message: `${data.sale.summary} (${BusinessService.formatCurrency(data.sale.totalAmount)}) darj ho gaya.${cloudRes.ok ? '' : ` Cloud error: ${cloudRes.error}`}`,
              type: cloudRes.ok ? 'SUCCESS' : 'WARNING',
              createdAt: 'Abhi',
              read: false
            },
            ...prev
          ]);
        } else {
          setExecutionError(data.error || 'Transaction darj nahi ho saka');
        }
      }
    } catch {
      setExecutionError('Server se rabta nahi ho saka. Dobara koshish karein.');
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSelectClarification = (option: ClarificationOption) => {
    if (!currentAction) return;
    const refined = `${currentAction.rawInput} (${option.label})`;
    processCommandText(refined, 'text');
  };

  // Quick Action Chips handler
  const handleQuickAction = (actionType: 'sale' | 'udhaar' | 'stock' | 'khata') => {
    if (actionType === 'sale') {
      processCommandText('1 bread aur 1 doodh cash pe de do');
    } else if (actionType === 'udhaar') {
      processCommandText('Ahmed ko 2 kilo cheeni udhaar de do');
    } else if (actionType === 'stock') {
      processCommandText('Kitna atta stock mein baqi hai?');
    } else if (actionType === 'khata') {
      processCommandText('Ahmed ka khata dikhao');
    }
  };

  // Add stock handler (persisted on server)
  const handleAddStock = async (productId: string, quantity: number) => {
    try {
      const res = await fetch('/api/restock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-store-token': storeToken
        },
        body: JSON.stringify({ productId, quantity })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (data.state) {
          applyServerState(data.state);
        } else if (data.products) {
          setProducts(data.products);
        }
        const prod = products.find(p => p.id === productId);
        setNotifications(prev => [
          {
            id: `notif-${Date.now()}`,
            title: 'Stock Updated',
            message: `${prod?.nameRoman || 'Product'} mein ${quantity} ${prod?.unit || 'unit'} ka izafa ho gaya.`,
            type: 'SUCCESS',
            createdAt: 'Abhi',
            read: false
          },
          ...prev
        ]);
      }
    } catch {
      // ignore network failure
    }
  };

  // Reset to initial mockup data on server
  const handleResetData = async () => {
    try {
      const res = await fetch('/api/reset', {
        method: 'POST',
        headers: { 'x-store-token': storeToken }
      });
      const data = await res.json();
      if (res.ok && data.ok && data.state) {
        applyServerState(data.state);
      }
    } catch {
      // ignore
    }
    const ahmed = INITIAL_CUSTOMERS.find(c => c.id === 'cust-ahmed') || INITIAL_CUSTOMERS[0];
    const cheeni = INITIAL_PRODUCTS.find(p => p.id === 'prod-cheeni') || INITIAL_PRODUCTS[0];
    const resetId = `initial-action-${Date.now()}`;
    activeActionIdRef.current = resetId;
    setCurrentAction({
      id: resetId,
      intent: 'CREDIT_SALE',
      customer: ahmed,
      items: [{ product: cheeni, quantity: 2, unitPrice: 150, subtotal: 300 }],
      paymentType: 'UDHAAR',
      totalAmount: 300,
      confirmationText: 'Ahmed ke khatay mein Rs. 300 add kar doon?',
      confirmationTextUrdu: 'کیا احمد کے کھاتے میں 300 روپے جمع کر دوں؟',
      rawInput: 'Ahmed ko 2 kilo cheeni de do, udhaar mein likh do.',
      needsConfirmation: true
    });
    setActivityEvents([]);
    setSuccessMessage(null);
    setExecutionError(null);
    setActiveTab('home');
  };

  const lowStockProducts = products
    .filter(isLowStockProduct)
    .sort((a, b) => a.stockQuantity - b.stockQuantity);
  const lowStockCount = lowStockProducts.length;
  const lowestStockProduct = lowStockProducts[0];

  const downloadFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintBill = () => {
    window.print();
  };

  const handleExportReport = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const rows = [
      ['Invoice', 'Date', 'Customer', 'Items', 'Payment Type', 'Amount (PKR)'],
      ...sales.map(s => [
        s.invoiceNumber,
        s.createdAt,
        s.customerName || 'Walk-in Cash',
        `"${(s.summary || '').replace(/"/g, '""')}"`,
        s.paymentType,
        String(s.totalAmount)
      ])
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    downloadFile(`munshi-sales-report-${dateStr}.csv`, csv, 'text/csv;charset=utf-8;');
    setNotifications(prev => [
      {
        id: `notif-${Date.now()}`,
        title: 'Report Exported',
        message: `${sales.length} sales ka CSV report download ho gaya.`,
        type: 'SUCCESS',
        createdAt: 'Abhi',
        read: false
      },
      ...prev
    ]);
  };

  const handleBackupData = async () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    try {
      const res = await fetch('/api/state', {
        headers: { 'x-store-token': storeToken }
      });
      const payload = res.ok ? await res.json() : null;
      const backupPayload = payload?.state || {
        storeName,
        products,
        customers,
        sales,
        khataEntries,
        todaySalesAmount,
        totalUdhaarAmount
      };
      downloadFile(
        `munshi-backup-${dateStr}.json`,
        JSON.stringify(backupPayload, null, 2),
        'application/json'
      );
      setNotifications(prev => [
        {
          id: `notif-${Date.now()}`,
          title: 'Backup Downloaded',
          message: 'Store ka mukammal JSON backup download ho gaya.',
          type: 'SUCCESS',
          createdAt: 'Abhi',
          read: false
        },
        ...prev
      ]);
    } catch {
      downloadFile(
        `munshi-backup-${dateStr}.json`,
        JSON.stringify({ storeName, products, customers, sales, khataEntries }, null, 2),
        'application/json'
      );
    }
  };

  if (!hasStoreSession) {
    return (
      <StoreAccess
        onSession={({ token, storeId, storeName: nextStoreName }) => {
          const session = { token, storeId, storeName: nextStoreName };
          localStorage.setItem(STORE_SESSION_KEY, JSON.stringify(session));
          setStoreToken(token);
          setActiveStoreId(storeId);
          setStoreName(nextStoreName);
          if (storeId !== 'store-al-rehman') {
            setProducts([]);
            setCustomers([]);
            setSales([]);
            setKhataEntries([]);
            setTodaySalesAmount(0);
            setTotalUdhaarAmount(0);
          }
          setHasStoreSession(true);
        }}
      />
    );
  }

  return (
    <div
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      className={`min-h-screen bg-[#0a0f0d] text-[#e8f5e9] flex ${language === 'ur' ? 'font-urdu' : 'font-sans'}`}
    >
      {/* Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={tab => setActiveTab(tab)}
        language={language}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 max-w-7xl mx-auto px-4 sm:px-6 pb-20">
        {/* Header Bar */}
        <Header
          storeName={storeName}
          language={language}
          onLanguageToggle={() => setLanguage(prev => (prev === 'en' ? 'ur' : 'en'))}
          notifications={notifications}
          onOpenNotifications={() => setIsNotificationsModalOpen(true)}
          cloudSyncStatus={cloudSyncStatus}
        />

        {/* Tab Router */}
        {activeTab === 'home' && (
          <main className="space-y-4 pb-16">
            {/* Top Stat Cards (3 Cards) */}
            <StatCards
              todaySales={todaySalesAmount}
              totalUdhaar={totalUdhaarAmount}
              lowStockCount={lowStockCount}
              onSalesClick={() => setActiveTab('sales')}
              onUdhaarClick={() => setActiveTab('khata')}
              onLowStockClick={() => setActiveTab('stock')}
              language={language}
            />

            {/* Main Center Area: 2-Column Split */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              {/* Left 2 Columns: Hero AI Munshi Voice Interaction + Dialogue Preview */}
              <div className="lg:col-span-2 space-y-4">
                <MunshiHero
                  isRecording={isRecording}
                  onMicClick={startRecording}
                  onStopRecording={stopRecording}
                  transcript={transcript}
                  audioLevel={audioLevel}
                  waveformBars={waveformBars}
                  permissionError={permissionError}
                  onSubmitText={txt => processCommandText(txt, 'text')}
                  onQuickAction={handleQuickAction}
                  language={language}
                  liveVoice={{
                    status: liveAgent.status,
                    isActive: liveAgent.isActive,
                    isMuted: liveAgent.isMuted,
                    errorMessage: liveAgent.errorMessage,
                    canReconnect: liveAgent.canReconnect,
                    transcripts: liveAgent.transcripts,
                    liveUserDraft: liveAgent.liveUserDraft,
                    liveModelDraft: liveAgent.liveModelDraft,
                    audioLevel: liveAgent.audioLevel,
                    waveformBars: liveAgent.waveformBars,
                    onStart: liveAgent.startConversation,
                    onStop: liveAgent.stopConversation,
                    onToggleMute: liveAgent.toggleMute
                  }}
                />

                <ActionPreviewCard
                  action={currentAction}
                  activityEvents={activityEvents}
                  onConfirm={handleConfirmAction}
                  onEdit={() => setIsEditModalOpen(true)}
                  onCancel={handleCancelAction}
                  onSelectClarification={handleSelectClarification}
                  isExecuting={isExecuting}
                  executionError={executionError}
                  successMessage={successMessage}
                  language={language}
                />
              </div>

              {/* Right Column: Recent Transactions & Low Stock Alert */}
              <div className="space-y-4">
                <RecentTransactionsCard
                  sales={sales}
                  onViewAll={() => setActiveTab('sales')}
                  language={language}
                />

                <LowStockCard
                  product={lowestStockProduct}
                  onAddStock={() => {
                    if (lowestStockProduct) {
                      setTargetRestockProductId(lowestStockProduct.id);
                      setIsAddStockModalOpen(true);
                    }
                  }}
                  onSmartReorder={() => setIsSmartReorderOpen(true)}
                  onViewAll={() => setActiveTab('stock')}
                  language={language}
                />

                <BusinessOverview
                  sales={sales}
                  products={products}
                  todaySalesAmount={todaySalesAmount}
                  totalUdhaarAmount={totalUdhaarAmount}
                  language={language}
                />
              </div>
            </div>
          </main>
        )}

        {activeTab === 'sales' && (
          <SalesView
            sales={sales}
            todaySalesAmount={todaySalesAmount}
            onBackToHome={() => setActiveTab('home')}
            onNewSale={() => {
              setActiveTab('home');
              processCommandText('1 bread aur 1 doodh cash pe de do');
            }}
            language={language}
          />
        )}

        {activeTab === 'khata' && (
          <KhataView
            customers={customers}
            khataEntries={khataEntries}
            totalUdhaarAmount={totalUdhaarAmount}
            onRecordPayment={custId => {
              setWasooliCustomerId(custId);
              setIsWasooliModalOpen(true);
            }}
            onAddNewCustomer={async newCust => {
              try {
                const res = await fetch('/api/customers', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-store-token': storeToken
                  },
                  body: JSON.stringify(newCust)
                });
                const data = await res.json();
                if (res.ok && data.ok && data.customers) {
                  setCustomers(data.customers);
                }
              } catch {
                // ignore
              }
            }}
            onBackToHome={() => setActiveTab('home')}
            language={language}
          />
        )}

        {activeTab === 'stock' && (
          <StockView
            products={products}
            onRestock={(prodId, qty) => handleAddStock(prodId, qty)}
            onAddNewProduct={async newProd => {
              try {
                const res = await fetch('/api/products', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-store-token': storeToken
                  },
                  body: JSON.stringify(newProd)
                });
                const data = await res.json();
                if (res.ok && data.ok && data.products) {
                  setProducts(data.products);
                }
              } catch {
                // ignore
              }
            }}
            onBackToHome={() => setActiveTab('home')}
            language={language}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            storeName={storeName}
            storeId={activeStoreId}
            onUpdateStoreName={async name => {
              try {
                const res = await fetch('/api/store', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-store-token': storeToken
                  },
                  body: JSON.stringify({ storeName: name })
                });
                const data = await res.json();
                if (res.ok && data.ok && data.storeName) {
                  setStoreName(data.storeName);
                }
              } catch {
                setStoreName(name);
              }
            }}
            onResetData={handleResetData}
            onBackToHome={() => setActiveTab('home')}
            language={language}
            onLanguageToggle={() => setLanguage(prev => (prev === 'en' ? 'ur' : 'en'))}
          />
        )}
      </div>

      {/* Edit Action Modal */}
      {isEditModalOpen && currentAction && (
        <EditActionModal
          action={currentAction}
          products={products}
          customers={customers}
          onSave={updated => {
            const newId = `act-${Date.now()}`;
            activeActionIdRef.current = newId;
            setCurrentAction({ ...updated, id: newId });
            setSuccessMessage(null);
            setExecutionError(null);
            setIsEditModalOpen(false);
          }}
          onClose={() => setIsEditModalOpen(false)}
          language={language}
        />
      )}

      {/* Add Stock Modal */}
      {isAddStockModalOpen && (
        <AddStockModal
          products={products}
          defaultProductId={targetRestockProductId}
          onAddStock={(prodId, qty) => handleAddStock(prodId, qty)}
          onClose={() => setIsAddStockModalOpen(false)}
          language={language}
        />
      )}

      {/* Wasooli Payment Modal */}
      {isWasooliModalOpen && (
        <RecordPaymentModal
          customers={customers}
          defaultCustomerId={wasooliCustomerId}
          onRecordPayment={async (custId, amt) => {
            try {
              const res = await fetch('/api/payments', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-store-token': storeToken
                },
                body: JSON.stringify({
                  actionId: `pay-${Date.now()}`,
                  customerId: custId,
                  amount: amt
                })
              });
              const data = await res.json();
              if (res.ok && data.ok && data.state) {
                applyServerState(data.state);
                setSuccessMessage(`Cash Wasooli darj ho gayi: Rs. ${amt.toLocaleString('en-PK')}`);
              }
            } catch {
              // ignore
            }
          }}
          onClose={() => setIsWasooliModalOpen(false)}
          language={language}
        />
      )}

      {/* Notifications Modal */}
      {isNotificationsModalOpen && (
        <NotificationsModal
          notifications={notifications}
          onClose={() => setIsNotificationsModalOpen(false)}
          onClearAll={() => {
            for (const n of notifications) {
              if (n.id.startsWith('low-stock-')) {
                dismissedLowStockRef.current.add(n.id);
              }
            }
            setNotifications([]);
          }}
          language={language}
        />
      )}

      {/* Smart Reorder Modal */}
      {isSmartReorderOpen && (
        <SmartReorderModal
          storeToken={storeToken}
          onClose={() => setIsSmartReorderOpen(false)}
          onOrderApproved={draft => {
            setNotifications(prev => [
              {
                id: `notif-${Date.now()}`,
                title: 'Supplier Order Draft Approved',
                message: `${draft.items.length} items ka reorder draft (Est. Rs. ${draft.totalEstimatedCost.toLocaleString('en-PK')}) save ho gaya.`,
                type: 'SUCCESS',
                createdAt: 'Abhi',
                read: false
              },
              ...prev
            ]);
          }}
          language={language}
        />
      )}

      {/* Quick Tools Bottom Bar */}
      <QuickToolsBar
        onPrintBill={handlePrintBill}
        onExportReport={handleExportReport}
        onBackupData={handleBackupData}
        language={language}
      />
    </div>
  );
};

export default App;
