import { giftCategories, giftMatchesCategory } from '../../../utils/giftCatalog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUtil } from '../../../utils/apiUtil';
import { AlertService } from '../../../utils/AlertService';
import { resolveGiftRecipients } from '../../../utils/giftRecipients';

export const QUANTITY_OPTIONS = [1, 5, 10, 20, 50, 100];
export const CONFIRMATION_THRESHOLD_DIAMONDS = 50000;

const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
let _giftCatalogCache = {
  categories: null,
  gifts: null,
  fetchedAt: 0,
};

export function useGift({
  roomId,
  callId,
  diamondBalance = 0,
  deductLocalBalance,
  onGiftSentSuccess,
  availableReceivers,
}) {
  const activeBalance = Number(diamondBalance || 0);
  const activeBalanceRef = useRef(activeBalance);
  activeBalanceRef.current = activeBalance;

  const [categories, setCategories] = useState(() => _giftCatalogCache.categories || giftCategories([]));
  const [activeCategory, setActiveCategory] = useState('Popular');
  const [gifts, setGifts] = useState(() => _giftCatalogCache.gifts || []);
  const [loadingGifts, setLoadingGifts] = useState(false);
  const catalogLoadedRef = useRef(Boolean(_giftCatalogCache.gifts?.length));
  const lastCatalogFetchAtRef = useRef(_giftCatalogCache.fetchedAt || 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGift, setSelectedGift] = useState(null);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [selectedReceivers, setSelectedReceivers] = useState([]);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(true);
  const [sending, setSending] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [lastSentGift, setLastSentGift] = useState(null);
  const [comboCount, setComboCount] = useState(0);
  const comboCountRef = useRef(0);
  const comboKeyRef = useRef('');
  const comboTimerRef = useRef(null);
  const [quickSendVisible, setQuickSendVisible] = useState(false);
  const quickSendTimerRef = useRef(null);

  const fetchCategories = useCallback(async () => {
    try {
      const response = await apiUtil.get('/gifts/categories');
      const next = giftCategories(response.data?.data);
      _giftCatalogCache.categories = next;
      setCategories(next);
    } catch (_) {
      setCategories(current => current.length ? current : giftCategories([]));
    }
  }, []);

  const fetchGifts = useCallback(async () => {
    try {
      if (!catalogLoadedRef.current) setLoadingGifts(true);
      const response = await apiUtil.get('/gifts');
      const items = response.data?.data;
      const next = Array.isArray(items) ? items : [];
      _giftCatalogCache.gifts = next;
      _giftCatalogCache.fetchedAt = Date.now();
      setGifts(next);
      catalogLoadedRef.current = true;
      setSelectedGift((current) => {
        if (current && next.some((item) => (item._id || item.id) === (current._id || current.id))) {
          return current;
        }
        return null;
      });
    } catch (error) {
      console.warn('[useGift] Gift catalog unavailable:', error?.message);
      // Keep the last loaded catalog available during a failed refresh.
    } finally {
      setLoadingGifts(false);
    }
  }, []);

  const refreshCatalog = useCallback(() => {
    const now = Date.now();
    if (catalogLoadedRef.current && now - lastCatalogFetchAtRef.current < CATALOG_CACHE_TTL_MS) {
      return Promise.resolve();
    }
    lastCatalogFetchAtRef.current = now;
    return Promise.all([fetchCategories(), fetchGifts()]);
  }, [fetchCategories, fetchGifts]);

  useEffect(() => {
    refreshCatalog();
    return () => {
      if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
      if (quickSendTimerRef.current) clearTimeout(quickSendTimerRef.current);
    };
  }, [refreshCatalog]);

  const filteredGifts = useMemo(() => {
    let result = gifts;
    if (activeCategory && !['all', 'popular'].includes(activeCategory.toLowerCase())) {
      result = result.filter(gift => giftMatchesCategory(gift, activeCategory));
    }
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter((gift) => gift.name?.toLowerCase().includes(query));
    }
    return result;
  }, [gifts, activeCategory, searchQuery]);

  const unitPrice = Number(
    selectedGift?.price ??
      selectedGift?.cost ??
      selectedGift?.priceDiamonds ??
      0,
  );
  const resolvedReceivers = availableReceivers
    ? resolveGiftRecipients(selectedReceivers, availableReceivers) : selectedReceivers;
  const receiverCount = resolvedReceivers.length;
  const totalDiamonds = unitPrice * selectedQuantity * receiverCount;
  const hasSufficientDiamonds = activeBalance >= totalDiamonds;

  const registerCombo = useCallback((gift, receiver) => {
    if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    comboCountRef.current = Math.max(1, comboCountRef.current || 1);
    setComboCount(comboCountRef.current);
    setLastSentGift({
      id: gift.id || gift._id,
      receiverId: receiver?.id || receiver?._id,
      gift,
    });
    comboTimerRef.current = setTimeout(() => {
      comboCountRef.current = 1;
      setComboCount(1);
      setLastSentGift(null);
    }, 3500);
  }, []);

  const triggerQuickSend = useCallback(() => {
    if (quickSendTimerRef.current) clearTimeout(quickSendTimerRef.current);
    setQuickSendVisible(true);
    quickSendTimerRef.current = setTimeout(() => setQuickSendVisible(false), 5000);
  }, []);

  const executeSend = useCallback(
    async (overrideGift = null, overrideQty = null, overrideReceivers = null) => {
      const giftToSend = overrideGift || selectedGift;
      const quantity = overrideQty || selectedQuantity;
      const selection = overrideReceivers || selectedReceivers;
      const receivers = availableReceivers ? resolveGiftRecipients(selection, availableReceivers) : selection;
      if (!giftToSend) return { success: false, reason: 'NO_GIFT' };
      if (!receivers.length) {
        AlertService.show('Select recipient', 'Select another seated user to send a gift.', 'info');
        return { success: false, reason: 'NO_RECIPIENT' };
      }

      const price = Number(
        giftToSend.price ?? giftToSend.cost ?? giftToSend.priceDiamonds ?? 0,
      );
      const totalCost = price * quantity * Math.max(1, receivers.length);
      const currentBalance = Number(activeBalanceRef.current || 0);
      if (currentBalance < totalCost) {
        AlertService.show(
          'Insufficient Coins',
          `You need ${totalCost.toLocaleString()} Coins. Your balance is ${currentBalance.toLocaleString()}.`,
          'warning',
        );
        return { success: false, reason: 'INSUFFICIENT_COINS' };
      }

      // Optimistic instant response: update combo and deduct local balance immediately
      const prevBalance = currentBalance;
      const optimisticBalance = Math.max(0, currentBalance - totalCost);
      activeBalanceRef.current = optimisticBalance;
      deductLocalBalance?.(totalCost);

      if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
      const nextComboKey = `${String(giftToSend._id || giftToSend.id || '')}:${receivers.map(r => String(r.id || r._id || r.userId || '')).sort().join(',')}`;
      if (comboKeyRef.current !== nextComboKey) {
        comboKeyRef.current = nextComboKey;
        comboCountRef.current = 0;
      }
      comboCountRef.current = Number(comboCountRef.current || 0) + Number(quantity || 1);
      const nextCombo = comboCountRef.current;
      setComboCount(nextCombo);
      setLastSentGift({
        id: giftToSend.id || giftToSend._id,
        receiverId: receivers[0]?.id || receivers[0]?._id,
        receivers,
        gift: giftToSend,
      });
      comboTimerRef.current = setTimeout(() => {
        comboCountRef.current = 0;
        comboKeyRef.current = '';
        setComboCount(0);
        setLastSentGift(null);
      }, 4200);

      const requestId = `gift_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      try {
        const response = await apiUtil.post('/gifts/send', {
          requestId,
          giftId: giftToSend._id || giftToSend.id,
          quantity,
          comboCount: nextCombo,
          roomId: roomId || '',
          callId: callId || '',
          currency: 'DIAMONDS',
          receiverIds: receivers
            .map((receiver) => receiver.id || receiver._id || receiver.userId)
            .filter(Boolean),
          receiverId:
            receivers[0]?.id || receivers[0]?._id || receivers[0]?.userId,
        });
        const result = response.data?.data;
        const payload = result?.data || result;
        if (!response.data?.success || !payload?.transactionId) {
          throw new Error(response.data?.message || 'Gift send nahi hua');
        }

        const exactBalance = Number(
          result?.newBalance ?? payload.senderBalance ?? activeBalanceRef.current,
        );
        activeBalanceRef.current = exactBalance;
        triggerQuickSend();
        onGiftSentSuccess?.({
          ...payload,
          gift: payload.gift || giftToSend,
          receivers: payload.receivers || receivers,
          quantity: payload.quantity || quantity,
          comboCount: nextCombo,
          transactionId: payload.transactionId,
        });
        return { success: true, data: payload };
      } catch (error) {
        // Relative rollback so concurrent successful sends are never clobbered
        activeBalanceRef.current = Math.max(0, Number(activeBalanceRef.current || 0) + totalCost);
        deductLocalBalance?.(-totalCost);
        AlertService.show(
          'Gift Failed',
          error?.response?.data?.message || error?.message || 'Please try again.',
          'error',
        );
        return { success: false, reason: 'REQUEST_FAILED' };
      }
    },
    [
      selectedGift,
      selectedQuantity,
      selectedReceivers,
      availableReceivers,
      roomId,
      callId,
      deductLocalBalance,
      triggerQuickSend,
      onGiftSentSuccess,
    ],
  );

  const handleInitiateSend = useCallback(() => {
    executeSend();
  }, [executeSend]);

  return {
    refreshCatalog,
    categories,
    activeCategory,
    setActiveCategory,
    gifts: filteredGifts,
    loadingGifts,
    searchQuery,
    setSearchQuery,
    selectedGift,
    setSelectedGift,
    selectedQuantity,
    setSelectedQuantity,
    selectedReceivers,
    setSelectedReceivers,
    isMultiSelectMode,
    setIsMultiSelectMode,
    unitPrice,
    receiverCount,
    totalDiamonds,
    hasSufficientDiamonds,
    sending,
    confirmationPending,
    handleInitiateSend,
    confirmSend: () => {
      setConfirmationPending(false);
      executeSend();
    },
    cancelConfirmation: () => setConfirmationPending(false),
    executeSend,
    quickSendVisible,
    setQuickSendVisible,
    comboCount,
    lastSentGift,
  };
}
