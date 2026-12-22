import { defineStore } from 'pinia';
import type { Transaction, TransactionType } from '~/types';

export const useTransactionDrawerStore = defineStore('transactionDrawer', () => {
  const isOpen = ref(false);
  const editingTransaction = ref<Transaction | null>(null);
  const defaultType = ref<TransactionType>('EXPENSE');

  function openNew(type: TransactionType = 'EXPENSE') {
    editingTransaction.value = null;
    defaultType.value = type;
    isOpen.value = true;
  }

  function openEdit(tx: Transaction) {
    editingTransaction.value = tx;
    defaultType.value = tx.type;
    isOpen.value = true;
  }

  function close() {
    isOpen.value = false;
    editingTransaction.value = null;
  }

  return {
    isOpen,
    editingTransaction,
    defaultType,
    openNew,
    openEdit,
    close,
  };
});
