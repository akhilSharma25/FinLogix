import { Pipe, PipeTransform } from '@angular/core';
import { formatInr } from '../core/utils/currency';

@Pipe({
  name: 'inrCurrency',
  standalone: true,
})
export class InrCurrencyPipe implements PipeTransform {
  transform(value: number | string | null | undefined, decimals = 2): string {
    return formatInr(value, decimals);
  }
}
