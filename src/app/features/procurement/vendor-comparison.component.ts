import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { ProductResponse } from '../inventory/inventory.models';
import { ProcurementApiService } from './procurement.api';
import {
  DraftPurchaseOrderPrefill,
  ShortfallItemDto,
  VendorComparisonOptionDto,
  VendorProductQuoteResponse,
  VendorResponse,
} from './procurement.models';

@Component({
  selector: 'app-vendor-comparison-tab',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    DatePipe,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    AlertBannerComponent,
  ],
  templateUrl: './vendor-comparison.component.html',
  styleUrl: './vendor-comparison.component.css',
})
export class VendorComparisonComponent implements OnChanges {
  private readonly authStore = inject(AuthStore);
  private readonly api = inject(ProcurementApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  readonly vendors = input.required<readonly VendorResponse[]>();
  readonly products = input.required<readonly ProductResponse[]>();
  readonly shortfalls = input.required<readonly ShortfallItemDto[]>();
  readonly selectedProductId = input<string | null>(null);

  readonly productSelected = output<string>();
  readonly draftPoRequested = output<DraftPurchaseOrderPrefill>();
  readonly quotesUpdated = output<void>();

  protected readonly activeProductId = signal<string | null>(null);
  protected readonly comparisonOptions = signal<readonly VendorComparisonOptionDto[]>([]);
  protected readonly comparisonLoading = signal(false);

  protected readonly selectedVendorId = signal<string>('');
  protected readonly vendorQuotes = signal<readonly VendorProductQuoteResponse[]>([]);
  protected readonly quotesLoading = signal(false);
  protected readonly savingQuote = signal(false);
  protected readonly quoteError = signal<string | null>(null);

  protected readonly canDraftPo = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_PROCUREMENT_CLERK']),
  );

  protected readonly activeVendors = computed(() =>
    this.vendors().filter((v) => v.active && !v.deleted),
  );

  protected readonly activeProducts = computed(() =>
    this.products().filter((p) => p.active),
  );

  protected readonly quoteForm = this.fb.nonNullable.group({
    productId: ['', [Validators.required]],
    quotedUnitPrice: [0, [Validators.required, Validators.min(0.01)]],
    leadTimeDays: [3, [Validators.required, Validators.min(0)]],
  });

  ngOnChanges(changes: SimpleChanges): void {
    if ('selectedProductId' in changes) {
      const incoming = this.selectedProductId();
      if (incoming && incoming !== this.activeProductId()) {
        this.loadComparison(incoming);
      }
    }
  }

  protected onProductSelectChange(event: Event): void {
    const productId = (event.target as HTMLSelectElement).value;
    if (productId) {
      this.selectProduct(productId);
    } else {
      this.activeProductId.set(null);
      this.comparisonOptions.set([]);
    }
  }

  protected selectProduct(productId: string): void {
    this.productSelected.emit(productId);
    this.loadComparison(productId);
  }

  protected onDraftPo(option: VendorComparisonOptionDto): void {
    const shortfall = this.shortfalls().find((s) => s.productId === option.productId);
    const product = this.products().find((p) => p.productId === option.productId);
    const suggestedQty = shortfall
      ? Math.max(shortfall.deficitQty, shortfall.safetyBuffer, 1)
      : product
        ? Math.max(product.reorderPoint - product.availableQty, 1)
        : 10;

    this.draftPoRequested.emit({
      vendorId: option.vendorId,
      productId: option.productId,
      quotedUnitPrice: option.quotedUnitPrice,
      orderedQty: suggestedQty,
      leadTimeDays: option.leadTimeDays,
    });
  }

  protected onVendorSelectChange(event: Event): void {
    const vendorId = (event.target as HTMLSelectElement).value;
    this.selectedVendorId.set(vendorId);
    this.quoteError.set(null);
    if (vendorId) {
      this.loadVendorQuotes(vendorId);
    } else {
      this.vendorQuotes.set([]);
    }
  }

  protected submitQuote(): void {
    const vendorId = this.selectedVendorId();
    if (!vendorId) {
      return;
    }
    this.quoteError.set(null);

    if (this.quoteForm.invalid) {
      this.quoteForm.markAllAsTouched();
      this.quoteError.set('Select a product and enter quoted unit price (> 0) and lead time (>= 0).');
      return;
    }

    const raw = this.quoteForm.getRawValue();
    this.savingQuote.set(true);
    this.api
      .upsertVendorQuote(vendorId, {
        productId: raw.productId,
        quotedUnitPrice: Number(raw.quotedUnitPrice),
        leadTimeDays: Math.trunc(Number(raw.leadTimeDays)),
      })
      .pipe(finalize(() => this.savingQuote.set(false)))
      .subscribe({
        next: () => {
          this.toastService.success('Vendor product quote saved.');
          this.loadVendorQuotes(vendorId);
          if (this.activeProductId() === raw.productId) {
            this.loadComparison(raw.productId);
          }
          this.quotesUpdated.emit();
        },
        error: (err: unknown) => {
          this.quoteError.set(formatApiError(err, 'Failed to save vendor quote.'));
        },
      });
  }

  protected productSkuLabel(productId: string): string {
    return this.products().find((p) => p.productId === productId)?.skuCode ?? productId;
  }

  protected productNameLabel(productId: string): string {
    return this.products().find((p) => p.productId === productId)?.productName ?? 'Catalog SKU';
  }

  private loadComparison(productId: string): void {
    this.activeProductId.set(productId);
    this.comparisonLoading.set(true);
    this.api
      .getProductVendorComparison(productId)
      .pipe(finalize(() => this.comparisonLoading.set(false)))
      .subscribe({
        next: (options) => this.comparisonOptions.set(options),
        error: (err: unknown) => {
          this.comparisonOptions.set([]);
          this.toastService.error(formatApiError(err, 'Unable to load vendor comparison.'));
        },
      });
  }

  private loadVendorQuotes(vendorId: string): void {
    this.quotesLoading.set(true);
    this.api
      .getVendorQuotes(vendorId)
      .pipe(finalize(() => this.quotesLoading.set(false)))
      .subscribe({
        next: (list) => this.vendorQuotes.set(list),
        error: (err: unknown) => {
          this.toastService.error(formatApiError(err, 'Unable to load vendor quotes.'));
        },
      });
  }
}
