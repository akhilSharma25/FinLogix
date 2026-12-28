import { AbstractControl } from '@angular/forms';
import { CustomerType, DeliveryMode } from './sales.models';

/**
 * Enforces Walk-In vs B2B delivery mode and charge control enablement/value rules.
 */
export function applyDeliveryModeRules(
  customerType: CustomerType | null | undefined,
  modeCtrl: AbstractControl<DeliveryMode>,
  chargeCtrl: AbstractControl<number>,
): void {
  if (customerType === 'WALK_IN') {
    modeCtrl.setValue('SHOP_PICKUP', { emitEvent: false });
    modeCtrl.disable({ emitEvent: false });
    chargeCtrl.setValue(0, { emitEvent: false });
    chargeCtrl.disable({ emitEvent: false });
    return;
  }

  modeCtrl.enable({ emitEvent: false });
  if (modeCtrl.value === 'SHOP_PICKUP') {
    chargeCtrl.setValue(0, { emitEvent: false });
    chargeCtrl.disable({ emitEvent: false });
  } else {
    chargeCtrl.enable({ emitEvent: false });
  }
}
