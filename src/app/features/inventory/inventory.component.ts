import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { ShopContextStore } from '../../core/state/shop-context.store';
import { formatApiError } from '../../core/utils/error-formatter';
import { AlertBannerComponent } from '../../shared/components/alert-banner.component';
import { AppModalComponent } from '../../shared/components/app-modal.component';
import { PageHeaderComponent } from '../../shared/components/page-header.component';
import { InrCurrencyPipe } from '../../shared/inr-currency.pipe';
import { MetricBarComponent, MetricBarTone } from '../../shared/metric-bar.component';
import { StatusBadgeComponent } from '../../shared/status-badge.component';
import { ToastService } from '../../shared/toast.service';
import { InventoryApiService } from './inventory.api.service';
import {
  CreateProductRequest,
  ProductResponse,
  UpdateProductRequest,
} from './inventory.models';

export type InventoryView = 'hub' | 'ledger' | 'shortfalls';
type ActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

@Component({
  selector: 'app-inventory-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    InrCurrencyPipe,
    MetricBarComponent,
    StatusBadgeComponent,
    AppModalComponent,
    PageHeaderComponent,
    AlertBannerComponent,
  ],
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.css',
})
export class InventoryComponent implements OnInit {
  protected readonly authStore = inject(AuthStore);
  protected readonly shopContext = inject(ShopContextStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(InventoryApiService);
  private readonly fb = inject(FormBuilder);
  private readonly toastService = inject(ToastService);

  protected readonly activeView = signal<InventoryView>('hub');
  protected readonly loading = signal(false);
  protected readonly products = signal<readonly ProductResponse[]>([]);
  protected readonly shortfalls = signal<readonly ProductResponse[]>([]);

  protected readonly searchQuery = signal('');
  protected readonly categoryFilter = signal('ALL');
  protected readonly activeFilter = signal<ActiveFilter>('ALL');
  protected readonly lowStockOnly = signal(false);

  protected readonly productModalOpen = signal(false);
  protected readonly editingProduct = signal<ProductResponse | null>(null);
  protected readonly productSaving = signal(false);
  protected readonly productModalError = signal<string | null>(null);

  protected readonly adjustTarget = signal<ProductResponse | null>(null);
  protected readonly adjustSaving = signal(false);
  protected readonly adjustError = signal<string | null>(null);
  protected readonly adjustDeltaInput = signal<number>(0);

  protected readonly activeFilterPills: readonly { label: string; value: ActiveFilter }[] = [
    { label: 'All', value: 'ALL' },
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Inactive', value: 'INACTIVE' },
  ];

  protected readonly isSalesOnly = computed(
    () =>
      this.authStore.hasRole('ROLE_SALES_OFFICER') &&
      !this.authStore.hasAnyRole([
        'ROLE_SHOP_OWNER',
        'ROLE_ACCOUNTANT',
        'ROLE_STOREKEEPER',
        'ROLE_PROCUREMENT_CLERK',
      ]),
  );

  protected readonly canCreateProduct = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_STOREKEEPER']),
  );

