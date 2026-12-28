import { Injectable, computed, signal } from '@angular/core';
import { roundMoney } from '../../core/utils/currency';
import { CustomerResponse, DeliveryMode } from './sales.models';

export interface SalesCartDraftItem {
  readonly productId: string;
  readonly skuCode: string;
  readonly productName: string;
  readonly unitOfMeasure: string;
  readonly availableQty: number;
  readonly unitSellingPrice: number;
  readonly quantity: number;
}

/**
 * Holds state across the 3-step Sales Quotation flow:
 * 1. Customer Selection (`/sales/new/customer`)
 * 2. Product Cart Selection (`/sales/new/items`)
 * 3. Quotation Review & Creation (`/sales/new/quotation`)
 */
@Injectable({ providedIn: 'root' })
export class SalesDraftStore {
  readonly selectedCustomer = signal<CustomerResponse | null>(null);
  readonly cartItems = signal<readonly SalesCartDraftItem[]>([]);
  readonly deliveryMode = signal<DeliveryMode>('SHOP_PICKUP');
  readonly deliveryCharge = signal(0);
  readonly discountPct = signal(0);

  readonly subtotal = computed(() =>
    roundMoney(this.cartItems().reduce((sum, item) => sum + item.quantity * item.unitSellingPrice, 0)),
  );

  readonly discountAmount = computed(() => {
    const pct = Math.max(0, Math.min(100, Number(this.discountPct()) || 0));
    return roundMoney(this.subtotal() * (pct / 100));
  });

  readonly effectiveDeliveryCharge = computed(() =>
    this.deliveryMode() === 'LOCAL_DELIVERY'
      ? Math.max(0, Number(this.deliveryCharge()) || 0)
      : 0,
  );

  readonly netPayable = computed(() =>
    roundMoney(this.subtotal() - this.discountAmount() + this.effectiveDeliveryCharge()),
  );

  selectCustomer(customer: CustomerResponse | null): void {
    this.selectedCustomer.set(customer);
  }

  upsertItem(item: SalesCartDraftItem): void {
    const qty = Math.max(0, Math.trunc(item.quantity));
    if (qty <= 0) {
      this.removeItem(item.productId);
      return;
    }
    this.cartItems.update((list) => {
      const idx = list.findIndex((x) => x.productId === item.productId);
      if (idx >= 0) {
        return list.map((x, i) => (i === idx ? { ...item, quantity: qty } : x));
      }
      return [...list, { ...item, quantity: qty }];
    });
  }

  removeItem(productId: string): void {
    this.cartItems.update((list) => list.filter((x) => x.productId !== productId));
  }

  reset(): void {
    this.selectedCustomer.set(null);
    this.cartItems.set([]);
    this.deliveryMode.set('SHOP_PICKUP');
    this.deliveryCharge.set(0);
    this.discountPct.set(0);
  }
}
