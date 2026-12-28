import { Component, inject } from '@angular/core';
import { ToastService, ToastType } from './toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  templateUrl: './toast-container.component.html',
  styleUrl: './toast-container.component.css',
})
export class ToastContainerComponent {
  protected readonly toastService = inject(ToastService);

  protected toastClasses(type: ToastType): string {
    switch (type) {
      case 'success':
        return 'toast-item--success';
      case 'error':
        return 'toast-item--error';
      case 'warning':
        return 'toast-item--warning';
      case 'info':
        return 'toast-item--info';
    }
  }

  protected titleClasses(type: ToastType): string {
    switch (type) {
      case 'success':
        return 'toast-title--success';
      case 'error':
        return 'toast-title--error';
      case 'warning':
        return 'toast-title--warning';
      case 'info':
        return 'toast-title--info';
    }
  }

  protected progressClasses(type: ToastType): string {
    switch (type) {
      case 'success':
        return 'toast-progress--success';
      case 'error':
        return 'toast-progress--error';
      case 'warning':
        return 'toast-progress--warning';
      case 'info':
        return 'toast-progress--info';
    }
  }
}