  protected readonly canEditProduct = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT', 'ROLE_STOREKEEPER']),
  );

  protected readonly canEditPrices = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly canAdjustStock = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_STOREKEEPER']),
  );

  protected readonly canViewShortfalls = computed(() =>
    this.authStore.hasAnyRole([
      'ROLE_SHOP_OWNER',
      'ROLE_ACCOUNTANT',
      'ROLE_STOREKEEPER',
      'ROLE_PROCUREMENT_CLERK',
    ]),
  );

  protected readonly canViewTraceability = computed(() =>
    this.authStore.hasAnyRole(['ROLE_SHOP_OWNER', 'ROLE_ACCOUNTANT']),
  );

  protected readonly categories = computed(() => {
    const set = new Set<string>();
    for (const p of this.products()) {
      if (p.sportCategory) {
        set.add(p.sportCategory);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  protected readonly activeCount = computed(
    () => this.products().filter((p) => p.active).length,
  );

  protected readonly totalUnits = computed(() =>
    this.products().reduce((sum, p) => sum + p.availableQty, 0),
  );

  protected readonly lowStockCount = computed(
    () => this.products().filter((p) => p.active && p.availableQty < p.reorderPoint).length,
  );

  protected readonly totalLandedValuation = computed(() => {
    if (this.isSalesOnly()) {
      return null;
    }
    return this.products().reduce(
      (sum, p) => sum + (p.landedCost !== null ? p.availableQty * p.landedCost : 0),
      0,
    );
  });

  protected readonly filteredProducts = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const cat = this.categoryFilter();
    const act = this.activeFilter();
    const onlyLow = this.lowStockOnly();

    return this.products().filter((p) => {
      const matchesQuery =
        !query ||
        p.skuCode.toLowerCase().includes(query) ||
        p.productName.toLowerCase().includes(query) ||
        p.brand.toLowerCase().includes(query);

      const matchesCat = cat === 'ALL' || p.sportCategory === cat;
      const matchesActive =
        act === 'ALL' || (act === 'ACTIVE' && p.active) || (act === 'INACTIVE' && !p.active);
      const matchesLow = !onlyLow || (p.active && p.availableQty < p.reorderPoint);

      return matchesQuery && matchesCat && matchesActive && matchesLow;
    });
  });

  protected readonly sortedShortfalls = computed(() =>
    [...this.shortfalls()].sort(
      (a, b) => this.deficitFor(b) - this.deficitFor(a),
    ),
  );

  protected readonly adjustDeltaValue = computed(() => {
    const val = Number(this.adjustDeltaInput());
    return Number.isFinite(val) ? Math.trunc(val) : 0;
  });

  protected readonly projectedStock = computed(() => {
    const target = this.adjustTarget();
    if (!target) {
      return 0;
    }
    return target.availableQty + this.adjustDeltaValue();
  });

  protected readonly productForm = this.fb.nonNullable.group({
    skuCode: ['', [Validators.required]],
    productName: ['', [Validators.required]],
    brand: ['', [Validators.required]],
    sportCategory: ['', [Validators.required]],
    sizeSpec: [''],
    unitOfMeasure: ['PCS', [Validators.required]],
    availableQty: [0, [Validators.required, Validators.min(0)]],
    safetyBuffer: [15, [Validators.required, Validators.min(0)]],
    reorderPoint: [30, [Validators.required, Validators.min(0)]],
    landedCost: [0, [Validators.required, Validators.min(0)]],
    sellingPrice: [0, [Validators.required, Validators.min(0)]],
  });

  protected readonly adjustForm = this.fb.nonNullable.group({
    delta: [0, [Validators.required]],
  });

  constructor() {
    this.adjustForm.controls.delta.valueChanges.subscribe((val) => {
      this.adjustDeltaInput.set(Number(val));
    });
  }

  ngOnInit(): void {
    const view = this.route.snapshot.data?.['view'] as InventoryView | undefined;
    if (view) {
      this.activeView.set(view);
    }
    this.route.data.subscribe((data) => {
      const nextView = data?.['view'] as InventoryView | undefined;
      if (nextView) {
        this.activeView.set(nextView);
      }
    });
    this.reloadAll();
  }

  protected reloadAll(): void {
    this.loadProducts();
    if (this.canViewShortfalls()) {
      this.loadShortfalls();
    }
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected onCategoryChange(event: Event): void {
    this.categoryFilter.set((event.target as HTMLSelectElement).value);
  }

  protected formatMargin(product: ProductResponse): string {
    if (this.isSalesOnly() || product.landedCost === null || product.unitMarginPct === null) {
      return '—';
    }
    if (!Number.isFinite(product.unitMarginPct)) {
      return '—';
    }
    return `${product.unitMarginPct.toFixed(1)}%`;
  }

  protected stockHealthStatus(product: ProductResponse): string {
    if (!product.active) {
      return 'INACTIVE';
    }
    if (product.availableQty <= product.safetyBuffer) {
      return 'HIGH_RISK';
    }
    if (product.availableQty < product.reorderPoint) {
      return 'PENDING';
    }
    return 'ACTIVE';
  }

  protected stockHealthLabel(product: ProductResponse): string {
    if (!product.active) {
      return 'Inactive';
    }
    if (product.availableQty <= product.safetyBuffer) {
      return 'Critical Shortfall';
    }
    if (product.availableQty < product.reorderPoint) {
      return 'Low Stock';
    }
    return 'Healthy Stock';
  }

  protected deficitFor(item: ProductResponse): number {
    return Math.max(0, item.reorderPoint - item.availableQty);
  }

  protected shortfallBarTone(item: ProductResponse): MetricBarTone {
    return item.availableQty <= item.safetyBuffer ? 'danger' : 'warn';
  }

  protected openCreateProductModal(): void {
    this.editingProduct.set(null);
    this.productModalError.set(null);
    this.productForm.reset({
      skuCode: '',
      productName: '',
      brand: '',
      sportCategory: '',
      sizeSpec: '',
      unitOfMeasure: 'PCS',
      availableQty: 0,
      safetyBuffer: 15,
      reorderPoint: 30,
      landedCost: 0,
      sellingPrice: 0,
    });
    this.productModalOpen.set(true);
  }

  protected openEditProductModal(product: ProductResponse): void {
    this.editingProduct.set(product);
    this.productModalError.set(null);
    this.productForm.reset({
      skuCode: product.skuCode,
      productName: product.productName,
      brand: product.brand,
      sportCategory: product.sportCategory,
      sizeSpec: product.sizeSpec ?? '',
      unitOfMeasure: product.unitOfMeasure || 'PCS',
      availableQty: product.availableQty,
      safetyBuffer: product.safetyBuffer,
      reorderPoint: product.reorderPoint,
      landedCost: product.landedCost ?? 0,
      sellingPrice: product.sellingPrice,
    });
    this.productModalOpen.set(true);
  }

  protected closeProductModal(): void {
    this.productModalOpen.set(false);
    this.productModalError.set(null);
  }

  protected submitProductForm(): void {
    this.productModalError.set(null);
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      this.productModalError.set('Please verify all required product fields and non-negative numeric values.');
      return;
    }

    const raw = this.productForm.getRawValue();
    const editing = this.editingProduct();
    this.productSaving.set(true);

    if (editing) {
      const payload: UpdateProductRequest = {
        skuCode: raw.skuCode.trim(),
        productName: raw.productName.trim(),
        brand: raw.brand.trim(),
        sportCategory: raw.sportCategory.trim(),
        sizeSpec: raw.sizeSpec.trim() || null,
        unitOfMeasure: raw.unitOfMeasure.trim() || 'PCS',
        safetyBuffer: Number(raw.safetyBuffer),
        reorderPoint: Number(raw.reorderPoint),
        landedCost: Number(raw.landedCost),
        sellingPrice: Number(raw.sellingPrice),
        expectedVersion: editing.version,
      };
      this.api
        .updateProduct(editing.productId, payload)
        .pipe(finalize(() => this.productSaving.set(false)))
        .subscribe({
          next: (updated) => {
            this.upsertLocalProduct(updated);
            this.toastService.success(`Updated ${updated.productName}.`);
            this.closeProductModal();
          },
          error: (err: unknown) => {
            this.productModalError.set(formatApiError(err, 'Unable to update product.'));
          },
        });
      return;
    }

    const payload: CreateProductRequest = {
      skuCode: raw.skuCode.trim(),
      productName: raw.productName.trim(),
      brand: raw.brand.trim(),
      sportCategory: raw.sportCategory.trim(),
      sizeSpec: raw.sizeSpec.trim() || null,
      unitOfMeasure: raw.unitOfMeasure.trim() || 'PCS',
      availableQty: Number(raw.availableQty),
      safetyBuffer: Number(raw.safetyBuffer),
      reorderPoint: Number(raw.reorderPoint),
      landedCost: Number(raw.landedCost),
      sellingPrice: Number(raw.sellingPrice),
    };
    this.api
      .createProduct(payload)
      .pipe(finalize(() => this.productSaving.set(false)))
      .subscribe({
        next: (created) => {
          this.products.update((list) => [...list, created]);
          if (this.canViewShortfalls() && created.active && created.availableQty < created.reorderPoint) {
            this.loadShortfalls();
          }
          this.toastService.success(`Created SKU ${created.skuCode}.`);
          this.closeProductModal();
        },
        error: (err: unknown) => {
          this.productModalError.set(formatApiError(err, 'Unable to create product.'));
        },
      });
  }

  protected toggleProductActive(product: ProductResponse): void {
    const req$ = product.active
      ? this.api.deactivateProduct(product.productId)
      : this.api.reactivateProduct(product.productId);

    req$.subscribe({
      next: (updated) => {
        this.upsertLocalProduct(updated);
        this.toastService.success(
          `SKU ${updated.skuCode} is now ${updated.active ? 'ACTIVE' : 'INACTIVE'}.`,
        );
      },
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Failed to change product status.'));
      },
    });
  }

  protected openAdjustStockModal(product: ProductResponse): void {
    this.adjustTarget.set(product);
    this.adjustError.set(null);
    this.adjustForm.reset({ delta: 0 });
    this.adjustDeltaInput.set(0);
  }

  protected closeAdjustModal(): void {
    this.adjustTarget.set(null);
    this.adjustError.set(null);
  }

  protected submitAdjustStock(): void {
    const target = this.adjustTarget();
    if (!target) {
      return;
    }
    this.adjustError.set(null);

    const delta = this.adjustDeltaValue();
    if (delta === 0) {
      this.adjustError.set('Enter a non-zero stock delta.');
      return;
    }
    if (target.availableQty + delta < 0) {
      this.adjustError.set('Stock adjustment cannot result in negative available quantity.');
      return;
    }

    this.adjustSaving.set(true);
    this.api
      .adjustStock(target.productId, delta)
      .pipe(finalize(() => this.adjustSaving.set(false)))
      .subscribe({
        next: (updated) => {
          this.upsertLocalProduct(updated);
          this.toastService.success(
            `Adjusted ${updated.productName} stock to ${updated.availableQty} ${updated.unitOfMeasure}.`,
          );
          this.closeAdjustModal();
        },
        error: (err: unknown) => {
          this.adjustError.set(
            formatApiError(err, 'Stock adjustment failed. Reload latest stock and retry.'),
          );
        },
      });
  }

  protected reloadAndSyncAdjustTarget(): void {
    const current = this.adjustTarget();
    this.loadProducts(() => {
      if (current) {
        const refreshed = this.products().find((p) => p.productId === current.productId);
        if (refreshed) {
          this.adjustTarget.set(refreshed);
          this.adjustError.set(null);
        }
      }
    });
  }

  private loadProducts(onLoaded?: () => void): void {
    this.loading.set(true);
    this.api
      .getProducts(false)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => {
          this.products.set(list);
          onLoaded?.();
        },
        error: (err: unknown) => {
          this.toastService.error(formatApiError(err, 'Unable to load product catalog.'));
        },
      });
  }

  private loadShortfalls(): void {
    this.api.getShortfalls().subscribe({
      next: (list) => this.shortfalls.set(list),
      error: (err: unknown) => {
        this.toastService.error(formatApiError(err, 'Unable to load stock shortfalls.'));
      },
    });
  }

  private upsertLocalProduct(updated: ProductResponse): void {
    this.products.update((list) =>
      list.map((p) => (p.productId === updated.productId ? updated : p)),
    );
    if (this.canViewShortfalls()) {
      this.loadShortfalls();
    }
  }
}
