/**
 * Opaque-Box E2E Simulation Environment for Navigation & Deep-Linking
 * Directly mirrors the URL, localStorage, and history behavior of rs-indicator-fe.
 */

import dayjs from 'dayjs';
import { ORDERED_MENU_ITEMS, INVESTOR_CUM_ITEM_CODE, normalizeItemCode } from '../src/constants/menu.ts';
import type { PeriodType } from '../src/types/index.ts';

export class NavigationSimulator {
  locationSearch = '';
  localStorageStore = new Map<string, string>();
  historyStack: { state: any; url: string }[] = [];
  historyIndex = -1;
  listeners: ((event: { state: any }) => void)[] = [];

  // Active state
  activeCategory = 'HOME';
  activeItemCode = 'HOME';
  targetSymbol = 'HOME';
  periodType: PeriodType = 'D';
  startDate = '';
  endDate = '';

  constructor(initialQuery = '') {
    this.init(initialQuery);
  }

  init(query = '') {
    this.locationSearch = query;
    this.historyStack = [];
    this.historyIndex = -1;
    this.listeners = [];

    // Parse initial URL
    let cat = 'HOME';
    let itm = 'HOME';
    let sym = 'HOME';

    if (query) {
      const q = query.startsWith('?') ? query.slice(1) : query;
      const params = new URLSearchParams(q);
      const urlCat = params.get('category');
      const urlItem = params.get('item');
      const urlSym = params.get('symbol');

      if (urlCat) {
        cat = urlCat;
        itm = normalizeItemCode(urlItem || (urlCat === 'HOME' ? 'HOME' : INVESTOR_CUM_ITEM_CODE));
        sym = itm === urlItem ? urlSym || itm : itm;
      }
    } else {
      cat = this.localStorageStore.get('activeCategory') || 'HOME';
      const rawItm = this.localStorageStore.get('activeItemCode') || (cat === 'HOME' ? 'HOME' : INVESTOR_CUM_ITEM_CODE);
      itm = normalizeItemCode(rawItm);
      sym = itm === rawItm ? this.localStorageStore.get('targetSymbol') || itm : itm;
    }

    this.activeCategory = cat;
    this.activeItemCode = itm;
    this.targetSymbol = sym;

    // PeriodType
    this.periodType = itm === INVESTOR_CUM_ITEM_CODE ? 'W' : 'D';

    // StartDate
    if (itm === 'INVESTOR_NET') {
      this.startDate = dayjs().subtract(1, 'month').format('YYYYMMDD');
    } else if (['MACRO', 'MARKET', 'STOCK', 'STOCK_US'].includes(cat) || itm === 'POLICY_RATES') {
      this.startDate = dayjs().subtract(1, 'year').format('YYYYMMDD');
    } else {
      this.startDate = dayjs().subtract(2, 'year').format('YYYYMMDD');
    }
    this.endDate = dayjs().format('YYYYMMDD');

    // Initial history state
    const params = new URLSearchParams();
    params.set('category', cat);
    params.set('item', itm);
    params.set('symbol', sym);
    const initialUrl = `/?${params.toString()}`;
    this.locationSearch = `?${params.toString()}`;
    this.historyStack.push({ state: { category: cat, item: itm, symbol: sym }, url: initialUrl });
    this.historyIndex = 0;
  }

  navigateTo(categoryCode: string, rawItemCode: string, symbol?: string, push = true) {
    const itemCode = normalizeItemCode(rawItemCode);
    const nextSymbol = (itemCode === rawItemCode ? symbol : undefined) || itemCode;
    this.activeCategory = categoryCode;
    this.activeItemCode = itemCode;
    this.targetSymbol = nextSymbol;

    try {
      this.localStorageStore.set('activeCategory', categoryCode);
      this.localStorageStore.set('activeItemCode', itemCode);
      this.localStorageStore.set('targetSymbol', nextSymbol);
    } catch {
      // ignore
    }

    const params = new URLSearchParams();
    params.set('category', categoryCode);
    params.set('item', itemCode);
    if (nextSymbol) params.set('symbol', nextSymbol);
    const newQuery = `?${params.toString()}`;
    const newUrl = `/${newQuery}`;
    this.locationSearch = newQuery;

    const stateObj = { category: categoryCode, item: itemCode, symbol: nextSymbol };

    if (push) {
      // truncate any forward history
      this.historyStack = this.historyStack.slice(0, this.historyIndex + 1);
      this.historyStack.push({ state: stateObj, url: newUrl });
      this.historyIndex++;
    } else {
      this.historyStack[this.historyIndex] = { state: stateObj, url: newUrl };
    }

    // Recalculate periods & dates
    if (itemCode === INVESTOR_CUM_ITEM_CODE) {
      this.periodType = 'W';
      this.startDate = dayjs().subtract(2, 'year').format('YYYYMMDD');
    } else {
      this.periodType = 'D';
      if (itemCode === 'INVESTOR_NET') {
        this.startDate = dayjs().subtract(1, 'month').format('YYYYMMDD');
      } else if (itemCode === 'POLICY_RATES') {
        this.startDate = dayjs().subtract(1, 'year').format('YYYYMMDD');
      } else if (['MACRO', 'MARKET', 'STOCK', 'STOCK_US'].includes(categoryCode)) {
        this.startDate = dayjs().subtract(1, 'year').format('YYYYMMDD');
      }
    }
  }

  back() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      const entry = this.historyStack[this.historyIndex];
      this.locationSearch = entry.url.replace(/^\//, '');
      const state = entry.state;
      this.navigateTo(state.category, state.item, state.symbol, false);
      for (const listener of this.listeners) {
        listener({ state });
      }
    }
  }

  forward() {
    if (this.historyIndex < this.historyStack.length - 1) {
      this.historyIndex++;
      const entry = this.historyStack[this.historyIndex];
      this.locationSearch = entry.url.replace(/^\//, '');
      const state = entry.state;
      this.navigateTo(state.category, state.item, state.symbol, false);
      for (const listener of this.listeners) {
        listener({ state });
      }
    }
  }

  handleQuickPeriodSelect(amount: number, unit: 'month' | 'year' | 'day') {
    const today = dayjs().format('YYYYMMDD');
    const past = dayjs().subtract(amount, unit).format('YYYYMMDD');
    this.endDate = today;
    this.startDate = past;
  }

  get currentIndex(): number {
    return ORDERED_MENU_ITEMS.findIndex(
      (item) => item.categoryCode === this.activeCategory && item.itemCode === this.activeItemCode
    );
  }

  get hasPrev(): boolean {
    return this.currentIndex > 0;
  }

  get hasNext(): boolean {
    return this.currentIndex >= 0 && this.currentIndex < ORDERED_MENU_ITEMS.length - 1;
  }

  get prevItem() {
    return this.hasPrev ? ORDERED_MENU_ITEMS[this.currentIndex - 1] : null;
  }

  get nextItem() {
    return this.hasNext ? ORDERED_MENU_ITEMS[this.currentIndex + 1] : null;
  }

  get currentCategorySubItems() {
    if (this.activeCategory === 'HOME') return [];
    if (this.activeCategory === 'STOCK' || this.activeCategory === 'STOCK_US') {
      return ORDERED_MENU_ITEMS.filter(
        (item) => item.categoryCode === 'STOCK' || item.categoryCode === 'STOCK_US'
      );
    }
    return ORDERED_MENU_ITEMS.filter((item) => item.categoryCode === this.activeCategory);
  }
}
