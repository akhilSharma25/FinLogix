import { Injectable, signal } from '@angular/core';
import { DraftPurchaseOrderPrefill } from './procurement.models';

/**
 * Carries draft Purchase Order prefill state when navigating from
 * `/procurement/quotes` comparison actions into `/procurement/orders`.
 */
@Injectable({ providedIn: 'root' })
export class ProcurementDraftStore {
  readonly draftPoPrefill = signal<DraftPurchaseOrderPrefill | null>(null);

  setPrefill(prefill: DraftPurchaseOrderPrefill | null): void {
    this.draftPoPrefill.set(prefill);
  }

  consumePrefill(): void {
    this.draftPoPrefill.set(null);
  }
}
